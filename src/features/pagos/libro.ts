import { saldoUsado, type Recibo } from "./dominio";
import type { TipoMovimiento } from "./movimiento";

type Dato = string | number;
export type Asiento = {
  tableId: string;
  rowId: string;
  data: Record<string, Dato>;
};

export function asientosDe(
  tipo: TipoMovimiento,
  intento: string,
  actor: string,
  r: Recibo,
  puntos: readonly string[],
): Asiento[] {
  if (tipo === "anulacion") {
    const reverso = r.reverso;
    if (!reverso) throw new Error("Anulación sin reverso");
    return [
      {
        tableId: "anulaciones",
        rowId: r.numero,
        data: {
          intento_id: intento,
          actor_id: actor,
          fecha: reverso.fecha,
          rol: reverso.rol,
          motivo: reverso.motivo,
        },
      },
      ...movimientoSaldo(
        r,
        intento,
        reverso.fecha,
        saldoUsado(r) - r.credito,
        "reverso",
      ),
    ];
  }

  if (r.reverso) throw new Error("Un cobro inicial no puede estar anulado");
  return [
    {
      tableId: "recibos",
      rowId: r.numero,
      data: {
        intento_id: intento,
        actor_id: actor,
        titular_id: r.id,
        nombre: r.nombre,
        metodo: r.metodo,
        fecha: r.fecha,
        rol: r.rol,
        recibido: r.recibido,
        aplicado: r.aplicado,
        vueltas: r.vueltas,
        credito: r.credito,
      },
    },
    ...r.lineas.map((l, orden): Asiento => {
      if (l.cargoId) {
        if (!l.concepto) throw Error("Falta el concepto del cargo");
        return {
          tableId: "aplicaciones_cargo",
          rowId: r.numero + "-" + (orden + 1),
          data: {
            recibo_id: r.numero,
            cargo_id: l.cargoId,
            concepto: l.concepto,
            orden,
            punto: l.punto,
            anio: l.anio,
            valor: l.valor,
            abono: l.abono,
          },
        };
      }
      const punto_id = puntos[l.punto - 1];
      if (!punto_id) throw new Error("Falta la identidad del punto de cobro");
      return {
        tableId: "aplicaciones_pago",
        rowId: r.numero + "-" + (orden + 1),
        data: {
          recibo_id: r.numero,
          punto_id,
          orden,
          punto: l.punto,
          anio: l.anio,
          valor: l.valor,
          abono: l.abono,
        },
      };
    }),
    ...movimientoSaldo(r, intento, r.fecha, r.credito - saldoUsado(r), "abono"),
  ];
}

function movimientoSaldo(
  r: Recibo,
  intento: string,
  fecha: string,
  importe: number,
  sufijo: string,
): Asiento[] {
  if (!importe) return [];
  return [
    {
      tableId: "movimientos_saldo",
      rowId: r.numero + "-" + sufijo,
      data: {
        recibo_id: r.numero,
        titular_id: r.id,
        intento_id: intento,
        fecha,
        importe,
      },
    },
  ];
}
