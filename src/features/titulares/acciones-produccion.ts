"use server";

import { z } from "zod";
import {
  leerCatalogoProduccion,
  leerFichaProduccion,
} from "@/infraestructura/appwrite/padron-produccion";

export async function consultarCatalogoProduccion() {
  try {
    return {
      ok: true as const,
      catalogo: await leerCatalogoProduccion(),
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
