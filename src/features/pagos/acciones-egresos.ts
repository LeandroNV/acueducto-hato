"use server";

import { createHash } from "node:crypto";
import { z } from "zod";
import { config, identidad } from "@/features/acceso/sesion";
import { proyectoProduccion } from "@/features/acceso/entorno";
import {
  cajaProduccionHabilitada,
  ConflictoCaja,
  ejecutarCaja,
  leerCaja,
} from "@/infraestructura/appwrite/caja";
import { tablaEgresos } from "@/infraestructura/appwrite/egresos";
import {
  autorizaEgreso,
  consultaEgresos,
  eventoEgreso,
  filtrosEgresos,
  filtrarEgresos,
  solicitudEgreso,
  validarEgreso,
} from "./egresos";
import { fechaBogota } from "./tarifas";
import type { ResultadoCaja } from "./movimiento";
import { periodoCerrado } from "./cierres";

export async function consultarEgresos(datos: unknown) {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !consultaEgresos(actor.rol))
    return {
      ok: false as const,
      mensaje: "Tu sesión no permite consultar egresos.",
    };
  const entrada = z
    .object({ filtros: filtrosEgresos, pagina: z.number().int().positive() })
    .safeParse(datos);
  if (!entrada.success)
    return { ok: false as const, mensaje: "Revisa el período y los filtros." };
  try {
    const { egresos } = await leerCaja();
    const produccion = config()?.project === proyectoProduccion;
    return {
      ok: true as const,
      disponibles: egresos.disponibles,
      editable:
        egresos.disponibles && (!produccion || cajaProduccionHabilitada()),
      informe: filtrarEgresos(
        egresos.egresos,
        entrada.data.filtros,
        entrada.data.pagina,
      ),
    };
  } catch {
    return {
      ok: false as const,
      mensaje: "No se pudo consultar el historial de egresos.",
    };
  }
}

export async function registrarOperacionEgreso(
  datos: unknown,
): Promise<ResultadoCaja> {
  const actor = await identidad();
  const entrada = solicitudEgreso.safeParse(datos);
  if (!entrada.success)
    return { ok: false, mensaje: "Revisa los datos del egreso." };
  const solicitud = entrada.data;
  if (!actor || actor === "denegado" || !autorizaEgreso(actor.rol, solicitud))
    return { ok: false, mensaje: "Tu rol no permite esta operación." };
  try {
    await ejecutarCaja(
      solicitud,
      actor.id,
      solicitud.tipo,
      async ({ egresos, revision, cierres }) => {
        if (!egresos.disponibles)
          throw new ConflictoCaja(
            "El registro de egresos todavía no está habilitado.",
          );
        const ahora = new Date();
        if (
          periodoCerrado(
            cierres.registros,
            solicitud.tipo === "registrar_egreso"
              ? solicitud.fechaPago
              : fechaBogota(ahora),
          )
        )
          throw new ConflictoCaja(
            "El ejercicio está cerrado. El administrador debe reabrirlo para registrar una corrección.",
          );
        const problema = validarEgreso(
          egresos.egresos,
          solicitud,
          fechaBogota(ahora),
        );
        if (problema) throw new ConflictoCaja(problema);
        const evento = eventoEgreso.parse({
          solicitud,
          fecha: ahora.toISOString(),
          rol: actor.rol,
        });
        const huella = createHash("sha256")
          .update(JSON.stringify({ tipo: solicitud.tipo, solicitud }))
          .digest("hex");
        return [
          {
            tableId: tablaEgresos(config()?.project === proyectoProduccion),
            rowId: solicitud.intento,
            data: {
              revision: revision + 1,
              actor_id: actor.id,
              huella,
              evento: JSON.stringify(evento),
            },
          },
        ];
      },
    );
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      mensaje:
        e instanceof ConflictoCaja
          ? e.message
          : "No se confirmó el egreso. Reintenta desde este mismo paso.",
    };
  }
}
