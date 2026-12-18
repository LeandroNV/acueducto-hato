"use server";

import { revalidatePath } from "next/cache";
import { config, identidad } from "@/features/acceso/sesion";
import { proyectoProduccion } from "@/features/acceso/entorno";
import {
  cajaProduccionHabilitada,
  ConflictoCaja,
  ejecutarCaja,
  leerCaja,
} from "@/infraestructura/appwrite/caja";
import { leerPadronDev } from "@/infraestructura/appwrite/padron";
import {
  administraTarifas,
  solicitudTarifa,
  validarNuevaTarifa,
} from "./administracion-tarifas";
import { fechaBogota } from "./tarifas";
import type { ResultadoCaja } from "./movimiento";

export async function registrarTarifa(datos: unknown): Promise<ResultadoCaja> {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !administraTarifas(actor.rol))
    return {
      ok: false,
      mensaje: "Solo el administrador puede registrar tarifas.",
    };
  const entrada = solicitudTarifa.safeParse(datos);
  if (!entrada.success)
    return { ok: false, mensaje: "Revisa la fecha y el importe." };
  const solicitud = entrada.data;
  try {
    const produccion = config()?.project === proyectoProduccion;
    await ejecutarCaja(
      solicitud,
      actor.id,
      "registrar_tarifa",
      async (snapshot) => {
        const ahora = new Date();
        const tarifas = produccion
          ? snapshot.tarifas
          : (await leerPadronDev(ahora)).tarifas;
        const problema = validarNuevaTarifa(
          tarifas,
          solicitud,
          fechaBogota(ahora),
        );
        if (problema) throw new ConflictoCaja(problema);
        return [
          {
            tableId: "tarifas",
            rowId: solicitud.intento,
            data: { desde: solicitud.desde, valor: solicitud.valor },
          },
        ];
      },
    );
    if (!produccion) revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      mensaje:
        e instanceof ConflictoCaja
          ? e.message
          : "No se confirmó la tarifa. Reintenta desde este paso.",
    };
  }
}

export async function consultarTarifasProduccion() {
  const actor = await identidad();
  if (
    !actor ||
    actor === "denegado" ||
    config()?.project !== proyectoProduccion ||
    !administraTarifas(actor.rol)
  )
    return {
      ok: false as const,
      mensaje: "Tu sesión no permite consultar el historial de tarifas.",
    };
  try {
    const { tarifas } = await leerCaja();
    return {
      ok: true as const,
      historial: tarifas,
      hoy: fechaBogota(new Date()),
      editable: cajaProduccionHabilitada(),
    };
  } catch {
    return {
      ok: false as const,
      mensaje: "No se pudo consultar el historial de tarifas. Reintenta.",
    };
  }
}
