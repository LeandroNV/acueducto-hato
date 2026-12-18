import { z } from "zod";
import type { Registro, Titular } from "../titulares/dominio";
import type { Recibo } from "./dominio";

const id = z.string().min(1).max(36);
export const matricula = 1_000_000;
export const nuevoCargo = z.discriminatedUnion("tipo", [
  z.object({
    intento: z.uuid(),
    titular: id,
    tipo: z.literal("matricula"),
    punto: z.number().int().positive(),
  }),
  z.object({
    intento: z.uuid(),
    titular: id,
    tipo: z.literal("otro"),
    concepto: z.string().trim().min(3).max(160),
    valor: z.number().int().min(1).max(2_147_483_647),
    punto: z.number().int().nonnegative(),
  }),
]);
export const cancelarCargo = z.object({
  intento: z.uuid(),
  cargo: id,
  motivo: z.string().trim().min(1).max(500),
});
export const cargoGuardado = z.object({
  $id: id,
  titular_id: id,
  punto_id: id.nullish(),
  tipo: z.enum(["matricula", "otro"]),
  concepto: z.string().min(1),
  anio: z.number().int(),
  valor: z.number().int().positive(),
  fecha: z.string(),
  actor_id: id,
});
export const cargoAnulado = z.object({
  $id: id,
  intento_id: id,
  motivo: z.string().min(1),
  fecha: z.string(),
  actor_id: id,
});
export type Cargo = z.infer<typeof cargoGuardado>;
export type CargoAnulado = z.infer<typeof cargoAnulado>;
export type OtrosCargos = { cargos: Cargo[]; anulados: CargoAnulado[] };
export function tieneAbonos(cargo: string, recibos: Recibo[]) {
  return recibos.some(
    (r) =>
      !r.reverso && r.lineas.some((l) => l.cargoId === cargo && l.abono > 0),
  );
}
export function adjuntarCargos(
  t: Titular & { idsPuntos: string[] },
  estado: OtrosCargos,
): Titular & { idsPuntos: string[] } {
  const adicionales = estado.cargos
    .filter((c) => c.titular_id === t.id)
    .map((c): Registro => {
      const punto = c.punto_id ? t.idsPuntos.indexOf(c.punto_id) + 1 : 0;
      if (c.punto_id && !punto) throw Error("Cargo sin punto vigente");
      const anulado = estado.anulados.find((a) => a.$id === c.$id);
      return {
        punto,
        anio: c.anio,
        valor: c.valor,
        cargoId: c.$id,
        concepto: c.concepto,
        ...(anulado
          ? { estado: "Anulado", motivoAnulacion: anulado.motivo }
          : { estado: "Pendiente" }),
      };
    });
  return { ...t, registros: [...t.registros, ...adicionales] };
}
