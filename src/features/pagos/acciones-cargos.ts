"use server";

import { revalidatePath } from "next/cache";
import { identidad } from "@/features/acceso/sesion";
import { ConflictoCaja, ejecutarCaja } from "@/infraestructura/appwrite/caja";
import { leerPadronDev } from "@/infraestructura/appwrite/padron";
import { anula, cobra } from "./dominio";
import { cancelarCargo, matricula, nuevoCargo, tieneAbonos } from "./cargos";
import { fechaBogota } from "./tarifas";
import type { ResultadoCaja } from "./movimiento";

function fallo(error: unknown): ResultadoCaja {
  return {
    ok: false,
    mensaje:
      error instanceof ConflictoCaja
        ? error.message
        : "No se confirmó la operación. Reintenta con los mismos datos.",
  };
}

export async function crearCargo(datos: unknown): Promise<ResultadoCaja> {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !cobra(actor.rol))
    return { ok: false, mensaje: "Tu rol no permite crear cargos." };
  const entrada = nuevoCargo.safeParse(datos);
  if (!entrada.success)
    return { ok: false, mensaje: "Revisa el concepto, el punto y el importe." };
  const solicitud = entrada.data;
  try {
    await ejecutarCaja(
      solicitud,
      actor.id,
      "crear_cargo",
      async ({ cargos }) => {
        const ahora = new Date();
        const t = (await leerPadronDev(ahora)).titulares.find(
          (t) => t.id === solicitud.titular,
        );
        if (!t) throw new ConflictoCaja("El titular ya no está disponible.");
        const punto_id = t.idsPuntos[solicitud.punto - 1];
        if (solicitud.punto > 0 && !punto_id)
          throw new ConflictoCaja("El punto ya no está disponible.");
        if (
          solicitud.tipo === "matricula" &&
          cargos.cargos.some(
            (c) =>
              c.tipo === "matricula" &&
              c.punto_id === punto_id &&
              !cargos.anulados.some((a) => a.$id === c.$id),
          )
        )
          throw new ConflictoCaja(
            "Este punto ya tiene una matrícula registrada.",
          );
        return [
          {
            tableId: "cargos_adicionales_dev",
            rowId: solicitud.intento,
            data: {
              titular_id: t.id,
              ...(punto_id ? { punto_id } : {}),
              tipo: solicitud.tipo,
              concepto:
                solicitud.tipo === "matricula"
                  ? "Matrícula"
                  : solicitud.concepto,
              valor:
                solicitud.tipo === "matricula" ? matricula : solicitud.valor,
              anio: Number(fechaBogota(ahora).slice(0, 4)),
              fecha: ahora.toISOString(),
              actor_id: actor.id,
            },
          },
        ];
      },
    );
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return fallo(error);
  }
}

export async function anularCargo(datos: unknown): Promise<ResultadoCaja> {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !anula(actor.rol))
    return { ok: false, mensaje: "Tu rol no permite anular cargos." };
  const entrada = cancelarCargo.safeParse(datos);
  if (!entrada.success)
    return { ok: false, mensaje: "Escribe un motivo válido." };
  const solicitud = entrada.data;
  try {
    await ejecutarCaja(
      solicitud,
      actor.id,
      "anular_cargo",
      async ({ cargos, recibos }) => {
        if (
          !cargos.cargos.some((c) => c.$id === solicitud.cargo) ||
          cargos.anulados.some((c) => c.$id === solicitud.cargo)
        )
          throw new ConflictoCaja(
            "El cargo no está disponible o ya está anulado.",
          );
        if (tieneAbonos(solicitud.cargo, recibos))
          throw new ConflictoCaja(
            "El cargo tiene abonos activos. Corrige primero los recibos correspondientes.",
          );
        return [
          {
            tableId: "cargos_anulados_dev",
            rowId: solicitud.cargo,
            data: {
              intento_id: solicitud.intento,
              motivo: solicitud.motivo,
              fecha: new Date().toISOString(),
              actor_id: actor.id,
            },
          },
        ];
      },
    );
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return fallo(error);
  }
}
