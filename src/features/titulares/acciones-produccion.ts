"use server";

import { z } from "zod";
import {
  leerDirectorioProduccion,
  leerFichaProduccion,
} from "@/infraestructura/appwrite/padron-produccion";

const solicitud = z.object({
  busqueda: z.string().max(160),
  filtro: z.enum(["Todos", "Pendientes", "Al día"]),
  cursor: z.string().min(1).max(36).optional(),
});

export async function consultarDirectorioProduccion(datos: unknown) {
  const entrada = solicitud.safeParse(datos);
  if (!entrada.success)
    return { ok: false as const, mensaje: "Revisa la búsqueda." };
  try {
    return {
      ok: true as const,
      pagina: await leerDirectorioProduccion(entrada.data),
    };
  } catch {
    return {
      ok: false as const,
      mensaje:
        "La consulta no está disponible. Comprueba tu sesión e inténtalo de nuevo.",
    };
  }
}

export async function consultarFichaProduccion(id: unknown) {
  const entrada = z.string().min(1).max(36).safeParse(id);
  if (!entrada.success)
    return { ok: false as const, mensaje: "Titular no válido." };
  try {
    return {
      ok: true as const,
      titular: await leerFichaProduccion(entrada.data),
    };
  } catch {
    return {
      ok: false as const,
      mensaje:
        "No se pudo consultar el titular. Comprueba tu sesión e inténtalo de nuevo.",
    };
  }
}
