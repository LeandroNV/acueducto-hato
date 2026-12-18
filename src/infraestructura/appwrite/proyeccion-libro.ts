import type { Models } from "node-appwrite";
import {
  reciboGuardado,
  type TipoMovimiento,
} from "@/features/pagos/movimiento";
import type { Recibo } from "@/features/pagos/dominio";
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
      const r = reciboGuardado.parse({
        ...cabecera,
        id: cabecera.titular_id,
        numero,
        lineas: lineas.map((l) => ({
          ...l,
          ...(l.cargo_id ? { cargoId: l.cargo_id, concepto: l.concepto } : {}),
        })),
        fecha: new Date(cabecera.fecha).toISOString(),
      });
      verificar(e, r, ids);
      recibos.set(numero, r);
    } else {
      const previo = recibos.get(numero);
      const reverso = porTabla.anulaciones.get(numero);
      if (!previo || previo.reverso || !reverso)
        throw Error("Anulación contable inválida");
      const r = reciboGuardado.parse({
        ...previo,
        reverso: { ...reverso, fecha: new Date(reverso.fecha).toISOString() },
      });
      verificar(e, r);
      recibos.set(numero, r);
    }
  }
  return [...recibos.values()];
}
