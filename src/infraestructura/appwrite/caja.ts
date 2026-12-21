import "server-only";
import { AppwriteException, Client, Query, TablesDB } from "node-appwrite";
import { asientosDe, type Asiento } from "@/features/pagos/libro";
import { leerCargos, leerOperaciones } from "./cargos";
import { matricula, type OtrosCargos } from "@/features/pagos/cargos";
import { fechaBogota } from "@/features/pagos/tarifas";
import type { PuntosAplicados } from "@/features/titulares/proyeccion-puntos";
import { guardarAsientos, listarFilas } from "./libro-remoto";
import { proyectarLibro } from "./proyeccion-libro";
import { createHash } from "node:crypto";
import { z } from "zod";
import { eventoPadron, type EventoPadron } from "@/features/titulares/gestion";
import { config, identidad } from "@/features/acceso/sesion";
import { cacheLife, cacheTag } from "next/cache";
import { conciliarTarifasProduccion, filaTarifa } from "./tarifas-produccion";
import type { TarifaRegistrada } from "@/features/pagos/administracion-tarifas";
import type { OperadoresRecibo } from "@/features/pagos/reporte-recaudos";
import { proyectoDev, proyectoProduccion } from "@/features/acceso/entorno";
import type { Recibo } from "@/features/pagos/dominio";
import type { Egreso } from "@/features/pagos/egresos";
import { esOperacionEgreso, leerEgresos } from "./egresos";
import {
  tipoAperturaCaja,
  type AperturaCaja,
} from "@/features/pagos/balance-financiero";
import { leerAperturaCaja } from "./apertura-caja";
import {
  esTipoCierre,
  periodoCerrado,
  type Cierre,
} from "@/features/pagos/cierres";
import { conciliarCierres, leerFilasCierres } from "./cierres";
import {
  reciboGuardado,
  tipoMovimiento,
  type TipoMovimiento,
} from "@/features/pagos/movimiento";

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

export function cajaProduccionHabilitada() {
  return (
    config()?.project === proyectoProduccion &&
    process.env.HATO_PRODUCCION_COBROS === "habilitado" &&
    !!process.env.APPWRITE_ROWS_WRITE_KEY
  );
}

function almacen(escritura = false) {
  const cfg = config();
  const databaseId = process.env.APPWRITE_DATABASE_ID;
  const key = escritura
    ? process.env.APPWRITE_ROWS_WRITE_KEY
    : process.env.APPWRITE_ROWS_READ_KEY;
  const produccion = cfg?.project === proyectoProduccion;
  if (
    !cfg ||
    (cfg.project !== proyectoDev && !produccion) ||
    databaseId !== "acueducto" ||
    !key
  )
    throw Error("Caja sin configurar");
  if (
    produccion &&
    (cfg.endpoint !== "https://nyc.cloud.appwrite.io/v1" ||
      cfg.team !== "personal" ||
      (escritura && !cajaProduccionHabilitada()))
  )
    throw new ConflictoCaja(
      "Los cobros de producción todavía no están habilitados.",
    );
  return {
    db: new TablesDB(
      new Client()
        .setEndpoint(cfg.endpoint)
        .setProject(cfg.project)
        .setKey(key),
    ),
    databaseId,
    produccion,
    tableId: produccion ? "movimientos_caja" : "movimientos_caja_dev",
    operacionesId: produccion ? "operaciones" : "operaciones_dev",
  };
}

async function historial({
  db,
  databaseId,
  tableId,
}: ReturnType<typeof almacen>) {
  const eventos = (await listarFilas(db, databaseId, tableId, "revision")).map(
    (x) => fila.parse(x),
  );
  if (eventos.some((m, i) => m.revision !== i + 1))
    throw new Error("Secuencia de caja inconsistente");
  return eventos;
}

async function leerLibro(
  { db, databaseId }: ReturnType<typeof almacen>,
  movimientos: Promise<Awaited<ReturnType<typeof historial>>>,
) {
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
  const datos = Object.fromEntries(tablas);
  const recibos = proyectarLibro(await movimientos, datos);
  const puntosAplicados: PuntosAplicados = {};
  for (const fila of datos.aplicaciones_pago) {
    (puntosAplicados[fila.recibo_id] ??= {})[fila.punto] = fila.punto_id;
  }
  return { recibos, puntosAplicados };
}

