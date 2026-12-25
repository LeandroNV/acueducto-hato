"use server";

import { revalidatePath } from "next/cache";
import { config, identidad } from "@/features/acceso/sesion";
import {
  ConflictoCaja,
  guardarMovimiento,
} from "@/infraestructura/appwrite/caja";
import { leerPadronDev } from "@/infraestructura/appwrite/padron";
import { leerBaseTitularProduccion } from "@/infraestructura/appwrite/padron-produccion";
import { proyectoProduccion } from "@/features/acceso/entorno";
import { aplicarProduccion } from "@/features/titulares/proyeccion-puntos";
import { adjuntarCargos } from "./cargos";
import {
  anula,
  anular,
  bloqueoSaldo,
  aplicar,
  cobra,
  registrar,
} from "./dominio";
import {
  solicitudAnulacion,
  solicitudCobro,
  type ResultadoCaja,
} from "./movimiento";

const sinPermiso: ResultadoCaja = {
  ok: false,
  mensaje: "Tu sesión o tu rol no permite esta operación.",
};
function errorCaja(error: unknown): ResultadoCaja {
  return {
    ok: false,
    mensaje:
      error instanceof ConflictoCaja
        ? error.message
        : "No se pudo confirmar la operación. Reintenta desde este paso o comprueba el historial antes de iniciar otro cobro.",
  };
}

export async function confirmarCobro(datos: unknown): Promise<ResultadoCaja> {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !cobra(actor.rol)) return sinPermiso;
  const entrada = solicitudCobro.safeParse(datos);
  if (!entrada.success)
    return { ok: false, mensaje: "Revisa los datos del cobro." };
  const solicitud = entrada.data;

  try {
    await guardarMovimiento(
      solicitud,
      actor.id,
      "cobro",
      async (recibos, cargos, puntosAplicados, eventosPadron, tarifas) => {
        const ahora = new Date();
        const base =
          config()?.project === proyectoProduccion
            ? await leerBaseTitularProduccion(solicitud.titular, {
                eventosPadron,
                tarifas,
              })
            : (await leerPadronDev(ahora)).titulares.find(
                (t) => t.id === solicitud.titular,
              );
        if (!base) throw new ConflictoCaja("El titular ya no está disponible.");
        try {
          return {
            puntos: base.idsPuntos,
            recibo: registrar(
              recibos,
              actor.rol,
              config()?.project === proyectoProduccion
                ? aplicarProduccion(base, recibos, cargos, puntosAplicados)
                : aplicar(adjuntarCargos(base, cargos), recibos),
              solicitud.lineas,
              solicitud.metodo,
              solicitud.recibido,
              solicitud.objetivo,
              solicitud.destino,
              ahora,
              solicitud.usado,
            ),
          };
        } catch (error) {
          if (error instanceof Error && error.message === "El saldo cambió") {
            throw new ConflictoCaja(
              "El saldo cambió. Cierra el asistente y vuelve a seleccionar las cuotas.",
            );
          }
          throw new ConflictoCaja(
            "Revisa los importes y la distribución del abono.",
          );
        }
      },
    );
    if (config()?.project !== proyectoProduccion) revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return errorCaja(error);
  }
}

export async function confirmarAnulacion(
  datos: unknown,
): Promise<ResultadoCaja> {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !anula(actor.rol)) return sinPermiso;
  const entrada = solicitudAnulacion.safeParse(datos);
  if (!entrada.success)
    return { ok: false, mensaje: "Escribe un motivo válido." };
  const solicitud = entrada.data;
  try {
    await guardarMovimiento(
      solicitud,
      actor.id,
      "anulacion",
      async (recibos) => {
        const recibo = recibos.find((r) => r.numero === solicitud.numero);
        if (!recibo || recibo.reverso)
          throw new ConflictoCaja(
            "El recibo ya está anulado o no está disponible.",
          );
        const bloqueo = bloqueoSaldo(recibo, recibos);
        if (bloqueo) throw new ConflictoCaja(bloqueo);
        return {
          recibo: anular(
            recibo,
            actor.rol,
            solicitud.motivo,
            new Date(),
            recibos,
          ),
          puntos: [],
        };
      },
    );
    if (config()?.project !== proyectoProduccion) revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return errorCaja(error);
  }
}
