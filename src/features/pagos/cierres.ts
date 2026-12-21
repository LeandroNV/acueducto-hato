import { z } from "zod";
import type { Rol } from "./dominio";
import type { AperturaCaja, proyectarBalance } from "./balance-financiero";
import { fechaBogota } from "./tarifas";

export const periodoCierre = z.object({
  periodo: z
    .string()
    .regex(/^\d{4}$/)
    .refine((p) => Number(p) >= 1900 && Number(p) < 9999),
});
export type PeriodoCierre = z.infer<typeof periodoCierre>;
const importe = z.number().int().safe();
export const resumenCierre = z.object({
  desde: z.iso.date(),
  hasta: z.iso.date(),
  saldoInicial: importe,
  saldoFinal: importe,
  totales: z.object({
    recaudos: importe,
    anulacionesRecaudo: importe,
    egresos: importe,
    anulacionesEgreso: importe,
    neto: importe,
  }),
  cantidad: z.number().int().nonnegative(),
});
export type ResumenCierre = z.infer<typeof resumenCierre>;
export const tipoCierre = "cerrar_periodo";
export const tipoReapertura = "reabrir_periodo";
export const solicitudCierre = z.object({
  intento: z.uuid(),
  periodo: periodoCierre,
  revision: z.number().int().nonnegative(),
  referencia: z.string().trim().min(3).max(300),
  resumen: resumenCierre,
});
export const solicitudReapertura = z.object({
  intento: z.uuid(),
  cierre: z.uuid(),
  motivo: z.string().trim().min(3).max(500),
  revision: z.number().int().nonnegative(),
});
export type SolicitudCierre = z.infer<typeof solicitudCierre>;
export type SolicitudReapertura = z.infer<typeof solicitudReapertura>;
const registroCierre = z.object({
  tipo: z.literal(tipoCierre),
  solicitud: solicitudCierre,
  fecha: z.iso.datetime(),
  rol: z.enum(["admin", "contador"]),
  resumen: resumenCierre,
});
const registroReapertura = z.object({
  tipo: z.literal(tipoReapertura),
  solicitud: solicitudReapertura,
  fecha: z.iso.datetime(),
  rol: z.literal("admin"),
});
export const eventoCierre = z.discriminatedUnion("tipo", [
  registroCierre,
  registroReapertura,
]);
export type EventoCierre = z.infer<typeof eventoCierre>;
export type Cierre = z.infer<typeof registroCierre> & {
  actor: string;
  revision: number;
  reapertura?: {
    intento: string;
    motivo: string;
    fecha: string;
    actor: string;
    revision: number;
  };
};
export const puedeCerrar = (rol: Rol) => rol === "admin" || rol === "contador";
export const puedeReabrir = (rol: Rol) => rol === "admin";
export const esTipoCierre = (tipo: string) =>
  tipo === tipoCierre || tipo === tipoReapertura;

function diaSiguiente(dia: string) {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
export function rangoCierre(p: PeriodoCierre, apertura?: AperturaCaja) {
  const inicio = `${p.periodo}-01-01`;
  const posterior = apertura ? diaSiguiente(apertura.corte) : inicio;
  return {
    desde: posterior > inicio ? posterior : inicio,
    hasta: `${p.periodo}-12-31`,
  };
}
export const mismoPeriodo = (a: PeriodoCierre, b: PeriodoCierre) =>
  a.periodo === b.periodo;
export function periodoCerrado(cierres: readonly Cierre[], dia: string) {
  return cierres.some(
    (c) => !c.reapertura && dia.slice(0, 4) === c.solicitud.periodo.periodo,
  );
}
export function siguientePeriodo(
  apertura: AperturaCaja,
  cierres: readonly Cierre[],
) {
  const ultimo = cierres
    .filter((c) => !c.reapertura)
    .map((c) => c.resumen.hasta)
    .sort()
    .at(-1);
  return diaSiguiente(ultimo ?? apertura.corte).slice(0, 4);
}
export function validarCierre(
  periodo: PeriodoCierre,
  apertura: AperturaCaja | undefined,
  cierres: readonly Cierre[],
  hoy: string,
) {
  if (!apertura) return "Registra primero la apertura financiera de caja.";
  const rango = rangoCierre(periodo, apertura);
  if (rango.desde > rango.hasta)
    return "El ejercicio es anterior al inicio de la operación financiera.";
  if (rango.hasta >= hoy) return "El ejercicio todavía no ha finalizado.";
  if (
    cierres.some(
      (c) => !c.reapertura && mismoPeriodo(c.solicitud.periodo, periodo),
    )
  )
    return "El ejercicio ya está cerrado.";
  if (periodo.periodo !== siguientePeriodo(apertura, cierres))
    return `Cierra primero el ejercicio ${siguientePeriodo(apertura, cierres)}.`;
  return null;
}
export function validarReapertura(cierres: readonly Cierre[], id: string) {
  const activos = cierres
    .filter((c) => !c.reapertura)
    .sort((a, b) =>
      b.solicitud.periodo.periodo.localeCompare(a.solicitud.periodo.periodo),
    );
  const objetivo = activos.find((c) => c.solicitud.intento === id);
  if (!objetivo) return "El ejercicio no está cerrado o ya fue reabierto.";
  if (activos[0]?.solicitud.intento !== id)
    return `Reabre primero el ejercicio ${activos[0].solicitud.periodo.periodo}; su saldo depende del anterior.`;
  return null;
}
export function resumirCierre(
  informe: ReturnType<typeof proyectarBalance>,
  rango: { desde: string; hasta: string },
): ResumenCierre {
  if (informe.saldoInicialPeriodo === null || informe.saldoFinal === null)
    throw Error("Falta el saldo de apertura del período");
  if (informe.saldoInicialPeriodo + informe.totales.neto !== informe.saldoFinal)
    throw Error("El saldo del ejercicio no concilia");
  return resumenCierre.parse({
    ...rango,
    saldoInicial: informe.saldoInicialPeriodo,
    saldoFinal: informe.saldoFinal,
    totales: informe.totales,
    cantidad: informe.movimientos.length,
  });
}
export function aplicarEventoCierre(
  cierres: readonly Cierre[],
  evento: EventoCierre,
  actor: string,
  revision: number,
  apertura?: AperturaCaja,
): Cierre[] {
  if (!actor || evento.solicitud.revision !== revision - 1)
    throw Error("Identidad o revisión del cierre inválida");
  if (evento.tipo === tipoCierre) {
    const dia = fechaBogota(new Date(evento.fecha));
    if (
      !puedeCerrar(evento.rol) ||
      validarCierre(evento.solicitud.periodo, apertura, cierres, dia) ||
      JSON.stringify(evento.solicitud.resumen) !==
        JSON.stringify(evento.resumen)
    )
      throw Error("Cierre no permitido");
    return [...cierres, { ...evento, actor, revision }];
  }
  if (
    !puedeReabrir(evento.rol) ||
    validarReapertura(cierres, evento.solicitud.cierre)
  )
    throw Error("Reapertura no permitida");
  return cierres.map((c) =>
    c.solicitud.intento === evento.solicitud.cierre
      ? {
          ...c,
          reapertura: {
            intento: evento.solicitud.intento,
            motivo: evento.solicitud.motivo,
            fecha: evento.fecha,
            actor,
            revision,
          },
        }
      : c,
  );
}
