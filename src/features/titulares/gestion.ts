import { z } from "zod";
import { fechaBogota } from "../pagos/tarifas";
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
  z.object({
    intento: z.uuid(),
    tipo: z.literal("agregar_punto"),
    titular: id,
  }),
  z.object({
    intento: z.uuid(),
    tipo: z.literal("retirar_punto"),
    titular: id,
    punto: id,
    motivo: z.string().trim().min(1).max(500),
  }),
  z.object({
    intento: z.uuid(),
    tipo: z.literal("traspasar_punto"),
    titular: id,
    punto: id,
    destino: id,
    motivo: z.string().trim().min(1).max(500),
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
  const puntos = inicializarPeriodos(periodos);
  for (const { solicitud, fecha } of eventos) {
    if (
      solicitud.tipo === "agregar_punto" ||
      solicitud.tipo === "retirar_punto" ||
      solicitud.tipo === "traspasar_punto"
    ) {
      if (!actuales.has(solicitud.titular))
        throw Error("Titular no disponible");
      const anio = Number(fechaBogota(new Date(fecha)).slice(0, 4));
      if (solicitud.tipo === "agregar_punto") {
        if (puntos.some((p) => p.id === solicitud.intento))
          throw Error("Punto duplicado");
        puntos.push({
          id: solicitud.intento,
          titular_id: solicitud.titular,
          primer_anio: anio + 1,
          ultimo_anio: null,
          orden: siguienteOrden(puntos, solicitud.titular),
        });
        continue;
      }
      const propio = puntos.find(
        (p) =>
          p.id === solicitud.punto &&
          p.titular_id === solicitud.titular &&
          !p.traspasado &&
          p.ultimo_anio === null,
      );
      if (!propio) throw Error("El punto ya no está activo en este titular");
      if (solicitud.tipo === "retirar_punto") {
        propio.ultimo_anio = anio;
        continue;
      }
      if (
        solicitud.destino === solicitud.titular ||
        !actuales.has(solicitud.destino)
      )
        throw Error("Titular de destino inválido");
      propio.traspasado = true;
      const previo = puntos.find(
        (p) => p.id === propio.id && p.titular_id === solicitud.destino,
      );
      if (previo) {
        previo.traspasado = false;
        previo.ultimo_anio = null;
      } else {
        puntos.push({
          ...propio,
          titular_id: solicitud.destino,
          orden: siguienteOrden(puntos, solicitud.destino),
          traspasado: false,
        });
      }
      continue;
    }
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
  return { titulares: [...actuales.values()], periodos: puntos };
}

function inicializarPeriodos(periodos: PeriodoPunto[]) {
  const porTitular = Map.groupBy(periodos, (p) => p.titular_id);
  return [...porTitular.values()].flatMap((ps) =>
    [...ps]
      .sort((a, b) => a.id.localeCompare(b.id, "es", { numeric: true }))
      .map((p, i) => ({ ...p, orden: p.orden ?? i + 1 })),
  );
}
function siguienteOrden(periodos: PeriodoPunto[], titular: string) {
  return (
    Math.max(
      0,
      ...periodos
        .filter((p) => p.titular_id === titular)
        .map((p) => p.orden ?? 0),
    ) + 1
  );
}
