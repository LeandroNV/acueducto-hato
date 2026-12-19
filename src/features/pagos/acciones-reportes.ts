"use server";

import { z } from "zod";
import { identidad } from "@/features/acceso/sesion";
import { leerCaja } from "@/infraestructura/appwrite/caja";
import {
  consultaRecaudos,
  filtrosRecaudos,
  paginaRecaudos,
  proyectarRecaudos,
} from "./reporte-recaudos";

const solicitud = z.object({
  filtros: filtrosRecaudos,
  pagina: z.number().int().positive(),
});

export async function consultarReporteRecaudos(datos: unknown) {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !consultaRecaudos(actor.rol))
    return {
      ok: false as const,
      mensaje: "Tu sesión no permite consultar reportes financieros.",
    };
  const entrada = solicitud.safeParse(datos);
  if (!entrada.success)
    return { ok: false as const, mensaje: "Revisa el período y los filtros." };
  try {
    const { recibos, operadores } = await leerCaja();
    return {
      ok: true as const,
      reporte: paginaRecaudos(
        proyectarRecaudos(recibos, entrada.data.filtros, operadores),
        entrada.data.pagina,
      ),
    };
  } catch {
    return {
      ok: false as const,
      mensaje: "No se pudo consultar el libro contable. Inténtalo de nuevo.",
    };
  }
}
