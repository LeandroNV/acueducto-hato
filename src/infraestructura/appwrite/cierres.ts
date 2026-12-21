import { createHash } from "node:crypto";
import { z } from "zod";
import type { TablesDB } from "node-appwrite";
import {
  aplicarEventoCierre,
  eventoCierre,
  esTipoCierre,
  rangoCierre,
  resumirCierre,
  tipoCierre,
  validarCierre,
  type Cierre,
} from "@/features/pagos/cierres";
import {
  proyectarBalance,
  type AperturaCaja,
} from "@/features/pagos/balance-financiero";
import type { Egreso } from "@/features/pagos/egresos";
import type { Recibo } from "@/features/pagos/dominio";
import type { OperadoresRecibo } from "@/features/pagos/reporte-recaudos";
import { fechaBogota } from "@/features/pagos/tarifas";
import { listarFilas, noExiste } from "./libro-remoto";

type Operacion = {
  $id: string;
  revision: number;
  actor_id: string;
  tipo: string;
  huella: string;
};
const filaCierre = z.object({
  $id: z.uuid(),
  revision: z.number().int().positive(),
  actor_id: z.string().min(1),
  huella: z.string().length(64),
  evento: z.string().transform((s) => eventoCierre.parse(JSON.parse(s))),
});
export const tablaCierres = (produccion: boolean) =>
  produccion ? "cierres_contables" : "cierres_contables_dev";

export function conciliarCierres(
  filas: unknown[],
  operaciones: Operacion[],
  apertura: AperturaCaja | undefined,
  recibos: Recibo[],
  egresos: readonly Egreso[],
  operadores: OperadoresRecibo,
) {
  const esperadas = operaciones.filter((o) => esTipoCierre(o.tipo));
  if (filas.length !== esperadas.length)
    throw Error("Los cierres no concilian con el libro");
  let cierres: Cierre[] = [];
  for (const [i, fila] of filas.entries()) {
    const f = filaCierre.parse(fila);
    const o = esperadas[i];
    const { solicitud, fecha, tipo } = f.evento;
    const huella = createHash("sha256")
      .update(JSON.stringify({ tipo, solicitud }))
      .digest("hex");
    if (
      f.$id !== o.$id ||
      f.$id !== solicitud.intento ||
      f.revision !== o.revision ||
      f.actor_id !== o.actor_id ||
      f.huella !== o.huella ||
      huella !== o.huella ||
      tipo !== o.tipo
    )
      throw Error("El cierre no coincide con su auditoría");
    if (
      f.evento.tipo === tipoCierre &&
      validarCierre(
        f.evento.solicitud.periodo,
        apertura,
        cierres,
        fechaBogota(new Date(fecha)),
      )
    )
      throw Error("El cierre corresponde a un ejercicio inválido");
    cierres = aplicarEventoCierre(
      cierres,
      f.evento,
      f.actor_id,
      f.revision,
      apertura,
    );
  }
  for (const c of cierres.filter((c) => !c.reapertura)) {
    const rango = rangoCierre(c.solicitud.periodo, apertura);
    const esperado = resumirCierre(
      proyectarBalance(recibos, egresos, rango, operadores, apertura),
      rango,
    );
    if (JSON.stringify(esperado) !== JSON.stringify(c.resumen))
      throw Error("Un ejercicio cerrado no concilia con el libro");
  }
  return cierres;
}
export async function leerFilasCierres(
  db: TablesDB,
  databaseId: string,
  produccion: boolean,
  operaciones: Operacion[],
) {
  try {
    return {
      disponible: true,
      filas: await listarFilas(
        db,
        databaseId,
        tablaCierres(produccion),
        "revision",
      ),
    };
  } catch (e) {
    if (noExiste(e) && !operaciones.some((o) => esTipoCierre(o.tipo)))
      return { disponible: false, filas: [] };
    throw e;
  }
}
