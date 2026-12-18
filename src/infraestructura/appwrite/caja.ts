import "server-only";
import { AppwriteException, Client, TablesDB } from "node-appwrite";
import { asientosDe, type Asiento } from "@/features/pagos/libro";
import { leerCargos, leerOperaciones } from "./cargos";
import type { OtrosCargos } from "@/features/pagos/cargos";
import { guardarAsientos, listarFilas } from "./libro-remoto";
import { proyectarLibro } from "./proyeccion-libro";
import { createHash } from "node:crypto";
import { z } from "zod";
import { config } from "@/features/acceso/sesion";
import { proyectoDev } from "@/features/acceso/entorno";
import type { Recibo } from "@/features/pagos/dominio";
import {
  reciboGuardado,
  tipoMovimiento,
  type TipoMovimiento,
} from "@/features/pagos/movimiento";

const tabla = "movimientos_caja_dev";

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
  if (cfg?.project !== proyectoDev || !databaseId || !key)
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
    [
      "recibos",
      "aplicaciones_pago",
      "aplicaciones_cargo",
      "anulaciones",
      "movimientos_saldo",
    ].map(
      async (tableId) =>
        [tableId, await listarFilas(db, databaseId, tableId)] as const,
    ),
  );
  return proyectarLibro(eventos, Object.fromEntries(tablas));
}

export async function leerCajaDev() {
  const { db, databaseId } = almacen();
  const [recibos, cargos] = await Promise.all([
    leerLibro(await historial()),
    leerCargos(db, databaseId),
  ]);
  return { recibos: recibos.reverse(), cargos };
}
export class ConflictoCaja extends Error {}

export type SnapshotCaja = {
  recibos: Recibo[];
  cargos: OtrosCargos;
  revisionRecibos: number;
};

export async function ejecutarCaja(
  solicitud: { intento: string },
  actor: string,
  tipo: string,
  preparar: (snapshot: SnapshotCaja) => Promise<Asiento[]>,
) {
  const huella = createHash("sha256")
    .update(JSON.stringify({ tipo, solicitud }))
    .digest("hex");
  const escritura = almacen(true);
  const lectura = almacen();
  for (let intento = 0; intento < 4; intento++) {
    // Leer la revisión antes de los saldos. Cualquier operación concurrente compite por esta revisión.
    const operaciones = await leerOperaciones(lectura.db, lectura.databaseId);
    const movimientos = await historial();
    const anterior =
      operaciones.find((o) => o.$id === solicitud.intento) ??
      movimientos.find((o) => o.$id === solicitud.intento);
    if (anterior) {
      if (anterior.actor_id !== actor || anterior.huella !== huella)
        throw new ConflictoCaja(
          "Este intento ya se registró con otros datos. Revisa el historial.",
        );
      return;
    }
    const [recibos, cargos] = await Promise.all([
      leerLibro(movimientos),
      leerCargos(lectura.db, lectura.databaseId),
    ]);
    const asientos = await preparar({
      recibos,
      cargos,
      revisionRecibos: movimientos.length,
    });
    try {
      await guardarAsientos(escritura.db, escritura.databaseId, [
        {
          tableId: "operaciones_dev",
          rowId: solicitud.intento,
          data: {
            revision: operaciones.length + 1,
            actor_id: actor,
            huella,
            tipo,
          },
        },
        ...asientos,
      ]);
      return;
    } catch (e) {
      if (!(e instanceof AppwriteException) || e.code !== 409) throw e;
    }
  }
  throw new ConflictoCaja(
    "Hay otra operación en curso. Reintenta desde este mismo paso.",
  );
}

export async function guardarMovimiento(
  solicitud: { intento: string },
  actor: string,
  tipo: TipoMovimiento,
  calcular: (
    recibos: Recibo[],
    cargos: OtrosCargos,
  ) => Promise<{ recibo: Recibo; puntos: string[] }>,
) {
  return ejecutarCaja(
    solicitud,
    actor,
    tipo,
    async ({ recibos, cargos, revisionRecibos }) => {
      const { recibo, puntos } = await calcular(recibos, cargos);
      return [
        {
          tableId: tabla,
          rowId: solicitud.intento,
          data: {
            revision: revisionRecibos + 1,
            actor_id: actor,
            huella: createHash("sha256")
              .update(JSON.stringify({ tipo, solicitud }))
              .digest("hex"),
            tipo,
            recibo: JSON.stringify(recibo),
          },
        },
        ...asientosDe(tipo, solicitud.intento, actor, recibo, puntos),
      ];
    },
  );
}
