import "server-only";
import { AppwriteException, Client, TablesDB } from "node-appwrite";
import { asientosDe } from "@/features/pagos/libro";
import { guardarAsientos, listarFilas } from "./libro-remoto";
import { proyectarLibro } from "./proyeccion-libro";
import { createHash } from "node:crypto";
import { z } from "zod";
import { config } from "@/features/acceso/sesion";
import type { Recibo } from "@/features/pagos/dominio";
import {
  reciboGuardado,
  tipoMovimiento,
  type TipoMovimiento,
} from "@/features/pagos/movimiento";

const tabla = "movimientos_caja_dev";
const dev = "6b243d14000182a6e3a0";
const fila = z.object({
  $id: z.string(),
  revision: z.number().int().positive(),
  tipo: tipoMovimiento,
  recibo: z
    .string()
    .transform((json): Recibo => reciboGuardado.parse(JSON.parse(json))),
  actor_id: z.string().min(1),
  huella: z.string().length(64),
});

function almacen(escritura = false) {
  const cfg = config();
  const databaseId = process.env.APPWRITE_DATABASE_ID;
  const key = escritura
    ? process.env.APPWRITE_ROWS_WRITE_KEY
    : process.env.APPWRITE_ROWS_READ_KEY;
  if (cfg?.project !== dev || !databaseId || !key)
    throw Error("Caja Dev sin configurar");
  return {
    db: new TablesDB(
      new Client()
        .setEndpoint(cfg.endpoint)
        .setProject(cfg.project)
        .setKey(key),
    ),
    databaseId,
    tableId: tabla,
  };
}

async function historial() {
  const { db, databaseId } = almacen();
  const eventos = (await listarFilas(db, databaseId, tabla, "revision")).map(
    (x) => fila.parse(x),
  );
  if (eventos.some((m, i) => m.revision !== i + 1))
    throw new Error("Secuencia de caja inconsistente");
  return eventos;
}

async function leerLibro(eventos: Awaited<ReturnType<typeof historial>>) {
  const { db, databaseId } = almacen();
  const tablas = await Promise.all(
    ["recibos", "aplicaciones_pago", "anulaciones", "movimientos_saldo"].map(
      async (tableId) =>
        [tableId, await listarFilas(db, databaseId, tableId)] as const,
    ),
  );
  return proyectarLibro(eventos, Object.fromEntries(tablas));
}

export async function leerRecibosDev() {
  return (await leerLibro(await historial())).reverse();
}

export class ConflictoCaja extends Error {}

export async function guardarMovimiento(
  solicitud: { intento: string },
  actor: string,
  tipo: TipoMovimiento,
  calcular: (
    recibos: Recibo[],
  ) => Promise<{ recibo: Recibo; puntos: string[] }>,
) {
  const huella = createHash("sha256")
    .update(JSON.stringify({ tipo, solicitud }))
    .digest("hex");
  const conexion = almacen(true);
  for (let intento = 0; intento < 4; intento++) {
    const movimientos = await historial();
    const anterior = movimientos.find((x) => x.$id === solicitud.intento);
    if (anterior) {
      if (anterior.actor_id !== actor || anterior.huella !== huella) {
        throw new ConflictoCaja(
          "Este intento ya se registró con otros datos. Revisa los recibos antes de continuar.",
        );
      }
      return;
    }
    const { recibo, puntos } = await calcular(await leerLibro(movimientos));
    const asientos = asientosDe(tipo, solicitud.intento, actor, recibo, puntos);
    try {
      // La revisión única sigue serializando operaciones. El recibo y sus asientos se confirman en la misma transacción.
      await guardarAsientos(conexion.db, conexion.databaseId, [
        {
          tableId: tabla,
          rowId: solicitud.intento,
          data: {
            revision: movimientos.length + 1,
            actor_id: actor,
            huella,
            tipo,
            recibo: JSON.stringify(recibo),
          },
        },
        ...asientos,
      ]);
      return;
    } catch (error) {
      if (!(error instanceof AppwriteException) || error.code !== 409)
        throw error;
    }
  }
  throw new ConflictoCaja(
    "Hay otra operación en curso. Reintenta desde este mismo paso.",
  );
}
