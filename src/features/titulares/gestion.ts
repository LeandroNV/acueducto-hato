import { z } from "zod";
import type { Identificacion, PeriodoPunto } from "./directorio-produccion";

const id = z.string().min(1).max(36);
const identidad = {
  nombre: z.string().trim().min(2).max(160),
  documento: z.string().trim().max(32).optional(),
};
export const solicitudPadron = z.discriminatedUnion("tipo", [
  z.object({ intento: z.uuid(), tipo: z.literal("alta"), ...identidad }),
  z.object({
    intento: z.uuid(),
    tipo: z.literal("actualizar"),
    titular: id,
    ...identidad,
  }),
]);
export type SolicitudPadron = z.infer<typeof solicitudPadron>;
export const eventoPadron = z.object({
  solicitud: solicitudPadron,
  fecha: z.iso.datetime(),
});
export type EventoPadron = z.infer<typeof eventoPadron>;

export function proyectarPadron(
  titulares: Identificacion[],
  periodos: PeriodoPunto[],
  eventos: EventoPadron[],
) {
  const actuales = new Map(titulares.map((t) => [t.id, { ...t }]));
  for (const { solicitud } of eventos) {
    const titular =
      solicitud.tipo === "alta" ? solicitud.intento : solicitud.titular;
    if ((solicitud.tipo === "alta") === actuales.has(titular))
      throw Error("Identidad de titular inconsistente");
    const documento =
      solicitud.documento === undefined
        ? actuales.get(titular)?.documento
        : solicitud.documento || undefined;
    if (
      documento &&
      [...actuales.values()].some(
        (t) => t.id !== titular && t.documento === documento,
      )
    )
      throw Error("El documento ya pertenece a otro titular.");
    actuales.set(titular, { id: titular, nombre: solicitud.nombre, documento });
  }
  return { titulares: [...actuales.values()], periodos };
}
