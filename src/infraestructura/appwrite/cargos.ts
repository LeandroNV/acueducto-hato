import { z } from "zod";
import { cargoGuardado, cargoAnulado } from "@/features/pagos/cargos";
import type { TablesDB } from "node-appwrite";
import { listarFilas } from "./libro-remoto";

const operaciones = z.object({
  $id: z.string(),
  revision: z.number().int().positive(),
  actor_id: z.string(),
  tipo: z.string(),
  huella: z.string(),
});

export async function leerOperaciones(db: TablesDB, databaseId: string) {
  const filas = (
    await listarFilas(db, databaseId, "operaciones_dev", "revision")
  ).map((f) => operaciones.parse(f));
  if (filas.some((f, i) => f.revision !== i + 1))
    throw Error("Secuencia de operaciones inconsistente");
  return filas;
}

export async function leerCargos(db: TablesDB, databaseId: string) {
  const [creados, anulados] = await Promise.all([
    listarFilas(db, databaseId, "cargos_adicionales_dev"),
    listarFilas(db, databaseId, "cargos_anulados_dev"),
  ]);
  return {
    cargos: creados.map((f) => cargoGuardado.parse(f)),
    anulados: anulados.map((f) => cargoAnulado.parse(f)),
  };
}
