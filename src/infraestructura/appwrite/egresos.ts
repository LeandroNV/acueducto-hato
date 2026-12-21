import { createHash } from "node:crypto";
import { z } from "zod";
import type { TablesDB } from "node-appwrite";
import {
  aplicarEgreso,
  eventoEgreso,
  type Egreso,
} from "@/features/pagos/egresos";
import { listarFilas, noExiste } from "./libro-remoto";

const filaEgreso = z.object({
  $id: z.uuid(),
  revision: z.number().int().positive(),
  actor_id: z.string().min(1),
  huella: z.string().length(64),
  evento: z.string().transform((json) => eventoEgreso.parse(JSON.parse(json))),
});
type Operacion = {
  $id: string;
  revision: number;
  tipo: string;
  actor_id: string;
  huella: string;
};
export const esOperacionEgreso = (o: Operacion) =>
  o.tipo === "registrar_egreso" || o.tipo === "anular_egreso";
export const tablaEgresos = (produccion: boolean) =>
  produccion ? "eventos_egresos" : "eventos_egresos_dev";

export function conciliarEgresos(filas: unknown[], operaciones: Operacion[]) {
  const eventos = filas.map((f) => filaEgreso.parse(f));
  const esperadas = operaciones.filter(esOperacionEgreso);
  if (eventos.length !== esperadas.length)
    throw Error("El historial de egresos no concilia");
  let egresos: Egreso[] = [];
  for (const [i, f] of eventos.entries()) {
    const o = esperadas[i];
    const { solicitud } = f.evento;
    const huella = createHash("sha256")
      .update(JSON.stringify({ tipo: solicitud.tipo, solicitud }))
      .digest("hex");
    if (
      f.$id !== o.$id ||
      f.$id !== solicitud.intento ||
      f.revision !== o.revision ||
      f.actor_id !== o.actor_id ||
      f.huella !== o.huella ||
      huella !== o.huella ||
      solicitud.tipo !== o.tipo
    )
      throw Error("El egreso no coincide con su auditoría");
    egresos = aplicarEgreso(egresos, f.evento, f.actor_id);
  }
  return egresos;
}

export async function leerEgresos(
  db: TablesDB,
  databaseId: string,
  produccion: boolean,
  operaciones: Operacion[],
) {
  try {
    const filas = await listarFilas(
      db,
      databaseId,
      tablaEgresos(produccion),
      "revision",
    );
    return { disponibles: true, egresos: conciliarEgresos(filas, operaciones) };
  } catch (e) {
    // Versiones previas del esquema pueden seguir consultando el libro.
    if (noExiste(e) && !operaciones.some(esOperacionEgreso))
      return { disponibles: false, egresos: [] as Egreso[] };
    throw e;
  }
}
