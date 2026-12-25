import {
  AppwriteException,
  Query,
  type TablesDB,
  type Models,
} from "node-appwrite";
import type { Asiento } from "@/features/pagos/libro";

export class ConflictoCaja extends Error {}

type Auditoria = {
  $id: string;
  actor_id: string;
  huella: string;
  tipo: string;
};
type Estado = { operaciones: Auditoria[]; movimientos: Auditoria[] };

export async function confirmarOperacion<T extends Estado>(
  operacion: {
    tableId: string;
    intento: string;
    actor: string;
    huella: string;
    tipo: string;
  },
  leer: () => Promise<T>,
  preparar: (estado: T) => Promise<Asiento[]>,
  guardar: (asientos: Asiento[]) => Promise<void>,
) {
  const { tableId, intento, actor, huella, tipo } = operacion;
  function registrada(estado: T) {
    const anterior =
      estado.operaciones.find((o) => o.$id === intento) ??
      estado.movimientos.find((o) => o.$id === intento);
    if (!anterior) return false;
    if (
      anterior.actor_id !== actor ||
      anterior.huella !== huella ||
      anterior.tipo !== tipo
    )
      throw new ConflictoCaja(
        "Este intento ya se registró con otros datos. Revisa el historial.",
      );
    return true;
  }
  for (let n = 0; n < 4; n++) {
    const estado = await leer();
    if (registrada(estado)) return;
    // Cada conflicto exige recalcular saldos, permisos del período y consecutivos.
    const asientos = await preparar(estado);
    try {
      await guardar([
        {
          tableId,
          rowId: intento,
          data: {
            revision: estado.operaciones.length + 1,
            actor_id: actor,
            huella,
            tipo,
          },
        },
        ...asientos,
      ]);
      return;
    } catch (error) {
      const conflicto =
        error instanceof AppwriteException && error.code === 409;
      if (conflicto && n < 3) continue;
      // Una confirmación puede haberse aplicado aunque su respuesta se pierda.
      // Solo una lectura conciliada del mismo intento permite comunicar éxito.
      if (registrada(await leer())) return;
      if (!conflicto) throw error;
      throw new ConflictoCaja(
        "Hay otra operación en curso. Reintenta desde este mismo paso.",
      );
    }
  }
}

export async function guardarAsientos(
  db: TablesDB,
  databaseId: string,
  asientos: Asiento[],
) {
  const tx = await db.createTransaction({ ttl: 60 });
  try {
    await db.createOperations({
      transactionId: tx.$id,
      operations: asientos.map(({ tableId, rowId, data }) => ({
        action: "create",
        databaseId,
        tableId,
        rowId,
        data,
      })),
    });
    await db.updateTransaction({ transactionId: tx.$id, commit: true });
  } catch (error) {
    await db
      .updateTransaction({ transactionId: tx.$id, rollback: true })
      .catch(() => undefined);
    throw error;
  }
}

export async function listarFilas(
  db: TablesDB,
  databaseId: string,
  tableId: string,
  orden = "$id",
) {
  const todas: Models.DefaultRow[] = [];
  let cursor: string | undefined;
  for (;;) {
    const { rows }: Models.RowList<Models.DefaultRow> = await db.listRows({
      databaseId,
      tableId,
      total: false,
      ttl: 0,
      queries: [
        Query.orderAsc(orden),
        Query.limit(100),
        ...(cursor ? [Query.cursorAfter(cursor)] : []),
      ],
    });
    todas.push(...rows);
    if (rows.length < 100) return todas;
    const siguiente = rows.at(-1)?.$id;
    if (!siguiente || siguiente === cursor)
      throw new Error("Cursor de libro inválido");
    cursor = siguiente;
  }
}

export function mismoAsiento(fila: Models.DefaultRow, asiento: Asiento) {
  return Object.entries(asiento.data).every(([k, v]) => {
    const guardado = fila[k];
    return k === "fecha" &&
      typeof guardado === "string" &&
      typeof v === "string"
      ? Date.parse(guardado) === Date.parse(v)
      : guardado === v;
  });
}

export const noExiste = (error: unknown) =>
  error instanceof AppwriteException && error.code === 404;
