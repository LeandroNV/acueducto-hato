import { z } from "zod";
import { coincide, type Titular } from "../titulares/dominio";
import { fechaBogota } from "./tarifas";

export const conceptosCartera = ["Todos", "Anualidades", "Cargos"] as const;
export const vencimientosCartera = [
  "Todos",
  "Vencidos",
  "No vencidos",
  "Sin fecha",
] as const;
export const filtrosCartera = z.object({
  busqueda: z.string().max(160),
  anio: z.string().regex(/^(Todos|\d{4})$/),
  concepto: z.enum(conceptosCartera),
  vencimiento: z.enum(vencimientosCartera),
});
export type FiltrosCartera = z.infer<typeof filtrosCartera>;
export const filtrosInicialesCartera: FiltrosCartera = {
  busqueda: "",
  anio: "Todos",
  concepto: "Todos",
  vencimiento: "Todos",
};
export type ObligacionPendiente = {
  titularId: string;
  titular: string;
  punto: number;
  anio: number;
  concepto: string;
  cargo: boolean;
  vencimiento: "Vencidos" | "No vencidos" | "Sin fecha";
  abonado: number;
  saldo: number;
};
export type DeudaTitular = {
  id: string;
  nombre: string;
  saldo: number;
  vencido: number;
  obligaciones: ObligacionPendiente[];
};

export function proyectarCartera(
  titulares: Titular[],
  filtros: FiltrosCartera,
  dia = fechaBogota(new Date()),
) {
  const pendientes: ObligacionPendiente[] = titulares.flatMap((t) =>
    t.registros.flatMap((r) => {
      if (r.estado !== "Pendiente") return [];
      const cargo = !!r.cargoId;
      return [
        {
          titularId: t.id,
          titular: t.nombre,
          punto: r.punto,
          anio: r.anio,
          concepto: cargo ? (r.concepto ?? "Cargo") : "Anualidad",
          cargo,
          vencimiento: cargo
            ? ("Sin fecha" as const)
            : dia > `${r.anio}-12-31`
              ? ("Vencidos" as const)
              : ("No vencidos" as const),
          abonado: r.abonado ?? r.abonoHistorico ?? 0,
          saldo: r.valor,
        },
      ];
    }),
  );
  const anios = [...new Set(pendientes.map((r) => r.anio))].sort(
    (a, b) => b - a,
  );
  const ids = new Set(
    titulares.filter((t) => coincide(t, filtros.busqueda)).map((t) => t.id),
  );
  const detalle = pendientes.filter(
    (r) =>
      ids.has(r.titularId) &&
      (filtros.anio === "Todos" || r.anio === Number(filtros.anio)) &&
      (filtros.concepto === "Todos" ||
        (filtros.concepto === "Cargos" ? r.cargo : !r.cargo)) &&
      (filtros.vencimiento === "Todos" ||
        r.vencimiento === filtros.vencimiento),
  );
  detalle.sort(
    (a, b) =>
      a.anio - b.anio ||
      a.punto - b.punto ||
      a.concepto.localeCompare(b.concepto, "es"),
  );
  const porTitular = [...Map.groupBy(detalle, (r) => r.titularId)]
    .map(([id, obligaciones]): DeudaTitular => ({
      id,
      nombre: obligaciones[0].titular,
      saldo: obligaciones.reduce((n, r) => n + r.saldo, 0),
      vencido: obligaciones
        .filter((r) => r.vencimiento === "Vencidos")
        .reduce((n, r) => n + r.saldo, 0),
      obligaciones,
    }))
    .sort(
      (a, b) =>
        b.saldo - a.saldo ||
        a.nombre.localeCompare(b.nombre, "es") ||
        a.id.localeCompare(b.id),
    );
  const total = detalle.reduce(
    (t, r) => {
      t.saldo += r.saldo;
      t.obligaciones++;
      if (r.vencimiento === "Vencidos") t.vencido += r.saldo;
      else if (r.vencimiento === "No vencidos") t.noVencido += r.saldo;
      else t.sinFecha += r.saldo;
      return t;
    },
    {
      saldo: 0,
      obligaciones: 0,
      vencido: 0,
      noVencido: 0,
      sinFecha: 0,
      titulares: porTitular.length,
      titularesVencidos: porTitular.filter((t) => t.vencido > 0).length,
    },
  );
  const porAnio = [...Map.groupBy(detalle, (r) => r.anio)]
    .map(([anio, obligaciones]) => ({
      anio,
      saldo: obligaciones.reduce((n, r) => n + r.saldo, 0),
      obligaciones: obligaciones.length,
    }))
    .sort((a, b) => a.anio - b.anio);
  const saldoGlobal = pendientes.reduce((n, r) => n + r.saldo, 0);
  if (![saldoGlobal, ...Object.values(total)].every(Number.isSafeInteger))
    throw Error("Importes fuera del rango permitido");
  return { dia, anios, saldoGlobal, total, porTitular, porAnio, detalle };
}

export function paginaCartera(
  reporte: ReturnType<typeof proyectarCartera>,
  pagina: number,
) {
  const paginas = Math.max(1, Math.ceil(reporte.porTitular.length / 20));
  const actual = Math.min(Math.max(1, pagina), paginas);
  return {
    dia: reporte.dia,
    anios: reporte.anios,
    saldoGlobal: reporte.saldoGlobal,
    total: reporte.total,
    porAnio: reporte.porAnio,
    titulares: reporte.porTitular.slice((actual - 1) * 20, actual * 20),
    pagina: actual,
    paginas,
  };
}
export type PaginaCartera = ReturnType<typeof paginaCartera>;
