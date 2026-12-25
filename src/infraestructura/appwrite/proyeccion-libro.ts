import type { Models } from "node-appwrite";
import {
  reciboGuardado,
  type TipoMovimiento,
} from "@/features/pagos/movimiento";
import {
  anula,
  calcular,
  cobra,
  consumirSaldo,
  bloqueoSaldo,
  type Recibo,
} from "@/features/pagos/dominio";
import { fechaBogota } from "@/features/pagos/tarifas";
import { asientosDe } from "@/features/pagos/libro";
import { mismoAsiento } from "./libro-remoto";

type Fila = Models.DefaultRow;
type Evento = {
  $id: string;
  actor_id: string;
  tipo: TipoMovimiento;
  recibo: Recibo;
};
export function proyectarLibro(
  eventos: Evento[],
  tablas: Record<string, Fila[]>,
) {
  const porTabla = Object.fromEntries(
    Object.entries(tablas).map(([tabla, filas]) => [
      tabla,
      new Map(filas.map((f) => [f.$id, f])),
    ]),
  );
  const recibos = new Map<string, Recibo>();
  const consecutivos = new Map<string, number>();
  const comprobados = new Set<string>();
  const aplicaciones = new Map<string, Fila[]>();
  for (const fila of [
    ...tablas.aplicaciones_pago,
    ...(tablas.aplicaciones_cargo ?? []),
  ]) {
    const lista = aplicaciones.get(fila.recibo_id) ?? [];
    lista.push(fila);
    aplicaciones.set(fila.recibo_id, lista);
  }
  function verificar(evento: Evento, recibo: Recibo, puntos: string[] = []) {
    for (const esperado of asientosDe(
      evento.tipo,
      evento.$id,
      evento.actor_id,
      evento.recibo,
      puntos,
    )) {
      const fila = porTabla[esperado.tableId]?.get(esperado.rowId);
      if (!fila || !mismoAsiento(fila, esperado))
        throw new Error("Asiento del libro incompleto");
      comprobados.add(`${esperado.tableId}/${esperado.rowId}`);
    }
    if (
      JSON.stringify(reciboGuardado.parse(evento.recibo)) !==
      JSON.stringify(recibo)
    ) {
      throw new Error("El recibo contable no coincide con su auditoría");
    }
  }
  for (const e of eventos) {
    const numero = e.recibo.numero;
    if (e.tipo === "cobro") {
      const cabecera = porTabla.recibos.get(numero);
      if (recibos.has(numero) || !cabecera)
        throw Error("Recibo contable inválido");
      const lineas = (aplicaciones.get(numero) ?? []).sort(
        (a, b) => a.orden - b.orden,
      );
      const ids: string[] = [];
      for (const linea of lineas) {
        if (linea.cargo_id) continue;
        if (
          !linea.punto_id ||
          (ids[linea.punto - 1] && ids[linea.punto - 1] !== linea.punto_id)
        ) {
          throw Error("Aplicación con identidad de punto inválida");
        }
        ids[linea.punto - 1] = linea.punto_id;
      }
      const movimiento = porTabla.movimientos_saldo?.get(numero + "-abono");
      const usado =
        movimiento && movimiento.importe < 0 ? -movimiento.importe : 0;
      const r = reciboGuardado.parse({
        ...cabecera,
        ...(usado
          ? {
              consumos: consumirSaldo(
                recibos.values(),
                cabecera.titular_id,
                usado,
              ),
            }
          : {}),
        id: cabecera.titular_id,
        numero,
        lineas: lineas.map((l) => ({
          ...l,
          ...(l.cargo_id ? { cargoId: l.cargo_id, concepto: l.concepto } : {}),
        })),
        fecha: new Date(cabecera.fecha).toISOString(),
      });
      const anio = fechaBogota(new Date(r.fecha)).slice(0, 4);
      const siguiente = (consecutivos.get(anio) ?? 0) + 1;
      if (numero !== anio + "-" + String(siguiente).padStart(6, "0"))
        throw Error("Consecutivo anual inconsistente");
      consecutivos.set(anio, siguiente);
      if (!cobra(r.rol)) throw Error("Rol de cobro no autorizado");
      const calculado = calcular(
        r.lineas,
        r.recibido,
        r.aplicado,
        r.credito ? "Saldo a favor" : "Vueltas",
        usado,
      );
      if (
        (r.recibido === 0) !== (r.metodo === "Saldo a favor") ||
        calculado.credito !== r.credito ||
        calculado.vueltas !== r.vueltas
      )
        throw Error("Importes inconsistentes en el recibo");
      verificar(e, r, ids);
      recibos.set(numero, r);
    } else {
      const previo = recibos.get(numero);
      const reverso = porTabla.anulaciones.get(numero);
      if (
        !previo ||
        previo.reverso ||
        !reverso ||
        bloqueoSaldo(previo, recibos.values())
      )
        throw Error("Anulación contable inválida");
      const r = reciboGuardado.parse({
        ...previo,
        reverso: { ...reverso, fecha: new Date(reverso.fecha).toISOString() },
      });
      if (
        !r.reverso ||
        !anula(r.reverso.rol) ||
        !r.reverso.motivo.trim() ||
        Date.parse(r.reverso.fecha) < Date.parse(previo.fecha)
      )
        throw Error("Reverso sin autorización, motivo o fecha válida");
      verificar(e, r);
      recibos.set(numero, r);
    }
  }
  for (const [tabla, filas] of Object.entries(tablas)) {
    if (filas.some((f) => !comprobados.has(`${tabla}/${f.$id}`)))
      throw new Error("Asiento sin movimiento auditado");
  }
  return [...recibos.values()];
}