async function leerSnapshot(lectura: ReturnType<typeof almacen>) {
  const { db, databaseId, produccion } = lectura;
  for (let i = 0; i < 4; i++) {
    const operaciones = await leerOperaciones(db, databaseId, produccion);
    try {
      const lecturaMovimientos = historial(lectura);
      const [
        movimientos,
        { recibos, puntosAplicados },
        cargos,
        padron,
        filasTarifa,
        egresos,
        aperturaCaja,
        filasCierres,
      ] = await Promise.all([
        lecturaMovimientos,
        leerLibro(lectura, lecturaMovimientos),
        leerCargos(db, databaseId, produccion),
        produccion
          ? listarFilas(db, databaseId, "eventos_padron", "revision").then(
              (filas) =>
                filas.map((f) =>
                  z
                    .object({
                      $id: z.string(),
                      revision: z.number().int().positive(),
                      actor_id: z.string(),
                      huella: z.string().length(64),
                      evento: z
                        .string()
                        .transform((json) =>
                          eventoPadron.parse(JSON.parse(json)),
                        ),
                    })
                    .parse(f),
                ),
            )
          : Promise.resolve([]),
        produccion
          ? listarFilas(db, databaseId, "tarifas").then((filas) =>
              filas.map((f) => filaTarifa.parse(f)),
            )
          : Promise.resolve([]),
        leerEgresos(db, databaseId, produccion, operaciones),
        leerAperturaCaja(db, databaseId, produccion, operaciones),
        leerFilasCierres(db, databaseId, produccion, operaciones),
      ]);
      const despues = await ultimaRevision(lectura);
      if (
        operaciones.length !== despues.revision ||
        (operaciones.at(-1)?.$id ?? "") !== despues.$id
      )
        continue;
      const tarifas = produccion
        ? conciliarTarifasProduccion(filasTarifa, operaciones)
        : [];
      const ajustesTarifa = operaciones.filter(
        (o) => o.tipo === "registrar_tarifa",
      ).length;
      if (
        produccion &&
        (operaciones.length !==
          movimientos.length +
            padron.length +
            ajustesTarifa +
            operaciones.filter(esOperacionEgreso).length +
            operaciones.filter((o) => o.tipo === tipoAperturaCaja).length +
            operaciones.filter((o) => esTipoCierre(o.tipo)).length ||
          operaciones
            .filter(
              (o) =>
                o.tipo !== "padron" &&
                o.tipo !== "registrar_tarifa" &&
                o.tipo !== tipoAperturaCaja &&
                !esTipoCierre(o.tipo) &&
                !esOperacionEgreso(o),
            )
            .some((o, i) => o.$id !== movimientos[i]?.$id) ||
          operaciones.some((o) => {
            if (
              o.tipo === "registrar_tarifa" ||
              o.tipo === tipoAperturaCaja ||
              esTipoCierre(o.tipo) ||
              esOperacionEgreso(o)
            )
              return false;
            if (o.tipo === "padron") {
              const e = padron.find((p) => p.$id === o.$id);
              return (
                !e ||
                e.revision !== o.revision ||
                e.actor_id !== o.actor_id ||
                e.huella !== o.huella ||
                e.evento.solicitud.intento !== o.$id ||
                createHash("sha256")
                  .update(
                    JSON.stringify({
                      tipo: "padron",
                      solicitud: e.evento.solicitud,
                    }),
                  )
                  .digest("hex") !== o.huella
              );
            }
            const m = movimientos.find((m) => m.$id === o.$id);
            return (
              !m ||
              o.$id !== m.$id ||
              o.tipo !== m.tipo ||
              o.actor_id !== m.actor_id ||
              o.huella !== m.huella
            );
          }) ||
          cargos.anulados.length ||
          cargos.cargos.length !==
            padron.filter((p) => p.evento.solicitud.tipo === "agregar_punto")
              .length ||
          padron.some((p) => {
            const { solicitud, fecha } = p.evento;
            if (solicitud.tipo !== "agregar_punto") return false;
            const c = cargos.cargos.find((c) => c.$id === solicitud.intento);
            return (
              !c ||
              c.titular_id !== solicitud.titular ||
              c.punto_id !== solicitud.intento ||
              c.tipo !== "matricula" ||
              c.concepto !== "Matrícula" ||
              c.valor !== matricula ||
              c.actor_id !== p.actor_id ||
              Date.parse(c.fecha) !== Date.parse(fecha) ||
              c.anio !== Number(fechaBogota(new Date(fecha)).slice(0, 4))
            );
          }))
      )
        throw Error("El libro operativo no concilia con su auditoría");
      const operadores: OperadoresRecibo = {};
      for (const m of movimientos) {
        if (m.tipo === "cobro")
          operadores[m.recibo.numero] = { cobro: m.actor_id };
        else operadores[m.recibo.numero].anulacion = m.actor_id;
      }
      const cierres = {
        disponible: filasCierres.disponible,
        registros: conciliarCierres(
          filasCierres.filas,
          operaciones,
          aperturaCaja.apertura,
          recibos,
          egresos.egresos,
          operadores,
        ),
      };
      return {
        operaciones,
        revision: operaciones.length,
        movimientos,
        recibos,
        cargos,
        eventosPadron: padron.map((p) => p.evento),
        puntosAplicados,
        tarifas,
        operadores,
        egresos,
        aperturaCaja,
        cierres,
      };
    } catch (e) {
      const despues = await ultimaRevision(lectura);
      if (
        despues.revision === operaciones.length &&
        despues.$id === (operaciones.at(-1)?.$id ?? "")
      )
        throw e;
    }
  }
  throw new ConflictoCaja("Hay otra operación en curso. Vuelve a consultar.");
}

