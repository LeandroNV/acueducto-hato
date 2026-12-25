"use server";

import { z } from "zod";
import { config, identidad } from "../acceso/sesion";
import { proyectoProduccion } from "../acceso/entorno";
import { leerPadronDev } from "@/infraestructura/appwrite/padron";
import { leerCaja } from "@/infraestructura/appwrite/caja";
import { idsPorDocumento } from "./directorio-produccion";
import {
  leerPadronActual,
  leerCatalogoProduccion,
  leerFichaProduccion,
} from "@/infraestructura/appwrite/padron-produccion";

export async function consultarDocumento(texto: unknown) {
  const entrada = z.string().min(1).max(32).regex(/\d/).safeParse(texto);
  if (!entrada.success) return null;
  const actor = await identidad();
  if (!actor || actor === "denegado") return null;
  try {
    const padron =
      config()?.project === proyectoProduccion
        ? await leerPadronActual((await leerCaja()).eventosPadron)
        : await leerPadronDev();
    return idsPorDocumento(padron.titulares, entrada.data);
  } catch {
    return null;
  }
}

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
