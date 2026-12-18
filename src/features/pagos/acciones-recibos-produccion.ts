"use server";

import { z } from "zod";
import { config, identidad } from "@/features/acceso/sesion";
import { proyectoProduccion } from "@/features/acceso/entorno";
import { leerCaja } from "@/infraestructura/appwrite/caja";
import { paginaRecibos } from "./recibos-produccion";

const solicitud = z.object({
  busqueda: z.string().max(160),
  estado: z.enum(["Todos", "Registrados", "Anulados"]),
  cursor: z
    .string()
    .regex(/^\d{4}-\d{6,}$/)
    .max(36)
    .optional(),
});

export async function consultarRecibosProduccion(datos: unknown) {
  const actor = await identidad();
  const cfg = config();
  if (
    !actor ||
    actor === "denegado" ||
    cfg?.project !== proyectoProduccion ||
    cfg.team !== "personal"
  )
    return {
      ok: false as const,
      mensaje: "Tu sesión no permite consultar los recibos de producción.",
    };
  const entrada = solicitud.safeParse(datos);
  if (!entrada.success)
    return { ok: false as const, mensaje: "Revisa la búsqueda de recibos." };
  try {
    const { recibos } = await leerCaja();
    return { ok: true as const, pagina: paginaRecibos(recibos, entrada.data) };
  } catch {
    return {
      ok: false as const,
      mensaje: "No se pudo consultar el libro contable. Reintenta.",
    };
  }
}
