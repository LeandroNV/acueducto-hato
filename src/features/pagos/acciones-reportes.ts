"use server";

import { z } from "zod";
import { filtrosCartera, paginaCartera } from "./reporte-cartera";
import { leerReporteCartera } from "@/infraestructura/appwrite/reporte-cartera";
import { config, identidad } from "@/features/acceso/sesion";
import {
  cajaProduccionHabilitada,
  ConflictoCaja,
  ejecutarCaja,
  leerCaja,
} from "@/infraestructura/appwrite/caja";
import {
  filtrosBalance,
  paginaBalance,
  proyectarBalance,
  solicitudAperturaCaja,
  tipoAperturaCaja,
} from "./balance-financiero";
import { tablaAperturaCaja } from "@/infraestructura/appwrite/apertura-caja";
import { proyectoProduccion } from "@/features/acceso/entorno";
import { createHash } from "node:crypto";
import { fechaBogota } from "./tarifas";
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

export async function consultarBalance(datos: unknown) {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !consultaRecaudos(actor.rol))
    return {
      ok: false as const,
      mensaje: "Tu sesión no permite consultar reportes financieros.",
    };
  const entrada = z
    .object({ filtros: filtrosBalance, pagina: z.number().int().positive() })
    .safeParse(datos);
  if (!entrada.success || entrada.data.filtros.hasta > fechaBogota(new Date()))
    return { ok: false as const, mensaje: "Revisa el período del balance." };
  try {
    const { recibos, egresos, operadores, aperturaCaja } = await leerCaja();
    if (!egresos.disponibles)
      return {
        ok: false as const,
        mensaje: "El historial de egresos no está disponible en este entorno.",
      };
    const produccion = config()?.project === proyectoProduccion;
    return {
      ok: true as const,
      reporte: paginaBalance(
        proyectarBalance(
          recibos,
          egresos.egresos,
          entrada.data.filtros,
          operadores,
          aperturaCaja.apertura,
        ),
        entrada.data.pagina,
      ),
      puedeAbrir:
        actor.rol === "admin" &&
        aperturaCaja.disponible &&
        !aperturaCaja.apertura &&
        (!produccion || cajaProduccionHabilitada()),
    };
  } catch {
    return {
      ok: false as const,
      mensaje: "No se pudo consultar el balance financiero. Reintenta.",
    };
  }
}

export async function registrarAperturaCaja(datos: unknown) {
  const actor = await identidad();
  if (!actor || actor === "denegado" || actor.rol !== "admin")
    return {
      ok: false as const,
      mensaje: "Solo el administrador puede registrar la apertura de caja.",
    };
  const entrada = solicitudAperturaCaja.safeParse(datos);
  if (!entrada.success)
    return {
      ok: false as const,
      mensaje: "Revisa el saldo, la fecha de corte y la referencia.",
    };
  const solicitud = entrada.data;
  try {
    await ejecutarCaja(
      solicitud,
      actor.id,
      tipoAperturaCaja,
      async ({ aperturaCaja, revision }) => {
        if (!aperturaCaja.disponible || aperturaCaja.apertura)
          throw new ConflictoCaja(
            "La apertura no está disponible o ya fue registrada.",
          );
        const ahora = new Date();
        if (solicitud.corte >= fechaBogota(ahora))
          throw new ConflictoCaja(
            "La fecha de corte debe corresponder a un día ya finalizado.",
          );
        const huella = createHash("sha256")
          .update(JSON.stringify({ tipo: tipoAperturaCaja, solicitud }))
          .digest("hex");
        return [
          {
            tableId: tablaAperturaCaja(
              config()?.project === proyectoProduccion,
            ),
            rowId: solicitud.intento,
            data: {
              revision: revision + 1,
              actor_id: actor.id,
              huella,
              corte: solicitud.corte,
              saldo: solicitud.saldo,
              referencia: solicitud.referencia,
              fecha: ahora.toISOString(),
            },
          },
        ];
      },
    );
    return { ok: true as const };
  } catch (e) {
    return {
      ok: false as const,
      mensaje:
        e instanceof ConflictoCaja
          ? e.message
          : "No se confirmó la apertura. Reintenta desde este mismo paso.",
    };
  }
}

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

export async function consultarReporteCartera(datos: unknown) {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !consultaRecaudos(actor.rol))
    return {
      ok: false as const,
      mensaje: "Tu sesión no permite consultar reportes financieros.",
    };
  const entrada = z
    .object({ filtros: filtrosCartera, pagina: z.number().int().positive() })
    .safeParse(datos);
  if (!entrada.success)
    return { ok: false as const, mensaje: "Revisa los filtros del reporte." };
  try {
    return {
      ok: true as const,
      reporte: paginaCartera(
        await leerReporteCartera(entrada.data.filtros),
        entrada.data.pagina,
      ),
    };
  } catch {
    return {
      ok: false as const,
      mensaje: "No se pudo consultar la cartera. Inténtalo de nuevo.",
    };
  }
}
