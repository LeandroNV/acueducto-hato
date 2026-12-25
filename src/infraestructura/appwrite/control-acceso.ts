import { randomUUID } from "node:crypto";
import { AppwriteException, Query, type TablesDB } from "node-appwrite";

export type RegistroAcceso = "sesiones" | "intentos";
type Version = { version: string; estado: string };
export interface AlmacenAcceso {
  leer(id: RegistroAcceso): Promise<Version | null>;
  guardar(
    id: RegistroAcceso,
    previa: string | undefined,
    estado: string,
  ): Promise<boolean>;
}

export function almacenAcceso(
  lectura: TablesDB,
  escritura: TablesDB,
  tableId: string,
): AlmacenAcceso {
  const tabla = { databaseId: "acueducto", tableId };
  return {
    async leer(rowId) {
      try {
        const fila = await lectura.getRow({ ...tabla, rowId });
        if (!fila.version || typeof fila.estado !== "string")
          throw Error("Control de acceso inválido");
        return { version: fila.version, estado: fila.estado };
      } catch (e) {
        if (e instanceof AppwriteException && e.type === "row_not_found")
          return null;
        throw e;
      }
    },
    async guardar(rowId, previa, estado) {
      const data = { version: randomUUID(), estado };
      try {
        if (!previa) {
          await escritura.createRow({ ...tabla, rowId, data, permissions: [] });
          return true;
        }
        const { total } = await escritura.updateRows({
          ...tabla,
          data,
          queries: [Query.equal("$id", rowId), Query.equal("version", previa)],
        });
        return total === 1;
      } catch (e) {
        if (e instanceof AppwriteException && e.code === 409) return false;
        throw e;
      }
    },
  };
}

// Recalcular contra la versión ganadora evita recuperar sesiones cerradas
// o perder reservas simultáneas de intentos.
export async function modificar<T>(
  db: AlmacenAcceso,
  id: RegistroAcceso,
  cambio: (previo: string | undefined) => { resultado: T; estado?: string },
): Promise<T> {
  for (let n = 0; n < 6; n++) {
    const previo = await db.leer(id);
    const { resultado, estado } = cambio(previo?.estado);
    if (estado === undefined || (await db.guardar(id, previo?.version, estado)))
      return resultado;
  }
  throw Error("Control de acceso ocupado");
}
