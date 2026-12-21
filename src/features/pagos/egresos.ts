import { z } from "zod";
import { anula, cobra, type Rol } from "./dominio";
import { fechaBogota } from "./tarifas";

export const categoriasEgreso = [
  "Mantenimiento",
  "Reparaciones",
  "Materiales e insumos",
  "Servicios",
  "Transporte",
  "Administración",
  "Otros",
] as const;
export const metodosEgreso = ["Efectivo", "Nequi", "Transferencia"] as const;

export const solicitudEgreso = z.discriminatedUnion("tipo", [
  z.object({
    tipo: z.literal("registrar_egreso"),
    intento: z.uuid(),
    fechaPago: z.iso.date(),
    categoria: z.enum(categoriasEgreso),
    concepto: z.string().trim().min(3).max(200),
    beneficiario: z.string().trim().min(2).max(160),
    valor: z.number().int().positive().max(2_147_483_647),
    metodo: z.enum(metodosEgreso),
    soporte: z.string().trim().max(200),
  }),
  z.object({
    tipo: z.literal("anular_egreso"),
    intento: z.uuid(),
    egreso: z.uuid(),
    motivo: z.string().trim().min(3).max(500),
  }),
]);
export type SolicitudEgreso = z.infer<typeof solicitudEgreso>;
export const eventoEgreso = z.object({
  solicitud: solicitudEgreso,
  fecha: z.iso.datetime(),
  rol: z.enum(["admin", "contador", "tesorero"]),
});
export type EventoEgreso = z.infer<typeof eventoEgreso>;
type Registro = Extract<SolicitudEgreso, { tipo: "registrar_egreso" }>;
export type Egreso = Registro & {
  registrado: string;
  actor: string;
  rol: Rol;
  anulacion?: { fecha: string; actor: string; rol: Rol; motivo: string };
};

export const consultaEgresos = (rol: Rol) => rol !== "consulta";
export function autorizaEgreso(rol: Rol, solicitud: SolicitudEgreso) {
  return solicitud.tipo === "registrar_egreso" ? cobra(rol) : anula(rol);
}

export function validarEgreso(
  egresos: readonly Egreso[],
  solicitud: SolicitudEgreso,
  hoy: string,
) {
  if (solicitud.tipo === "registrar_egreso") {
    if (solicitud.fechaPago > hoy)
      return "La fecha del pago no puede ser futura.";
    if (egresos.some((e) => e.intento === solicitud.intento))
      return "El egreso ya existe.";
  } else if (
    !egresos.some((e) => e.intento === solicitud.egreso && !e.anulacion)
  ) {
    return "El egreso no está disponible o ya fue anulado.";
  }
  return null;
}

export function aplicarEgreso(
  egresos: readonly Egreso[],
  evento: EventoEgreso,
  actor: string,
): Egreso[] {
  const { solicitud, fecha, rol } = evento;
  const problema = validarEgreso(
    egresos,
    solicitud,
    fechaBogota(new Date(fecha)),
  );
  if (!actor || !autorizaEgreso(rol, solicitud) || problema)
    throw Error(problema ?? "Operación de egreso no autorizada");
  if (solicitud.tipo === "registrar_egreso")
    return [...egresos, { ...solicitud, registrado: fecha, actor, rol }];
  return egresos.map((e) =>
    e.intento === solicitud.egreso
      ? { ...e, anulacion: { fecha, actor, rol, motivo: solicitud.motivo } }
      : e,
  );
}

export const filtrosEgresos = z
  .object({
    desde: z.iso.date(),
    hasta: z.iso.date(),
    categoria: z.enum(["Todas", ...categoriasEgreso]),
    estado: z.enum(["Todos", "Registrados", "Anulados"]),
  })
  .refine((f) => f.desde <= f.hasta);
export type FiltrosEgresos = z.infer<typeof filtrosEgresos>;
export function filtrarEgresos(
  egresos: readonly Egreso[],
  filtros: FiltrosEgresos,
  pagina = 1,
) {
  const visibles = egresos
    .filter(
      (e) =>
        e.fechaPago >= filtros.desde &&
        e.fechaPago <= filtros.hasta &&
        (filtros.categoria === "Todas" || e.categoria === filtros.categoria) &&
        (filtros.estado === "Todos" ||
          (filtros.estado === "Anulados" ? !!e.anulacion : !e.anulacion)),
    )
    .sort(
      (a, b) =>
        b.fechaPago.localeCompare(a.fechaPago) ||
        b.registrado.localeCompare(a.registrado),
    );
  const total = visibles.reduce((s, e) => s + (e.anulacion ? 0 : e.valor), 0);
  const paginas = Math.max(1, Math.ceil(visibles.length / 20));
  const actual = Math.min(pagina, paginas);
  return {
    total,
    cantidad: visibles.length,
    pagina: actual,
    paginas,
    egresos: visibles.slice((actual - 1) * 20, actual * 20),
  };
}
