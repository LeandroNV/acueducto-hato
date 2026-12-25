import { z } from "zod";
import type { Recibo } from "./dominio";

const importe = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const numero = z.string().regex(/^\d{4}-\d{6,}$/);
const rol = z.enum(["admin", "tesorero", "contador", "consulta"]);
const medio = z.enum(["Efectivo", "Nequi", "Transferencia"]);
const linea = z
  .object({
    punto: z.number().int().nonnegative(),
    cargoId: z.string().min(1).max(36).optional(),
    concepto: z.string().min(1).max(160).optional(),
    anio: z.number().int().min(1900).max(9999),
    valor: importe.positive(),
    abono: importe,
  })
  .refine((l) => (l.cargoId ? !!l.concepto : l.punto > 0 && !l.concepto));

export const solicitudCobro = z
  .object({
    intento: z.uuid(),
    titular: z.string().min(1).max(36),
    lineas: z.array(linea).min(1).max(96),
    metodo: medio,
    recibido: importe,
    usado: importe.optional(),
    objetivo: importe.positive(),
    destino: z.enum(["Vueltas", "Saldo a favor"]),
  })
  .refine((s) => s.recibido > 0 || s.usado === s.objetivo);

export const solicitudAnulacion = z.object({
  intento: z.uuid(),
  numero,
  motivo: z.string().trim().min(1).max(500),
});
export type SolicitudCobro = z.infer<typeof solicitudCobro>;
export type SolicitudAnulacion = z.infer<typeof solicitudAnulacion>;
export type ResultadoCaja = { ok: true } | { ok: false; mensaje: string };

export const reciboGuardado: z.ZodType<Recibo> = z.object({
  numero,
  id: z.string().min(1),
  nombre: z.string().min(1),
  metodo: z.union([medio, z.literal("Saldo a favor")]),
  consumos: z
    .array(z.object({ numero, importe: importe.positive() }))
    .min(1)
    .optional(),
  lineas: z.array(linea).min(1),
  fecha: z.iso.datetime(),
  rol,
  recibido: importe,
  aplicado: importe.positive(),
  vueltas: importe,
  credito: importe,
  reverso: z
    .object({ motivo: z.string().min(1), fecha: z.iso.datetime(), rol })
    .optional(),
});
export const tipoMovimiento = z.enum(["cobro", "anulacion"]);
export type TipoMovimiento = z.infer<typeof tipoMovimiento>;

export function proyectarRecibos(
  movimientos: { tipo: TipoMovimiento; recibo: Recibo }[],
) {
  const recibos = new Map<string, Recibo>();
  for (const { tipo, recibo } of movimientos) {
    const previo = recibos.get(recibo.numero);
    if (tipo === "cobro" && !previo && !recibo.reverso) {
      recibos.set(recibo.numero, recibo);
    } else if (
      tipo === "anulacion" &&
      previo &&
      !previo.reverso &&
      recibo.reverso
    ) {
      recibos.set(recibo.numero, { ...previo, reverso: recibo.reverso });
    } else {
      throw new Error("Historial de caja inconsistente");
    }
  }
  return [...recibos.values()];
}
