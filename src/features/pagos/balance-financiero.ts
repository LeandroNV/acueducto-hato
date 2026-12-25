import { z } from "zod";
import type { Recibo } from "./dominio";
import { categoriasEgreso, metodosEgreso, type Egreso } from "./egresos";
import { fechaBogota } from "./tarifas";
import { proyectarRecaudos, type OperadoresRecibo } from "./reporte-recaudos";

export const filtrosBalance = z
  .object({ desde: z.iso.date(), hasta: z.iso.date() })
  .refine((f) => f.desde <= f.hasta);
export type FiltrosBalance = z.infer<typeof filtrosBalance>;
export const solicitudAperturaCaja = z.object({
  intento: z.uuid(),
  corte: z.iso.date(),
  saldo: z.number().int().min(0).max(2_147_483_647),
  referencia: z.string().trim().min(3).max(300),
});
export type SolicitudAperturaCaja = z.infer<typeof solicitudAperturaCaja>;
export type AperturaCaja = SolicitudAperturaCaja & {
  actor: string;
  registrada: string;
};
export const tipoAperturaCaja = "registrar_apertura_caja";
export function periodoBalance(hoy = fechaBogota(new Date())): FiltrosBalance {
  return { desde: hoy.slice(0, 7) + "-01", hasta: hoy };
}
export type MovimientoBalance = {
  id: string;
  dia: string;
  registrado: string;
  tipo: "Recaudo" | "Anulación de recaudo" | "Egreso" | "Anulación de egreso";
  concepto: string;
  metodo: Recibo["metodo"];
  valor: number;
  categoria?: (typeof categoriasEgreso)[number];
  actor?: string;
  motivo?: string;
};

export function movimientosBalance(
  recibos: Recibo[],
  egresos: readonly Egreso[],
  operadores: OperadoresRecibo = {},
): MovimientoBalance[] {
  const recaudos = proyectarRecaudos(
    recibos,
    {
      desde: "0001-01-01",
      hasta: "9999-12-31",
      metodo: "Todos",
      tipo: "Todos",
    },
    operadores,
  );
  const movimientos: MovimientoBalance[] = recaudos.movimientos
    .filter((m) => m.neto !== 0)
    .map((m) => ({
      id: m.numero,
      dia: fechaBogota(new Date(m.fecha)),
      registrado: m.fecha,
      tipo: m.tipo === "Cobro" ? "Recaudo" : "Anulación de recaudo",
      concepto: m.titular,
      metodo: m.metodo,
      valor: m.neto,
      actor: m.operador,
      motivo: m.motivo,
    }));
  for (const e of egresos) {
    movimientos.push({
      id: e.intento,
      dia: e.fechaPago,
      registrado: e.registrado,
      tipo: "Egreso",
      concepto: e.concepto,
      metodo: e.metodo,
      valor: -e.valor,
      categoria: e.categoria,
      actor: e.actor,
    });
    if (e.anulacion)
      movimientos.push({
        id: e.intento,
        dia: fechaBogota(new Date(e.anulacion.fecha)),
        registrado: e.anulacion.fecha,
        tipo: "Anulación de egreso",
        concepto: e.concepto,
        metodo: e.metodo,
        valor: e.valor,
        categoria: e.categoria,
        actor: e.anulacion.actor,
        motivo: e.anulacion.motivo,
      });
  }
  return movimientos.sort(
    (a, b) =>
      b.dia.localeCompare(a.dia) ||
      b.registrado.localeCompare(a.registrado) ||
      a.id.localeCompare(b.id),
  );
}

function resumir(movimientos: readonly MovimientoBalance[]) {
  return movimientos.reduce(
    (t, m) => {
      switch (m.tipo) {
        case "Recaudo":
          t.recaudos += m.valor;
          break;
        case "Anulación de recaudo":
          t.anulacionesRecaudo -= m.valor;
          break;
        case "Egreso":
          t.egresos -= m.valor;
          break;
        case "Anulación de egreso":
          t.anulacionesEgreso += m.valor;
          break;
      }
      t.neto += m.valor;
      if (!Object.values(t).every(Number.isSafeInteger))
        throw Error("El balance supera el rango permitido");
      return t;
    },
    {
      recaudos: 0,
      anulacionesRecaudo: 0,
      egresos: 0,
      anulacionesEgreso: 0,
      neto: 0,
    },
  );
}

export function proyectarBalance(
  recibos: Recibo[],
  egresos: readonly Egreso[],
  filtros: FiltrosBalance,
  operadores: OperadoresRecibo = {},
  apertura?: AperturaCaja,
) {
  const todos = movimientosBalance(recibos, egresos, operadores);
  const movimientos = todos.filter(
    (m) => m.dia >= filtros.desde && m.dia <= filtros.hasta,
  );
  const totales = resumir(movimientos);
  const porMetodo = metodosEgreso.map((metodo) => ({
    metodo,
    ...resumir(movimientos.filter((m) => m.metodo === metodo)),
  }));
  const porCategoria = categoriasEgreso
    .map((categoria) => ({
      categoria,
      ...resumir(movimientos.filter((m) => m.categoria === categoria)),
    }))
    .filter((c) => c.egresos || c.anulacionesEgreso);
  const saldoAl = (dia: string, inclusive: boolean) => {
    if (!apertura || (inclusive ? dia < apertura.corte : dia <= apertura.corte))
      return null;
    const saldo =
      apertura.saldo +
      resumir(
        todos.filter(
          (m) =>
            m.dia > apertura.corte && (inclusive ? m.dia <= dia : m.dia < dia),
        ),
      ).neto;
    if (!Number.isSafeInteger(saldo)) throw Error("Saldo fuera de rango");
    return saldo;
  };
  return {
    totales,
    porMetodo,
    porCategoria,
    movimientos,
    acumulado: resumir(todos.filter((m) => m.dia <= filtros.hasta)).neto,
    apertura,
    saldoInicialPeriodo: saldoAl(filtros.desde, false),
    saldoFinal: saldoAl(filtros.hasta, true),
  };
}
export function paginaBalance(
  informe: ReturnType<typeof proyectarBalance>,
  pagina: number,
) {
  const paginas = Math.max(1, Math.ceil(informe.movimientos.length / 20));
  const actual = Math.min(paginas, Math.max(1, pagina));
  return {
    ...informe,
    movimientos: informe.movimientos.slice((actual - 1) * 20, actual * 20),
    cantidad: informe.movimientos.length,
    pagina: actual,
    paginas,
  };
}
export type PaginaBalance = ReturnType<typeof paginaBalance>;
