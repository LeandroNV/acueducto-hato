"use server";

import { createHash } from "node:crypto";
import { config, identidad } from "@/features/acceso/sesion";
import { proyectoProduccion } from "@/features/acceso/entorno";
import {
  cajaProduccionHabilitada,
  ConflictoCaja,
  ejecutarCaja,
  leerCaja,
} from "@/infraestructura/appwrite/caja";
import { tablaCierres } from "@/infraestructura/appwrite/cierres";
import { proyectarBalance } from "./balance-financiero";
import {
  eventoCierre,
  mismoPeriodo,
  periodoCierre,
  puedeCerrar,
  puedeReabrir,
  rangoCierre,
  resumirCierre,
  solicitudCierre,
  solicitudReapertura,
  tipoCierre,
  tipoReapertura,
  validarCierre,
  validarReapertura,
} from "./cierres";
import { consultaRecaudos } from "./reporte-recaudos";
import { fechaBogota } from "./tarifas";

export async function consultarCierres(datos: unknown) {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !consultaRecaudos(actor.rol))
    return {
      ok: false as const,
      mensaje: "Tu sesión no permite consultar los cierres financieros.",
    };
  const entrada = periodoCierre.safeParse(datos);
  if (!entrada.success)
    return { ok: false as const, mensaje: "Selecciona un ejercicio válido." };
  try {
    const { recibos, egresos, operadores, aperturaCaja, cierres, revision } =
      await leerCaja();
    if (!egresos.disponibles || !cierres.disponible)
      return {
        ok: false as const,
        mensaje: "El historial de cierres aún no está habilitado.",
      };
    const apertura = aperturaCaja.apertura;
    const periodo = entrada.data;
    const cerrado = cierres.registros.find(
      (c) => !c.reapertura && mismoPeriodo(c.solicitud.periodo, periodo),
    );
    const problema = cerrado
      ? null
      : validarCierre(
          periodo,
          apertura,
          cierres.registros,
          fechaBogota(new Date()),
        );
    const rango = rangoCierre(periodo, apertura);
    const resumen =
      cerrado?.resumen ??
      (!problema
        ? resumirCierre(
            proyectarBalance(
              recibos,
              egresos.egresos,
              rango,
              operadores,
              apertura,
            ),
            rango,
          )
        : undefined);
    const habilitado =
      config()?.project !== proyectoProduccion || cajaProduccionHabilitada();
    const problemaReapertura = cerrado
      ? validarReapertura(cierres.registros, cerrado.solicitud.intento)
      : null;
    return {
      ok: true as const,
      revision,
      registros: cierres.registros
        .filter((c) => mismoPeriodo(c.solicitud.periodo, periodo))
        .reverse(),
      resumen,
      cerrado,
      problema,
      problemaReapertura,
      puedeCerrar:
        habilitado && puedeCerrar(actor.rol) && !cerrado && !problema,
      puedeReabrir:
        habilitado &&
        puedeReabrir(actor.rol) &&
        !!cerrado &&
        !problemaReapertura,
    };
  } catch {
    return {
      ok: false as const,
      mensaje: "No se pudo consultar el cierre. Reintenta.",
    };
  }
}

export async function registrarCierre(datos: unknown) {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !puedeCerrar(actor.rol))
    return {
      ok: false as const,
      mensaje: "Tu rol no permite cerrar ejercicios.",
    };
  const entrada = solicitudCierre.safeParse(datos);
  if (!entrada.success)
    return {
      ok: false as const,
      mensaje: "Revisa el ejercicio y la referencia de conciliación.",
    };
  const solicitud = entrada.data;
  try {
    await ejecutarCaja(
      solicitud,
      actor.id,
      tipoCierre,
      async ({ recibos, egresos, aperturaCaja, cierres, revision }) => {
        if (!cierres.disponible || !egresos.disponibles)
          throw new ConflictoCaja("El registro de cierres no está habilitado.");
        if (revision !== solicitud.revision)
          throw new ConflictoCaja(
            "El libro cambió desde la revisión. Cierra el asistente y vuelve a consultar el ejercicio.",
          );
        const ahora = new Date();
        const problema = validarCierre(
          solicitud.periodo,
          aperturaCaja.apertura,
          cierres.registros,
          fechaBogota(ahora),
        );
        if (problema) throw new ConflictoCaja(problema);
        const rango = rangoCierre(solicitud.periodo, aperturaCaja.apertura);
        const resumen = resumirCierre(
          proyectarBalance(
            recibos,
            egresos.egresos,
            rango,
            {},
            aperturaCaja.apertura,
          ),
          rango,
        );
        if (JSON.stringify(resumen) !== JSON.stringify(solicitud.resumen))
          throw new ConflictoCaja(
            "El saldo del ejercicio cambió. Vuelve a consultar.",
          );
        const evento = eventoCierre.parse({
          tipo: tipoCierre,
          solicitud,
          fecha: ahora.toISOString(),
          rol: actor.rol,
          resumen,
        });
        const huella = createHash("sha256")
          .update(JSON.stringify({ tipo: tipoCierre, solicitud }))
          .digest("hex");
        return [
          {
            tableId: tablaCierres(config()?.project === proyectoProduccion),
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
    return { ok: true as const };
  } catch (e) {
    return {
      ok: false as const,
      mensaje:
        e instanceof ConflictoCaja
          ? e.message
          : "No se confirmó el cierre. Reintenta desde este mismo paso.",
    };
  }
}

export async function reabrirCierre(datos: unknown) {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !puedeReabrir(actor.rol))
    return {
      ok: false as const,
      mensaje: "Solo el administrador puede reabrir ejercicios.",
    };
  const entrada = solicitudReapertura.safeParse(datos);
  if (!entrada.success)
    return {
      ok: false as const,
      mensaje: "Revisa el motivo de la reapertura.",
    };
  const solicitud = entrada.data;
  try {
    await ejecutarCaja(
      solicitud,
      actor.id,
      tipoReapertura,
      async ({ cierres, revision }) => {
        if (!cierres.disponible || revision !== solicitud.revision)
          throw new ConflictoCaja(
            "El libro cambió. Vuelve a consultar el ejercicio.",
          );
        const problema = validarReapertura(cierres.registros, solicitud.cierre);
        if (problema) throw new ConflictoCaja(problema);
        const evento = eventoCierre.parse({
          tipo: tipoReapertura,
          solicitud,
          fecha: new Date().toISOString(),
          rol: actor.rol,
        });
        const huella = createHash("sha256")
          .update(JSON.stringify({ tipo: tipoReapertura, solicitud }))
          .digest("hex");
        return [
          {
            tableId: tablaCierres(config()?.project === proyectoProduccion),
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
    return { ok: true as const };
  } catch (e) {
    return {
      ok: false as const,
      mensaje:
        e instanceof ConflictoCaja
          ? e.message
          : "No se confirmó la reapertura. Reintenta desde este mismo paso.",
    };
  }
}
