"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { identidad, config } from "@/features/acceso/sesion";
import { proyectoProduccion } from "@/features/acceso/entorno";
import {
  ejecutarCaja,
  cajaProduccionHabilitada,
  ConflictoCaja,
} from "@/infraestructura/appwrite/caja";
import { leerPadronActual } from "@/infraestructura/appwrite/padron-produccion";
import { solicitudPadron, proyectarPadron } from "./gestion";
import { matricula } from "@/features/pagos/cargos";
import { fechaBogota } from "@/features/pagos/tarifas";
import type { Asiento } from "@/features/pagos/libro";
import type { ResultadoCaja } from "@/features/pagos/movimiento";

export async function guardarTitular(datos: unknown): Promise<ResultadoCaja> {
  const actor = await identidad();
  if (
    !actor ||
    actor === "denegado" ||
    actor.rol !== "admin" ||
    config()?.project !== proyectoProduccion ||
    !cajaProduccionHabilitada()
  )
    return { ok: false, mensaje: "Tu sesión no permite modificar el padrón." };
  const entrada = solicitudPadron.safeParse(datos);
  if (!entrada.success)
    return { ok: false, mensaje: "Revisa los datos del titular." };
  const solicitud = entrada.data;
  try {
    await ejecutarCaja(
      solicitud,
      actor.id,
      "padron",
      async ({ revision, eventosPadron }) => {
        const actual = await leerPadronActual(eventosPadron);
        const evento = { solicitud, fecha: new Date().toISOString() };
        try {
          proyectarPadron(actual.titulares, actual.periodos, [evento]);
        } catch {
          throw new ConflictoCaja(
            "No se puede guardar el titular. Comprueba que existe y que su documento no está registrado en otro titular.",
          );
        }
        const asientos: Asiento[] = [
          {
            tableId: "eventos_padron",
            rowId: solicitud.intento,
            data: {
              revision: revision + 1,
              actor_id: actor.id,
              huella: createHash("sha256")
                .update(JSON.stringify({ tipo: "padron", solicitud }))
                .digest("hex"),
              evento: JSON.stringify(evento),
            },
          },
        ];
        if (solicitud.tipo === "agregar_punto")
          asientos.push({
            tableId: "cargos_adicionales",
            rowId: solicitud.intento,
            data: {
              titular_id: solicitud.titular,
              punto_id: solicitud.intento,
              tipo: "matricula",
              concepto: "Matrícula",
              anio: Number(fechaBogota(new Date(evento.fecha)).slice(0, 4)),
              valor: matricula,
              fecha: evento.fecha,
              actor_id: actor.id,
            },
          });
        return asientos;
      },
    );
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      mensaje:
        e instanceof ConflictoCaja
          ? e.message
          : "No se confirmó el cambio. Reintenta con los mismos datos.",
    };
  }
}