async function ultimaRevision(lectura: ReturnType<typeof almacen>) {
  const { db, databaseId, operacionesId } = lectura;
  const { rows } = await db.listRows({
    databaseId,
    tableId: operacionesId,
    total: false,
    ttl: 0,
    queries: [
      Query.select(["$id", "revision"]),
      Query.orderDesc("revision"),
      Query.limit(1),
    ],
  });
  return rows.length
    ? z
        .object({ $id: z.string(), revision: z.number().int().positive() })
        .parse(rows[0])
    : { $id: "", revision: 0 };
}

// Solo se reutiliza una conciliación de la misma revisión; las mutaciones
// siempre llaman a leerSnapshot directamente.
async function libroPorRevision(
  proyecto: string,
  revision: number,
  id: string,
) {
  "use cache";
  cacheTag(`libro:${proyecto}`);
  cacheLife({ stale: 0, revalidate: 30, expire: 60 });
  if (config()?.project !== proyecto) throw Error("Entorno incorrecto");
  const snapshot = await leerSnapshot(almacen());
  const ultima = snapshot.operaciones.at(-1);
  if ((ultima?.revision ?? 0) !== revision || (ultima?.$id ?? "") !== id)
    return null;
  const {
    recibos,
    cargos,
    eventosPadron,
    puntosAplicados,
    tarifas,
    operadores,
    egresos,
    aperturaCaja,
    cierres,
  } = snapshot;
  return {
    recibos,
    cargos,
    eventosPadron,
    puntosAplicados,
    tarifas,
    operadores,
    egresos,
    aperturaCaja,
    cierres,
    revision,
  };
}

export async function leerCaja() {
  const actor = await identidad();
  if (!actor || actor === "denegado") throw Error("Consulta no autorizada");
  const lectura = almacen();
  const proyecto = config()!.project;
  const ultima = await ultimaRevision(lectura);
  const snapshot =
    (await libroPorRevision(proyecto, ultima.revision, ultima.$id)) ??
    (await leerSnapshot(lectura));
  const {
    recibos,
    cargos,
    eventosPadron,
    puntosAplicados,
    tarifas,
    operadores,
    egresos,
    aperturaCaja,
    cierres,
    revision,
  } = snapshot;
  return {
    recibos: [...recibos].reverse(),
    cargos,
    eventosPadron,
    puntosAplicados,
    tarifas,
    operadores,
    egresos,
    aperturaCaja,
    cierres,
    revision,
  };
}
export class ConflictoCaja extends Error {}

export type SnapshotCaja = {
  recibos: Recibo[];
  cargos: OtrosCargos;
  revisionRecibos: number;
  revision: number;
  eventosPadron: EventoPadron[];
  puntosAplicados: PuntosAplicados;
  tarifas: TarifaRegistrada[];
  egresos: { disponibles: boolean; egresos: Egreso[] };
  aperturaCaja: { disponible: boolean; apertura?: AperturaCaja };
  cierres: { disponible: boolean; registros: Cierre[] };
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
  if (
    escritura.produccion &&
    tipo !== "cobro" &&
    tipo !== "anulacion" &&
    tipo !== "padron" &&
    tipo !== "registrar_tarifa" &&
    tipo !== "registrar_egreso" &&
    tipo !== "anular_egreso" &&
    tipo !== tipoAperturaCaja &&
    !esTipoCierre(tipo)
  )
    throw new ConflictoCaja(
      "Esta operación todavía no está habilitada en producción.",
    );
  if (escritura.produccion)
    await lectura.db.getRow({
      databaseId: lectura.databaseId,
      tableId: "apertura",
      rowId: "inicial",
    });
  for (let intento = 0; intento < 4; intento++) {
    // Leer la revisión antes de los saldos. Cualquier operación concurrente compite por esta revisión.
    const {
      operaciones,
      movimientos,
      recibos,
      cargos,
      eventosPadron,
      puntosAplicados,
      tarifas,
      egresos,
      aperturaCaja,
      cierres,
    } = await leerSnapshot(lectura);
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
    const asientos = await preparar({
      recibos,
      cargos,
      revisionRecibos: movimientos.length,
      revision: operaciones.length,
      eventosPadron,
      puntosAplicados,
      tarifas,
      egresos,
      aperturaCaja,
      cierres,
    });
    try {
      await guardarAsientos(escritura.db, escritura.databaseId, [
        {
          tableId: escritura.operacionesId,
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
    puntosAplicados: PuntosAplicados,
    eventosPadron: EventoPadron[],
    tarifas: TarifaRegistrada[],
  ) => Promise<{ recibo: Recibo; puntos: string[] }>,
) {
  return ejecutarCaja(
    solicitud,
    actor,
    tipo,
    async ({
      recibos,
      cargos,
      revisionRecibos,
      puntosAplicados,
      eventosPadron,
      tarifas,
      cierres,
    }) => {
      const { recibo, puntos } = await calcular(
        recibos,
        cargos,
        puntosAplicados,
        eventosPadron,
        tarifas,
      );
      const fecha = tipo === "cobro" ? recibo.fecha : recibo.reverso!.fecha;
      if (periodoCerrado(cierres.registros, fechaBogota(new Date(fecha))))
        throw new ConflictoCaja("El período contable está cerrado.");
      return [
        {
          tableId: almacen().tableId,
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
