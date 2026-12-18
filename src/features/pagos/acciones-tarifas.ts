"use server";

import { revalidatePath } from "next/cache";
import { identidad } from "@/features/acceso/sesion";
import { ConflictoCaja, ejecutarCaja } from "@/infraestructura/appwrite/caja";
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
    await ejecutarCaja(solicitud, actor.id, "registrar_tarifa", async () => {
      const ahora = new Date();
      const { tarifas } = await leerPadronDev(ahora);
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
    });
    revalidatePath("/");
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
