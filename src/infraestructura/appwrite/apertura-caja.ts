import { createHash } from "node:crypto";
import { z } from "zod";
import type { TablesDB } from "node-appwrite";
import {
  solicitudAperturaCaja,
  tipoAperturaCaja,
  type AperturaCaja,
} from "@/features/pagos/balance-financiero";
import { fechaBogota } from "@/features/pagos/tarifas";
import { listarFilas, noExiste } from "./libro-remoto";

export const tablaAperturaCaja = (produccion: boolean) =>
  produccion ? "apertura_caja" : "apertura_caja_dev";
type Operacion = {
  $id: string;
  revision: number;
  tipo: string;
  actor_id: string;
  huella: string;
};
const filaApertura = z.object({
  $id: z.uuid(),
  revision: z.number().int().positive(),
  actor_id: z.string().min(1),
  huella: z.string().length(64),
  corte: z.iso.date(),
  saldo: z.number().int().min(0).max(2_147_483_647),
  referencia: z.string().trim().min(3).max(300),
  fecha: z.iso.datetime({ offset: true }),
});
export function conciliarAperturaCaja(
  filas: unknown[],
  operaciones: Operacion[],
): AperturaCaja | undefined {
  const esperadas = operaciones.filter((o) => o.tipo === tipoAperturaCaja);
  if (filas.length !== esperadas.length || filas.length > 1)
    throw Error("La apertura de caja no concilia");
  if (!filas.length) return;
  const f = filaApertura.parse(filas[0]);
  const o = esperadas[0];
  const solicitud = solicitudAperturaCaja.parse({
    intento: f.$id,
    corte: f.corte,
    saldo: f.saldo,
    referencia: f.referencia,
  });
  const huella = createHash("sha256")
    .update(JSON.stringify({ tipo: tipoAperturaCaja, solicitud }))
    .digest("hex");
  if (
    f.$id !== o.$id ||
    f.revision !== o.revision ||
    f.actor_id !== o.actor_id ||
    f.huella !== o.huella ||
    huella !== o.huella ||
    solicitud.corte >= fechaBogota(new Date(f.fecha))
  )
    throw Error("La apertura no coincide con su auditoría");
  return {
    ...solicitud,
    actor: f.actor_id,
    registrada: new Date(f.fecha).toISOString(),
  };
}
export async function leerAperturaCaja(
  db: TablesDB,
  databaseId: string,
  produccion: boolean,
  operaciones: Operacion[],
) {
  try {
    const filas = await listarFilas(
      db,
      databaseId,
      tablaAperturaCaja(produccion),
    );
    return {
      disponible: true,
      apertura: conciliarAperturaCaja(filas, operaciones),
    };
  } catch (e) {
    if (noExiste(e) && !operaciones.some((o) => o.tipo === tipoAperturaCaja))
      return { disponible: false, apertura: undefined };
    throw e;
  }
}
