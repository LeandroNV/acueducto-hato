import type { Rol } from "./dominio";
import { z } from "zod";
import { tarifaAlDia, type Tarifa } from "./tarifas";

export const solicitudTarifa = z.object({
  intento: z.uuid(),
  desde: z.iso.date(),
  valor: z.number().int().positive().max(2_147_483_647),
  anterior: z.object({
    desde: z.iso.date(),
    valor: z.number().int().positive(),
  }),
});

export type SolicitudTarifa = z.infer<typeof solicitudTarifa>;
export type TarifaRegistrada = Tarifa & { registrada?: string; actor?: string };
export const administraTarifas = (rol: Rol) => rol === "admin";

export function validarNuevaTarifa(
  historial: readonly Tarifa[],
  solicitud: Omit<SolicitudTarifa, "intento">,
  hoy: string,
) {
  tarifaAlDia(historial, hoy);
  const ultima = [...historial].sort((a, b) =>
    b.desde.localeCompare(a.desde),
  )[0];
  if (
    ultima.desde !== solicitud.anterior.desde ||
    ultima.valor !== solicitud.anterior.valor
  )
    return "El historial cambió. Cierra el asistente y revisa la última tarifa.";
  if (solicitud.desde < hoy || solicitud.desde <= ultima.desde)
    return "La vigencia debe ser desde hoy y posterior a la última tarifa registrada.";
  if (solicitud.valor <= ultima.valor)
    return "El nuevo valor debe ser superior a la última tarifa registrada.";
  return null;
}
