import "server-only";
import { AppwriteException, Client, Query, TablesDB } from "node-appwrite";
import { createHash } from "node:crypto";
import { z } from "zod";
import { config } from "@/features/acceso/sesion";
import type { Recibo } from "@/features/pagos/dominio";
import {
  proyectarRecibos,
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
  const conexion = almacen();
  const movimientos: z.infer<typeof fila>[] = [];
  let cursor: string | undefined;
  for (;;) {
    const { rows } = await conexion.db.listRows({
      databaseId: conexion.databaseId,
      tableId: tabla,
      total: false,
      ttl: 0,
      queries: [
        Query.orderAsc("revision"),
        Query.limit(100),
        ...(cursor ? [Query.cursorAfter(cursor)] : []),
      ],
    });
    for (const row of rows) {
      const m = fila.parse(row);
      if (m.revision !== movimientos.length + 1)
        throw Error("Secuencia de caja inconsistente");
      movimientos.push(m);
    }
    if (rows.length < 100) return movimientos;
    cursor = rows.at(-1)?.$id;
    if (!cursor) throw new Error("Cursor de caja inválido");
  }
}

export async function leerRecibosDev() {
  return proyectarRecibos(await historial()).reverse();
}

export class ConflictoCaja extends Error {}

export async function guardarMovimiento(
  solicitud: { intento: string },
  actor: string,
  tipo: TipoMovimiento,
  calcular: (recibos: Recibo[]) => Promise<Recibo>,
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
    const recibo = await calcular(proyectarRecibos(movimientos));
    try {
      // Un único insert confirma todo el abono o reverso. La revisión única rechaza escrituras sobre un historial desactualizado.
      await conexion.db.createRow({
        databaseId: conexion.databaseId,
        tableId: tabla,
        rowId: solicitud.intento,
        data: {
          revision: movimientos.length + 1,
          actor_id: actor,
          huella,
          tipo,
          recibo: JSON.stringify(recibo),
        },
        permissions: [],
      });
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
