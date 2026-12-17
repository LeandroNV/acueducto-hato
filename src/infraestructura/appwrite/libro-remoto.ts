import {
  AppwriteException,
  Query,
  type TablesDB,
  type Models,
} from "node-appwrite";
import type { Asiento } from "@/features/pagos/libro";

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
