import { z } from "zod";
import { saldoUsado, type Recibo, type Rol } from "./dominio";
import { fechaBogota } from "./tarifas";

export const metodos = [
  "Todos",
  "Efectivo",
  "Nequi",
  "Transferencia",
  "Saldo a favor",
] as const;
export const tipos = ["Todos", "Cobros", "Anulaciones"] as const;
export const filtrosRecaudos = z
  .object({
    desde: z.iso.date(),
    hasta: z.iso.date(),
    metodo: z.enum(metodos),
    tipo: z.enum(tipos),
  })
  .refine((f) => f.desde <= f.hasta, {
    message: "La fecha inicial debe ser anterior o igual a la final.",
  });
export type FiltrosRecaudos = z.infer<typeof filtrosRecaudos>;
export type OperadoresRecibo = Record<
  string,
  { cobro: string; anulacion?: string }
>;
export type MovimientoRecaudo = {
  numero: string;
  titular: string;
  fecha: string;
  tipo: "Cobro" | "Anulación";
  metodo: Recibo["metodo"];
  usado: number;
  rol: Rol;
  operador?: string;
  motivo?: string;
  recibido: number;
  vueltas: number;
  aplicado: number;
  credito: number;
  neto: number;
};

export const consultaRecaudos = (rol: Rol) =>
  rol === "admin" || rol === "contador" || rol === "tesorero";

export function filtrosMes(hoy = fechaBogota(new Date())): FiltrosRecaudos {
  return {
    desde: `${hoy.slice(0, 7)}-01`,
    hasta: hoy,
    metodo: "Todos",
    tipo: "Todos",
  };
}

export function proyectarRecaudos(
  recibos: Recibo[],
  filtros: FiltrosRecaudos,
  operadores: OperadoresRecibo = {},
) {
  const movimientos: MovimientoRecaudo[] = [];
  for (const r of recibos) {
    if (filtros.metodo !== "Todos" && filtros.metodo !== r.metodo) continue;
    const incluir = (
      fecha: string,
      tipo: MovimientoRecaudo["tipo"],
      rol: Rol,
      operador?: string,
      motivo?: string,
    ) => {
      const dia = fechaBogota(new Date(fecha));
      if (
        dia < filtros.desde ||
        dia > filtros.hasta ||
        (filtros.tipo !== "Todos" &&
          filtros.tipo !== (tipo === "Cobro" ? "Cobros" : "Anulaciones"))
      )
        return;
      const signo = tipo === "Cobro" ? 1 : -1;
      movimientos.push({
        numero: r.numero,
        titular: r.nombre,
        fecha,
        tipo,
        metodo: r.metodo,
        rol,
        operador,
        motivo,
        recibido: signo * r.recibido,
        vueltas: signo * r.vueltas,
        aplicado: signo * r.aplicado,
        credito: signo * (r.credito - saldoUsado(r)),
        usado: signo * saldoUsado(r),
        neto: signo * (r.recibido - r.vueltas),
      });
    };
    incluir(r.fecha, "Cobro", r.rol, operadores[r.numero]?.cobro);
    if (r.reverso)
      incluir(
        r.reverso.fecha,
        "Anulación",
        r.reverso.rol,
        operadores[r.numero]?.anulacion,
        r.reverso.motivo,
      );
  }
  movimientos.sort(
    (a, b) =>
      b.fecha.localeCompare(a.fecha) ||
      b.numero.localeCompare(a.numero, "es", { numeric: true }) ||
      (a.tipo === b.tipo ? 0 : a.tipo === "Anulación" ? -1 : 1),
  );
  const totales = movimientos.reduce(
    (t, m) => {
      if (m.tipo === "Cobro") {
        t.cobros++;
        t.recaudado += m.neto;
      } else {
        t.anulaciones++;
        t.revertido += -m.neto;
      }
      t.neto += m.neto;
      t.aplicado += m.aplicado;
      t.credito += m.credito;
      if (!Object.values(t).every(Number.isSafeInteger))
        throw Error("El total del reporte supera el rango permitido");
      return t;
    },
    {
      cobros: 0,
      anulaciones: 0,
      recaudado: 0,
      revertido: 0,
      neto: 0,
      aplicado: 0,
      credito: 0,
    },
  );
  const porMetodo = metodos
    .filter((m) => m !== "Todos" && m !== "Saldo a favor")
    .map((metodo) => ({
      metodo,
      neto: movimientos
        .filter((m) => m.metodo === metodo)
        .reduce((n, m) => n + m.neto, 0),
    }));
  return { movimientos, totales, porMetodo };
}

export const TAMANO_REPORTE = 20;
export function paginaRecaudos(
  reporte: ReturnType<typeof proyectarRecaudos>,
  pagina: number,
) {
  const paginas = Math.max(
    1,
    Math.ceil(reporte.movimientos.length / TAMANO_REPORTE),
  );
  const actual = Math.min(Math.max(1, pagina), paginas);
  return {
    totales: reporte.totales,
    porMetodo: reporte.porMetodo,
    movimientos: reporte.movimientos.slice(
      (actual - 1) * TAMANO_REPORTE,
      actual * TAMANO_REPORTE,
    ),
    resultados: reporte.movimientos.length,
    pagina: actual,
    paginas,
  };
}
export type PaginaRecaudos = ReturnType<typeof paginaRecaudos>;
