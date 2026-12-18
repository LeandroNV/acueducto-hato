import "server-only";
import { Client, Query, TablesDB } from "node-appwrite";
import { z } from "zod";
import { config, identidad } from "@/features/acceso/sesion";
import { aplicarProduccion } from "@/features/titulares/proyeccion-puntos";
import { aplicar } from "@/features/pagos/dominio";
import {
  proyectarPadron,
  type EventoPadron,
} from "@/features/titulares/gestion";
import { leerCaja } from "./caja";
import { fechaBogota, tarifaAlDia } from "@/features/pagos/tarifas";
import {
  paginaDirectorio,
  baseTitularHistorico,
  type SolicitudDirectorio,
} from "@/features/titulares/directorio-produccion";
import { filas } from "./padron";

import { proyectoProduccion } from "@/features/acceso/entorno";
const databaseId = "acueducto";
const id = z.string().min(1).max(36);
const anio = z.number().int().min(1900).max(9999);
const importe = z.number().int().nonnegative();
const esquemaTitular = z.object({
  $id: id,
  nombre: z.string().min(1),
  documento: z.string().nullish(),
});
const esquemaPeriodo = z.object({
  $id: id,
  titular_id: id,
  primer_anio: anio,
  ultimo_anio: anio.nullish(),
});
const esquemaCuota = z.object({
  punto_id: id,
  anio,
  estado: z.enum(["Pagado", "Pendiente"]),
  abono_historico: importe,
  valor_liquidado: importe.nullish(),
});
const esquemaTarifa = z.object({
  desde: z.iso.date(),
  valor: importe.positive(),
});

async function contexto() {
  const cfg = config();
  const actor = await identidad();
  const key = process.env.APPWRITE_ROWS_READ_KEY;
  if (
    !actor ||
    actor === "denegado" ||
    cfg?.project !== proyectoProduccion ||
    cfg.team !== "personal" ||
    cfg.endpoint !== "https://nyc.cloud.appwrite.io/v1" ||
    process.env.APPWRITE_DATABASE_ID !== databaseId ||
    !key
  )
    throw Error("Consulta de producción no autorizada");
  const db = new TablesDB(
    new Client().setEndpoint(cfg.endpoint).setProject(cfg.project).setKey(key),
  );
  // La apertura solo se registró al terminar la comparación de todas las filas.
  const marca = await db.getRow({
    databaseId,
    tableId: "apertura",
    rowId: "inicial",
  });
  const apertura = z.object({ corte: anio, resumen: z.string() }).parse(marca);
  const resumen = z
    .object({
      titulares: importe,
      puntos_vigentes: importe,
      puntos_historicos: importe,
      cuotas: importe,
      cuotas_liquidadas: importe,
      pagos_historicos: importe,
      saldo_pendiente: importe,
      titulares_con_saldo: importe,
    })
    .parse(JSON.parse(apertura.resumen));
  const dia = fechaBogota(new Date());
  const tarifas = await filas(db, databaseId, "tarifas", esquemaTarifa, [
    "$id",
    "desde",
    "valor",
  ]);
  return {
    db,
    dia,
    valor: tarifaAlDia(tarifas, dia).valor,
    corte: apertura.corte,
    tarifaApertura: tarifaAlDia(tarifas, `${apertura.corte}-12-31`).valor,
    resumen,
  };
}

async function titulares(db: TablesDB, titularId?: string) {
  return filas(
    db,
    databaseId,
    "titulares",
    esquemaTitular,
    ["$id", "nombre", "documento"],
    [
      Query.equal("estado", "activo"),
      ...(titularId ? [Query.equal("$id", titularId)] : []),
    ],
  );
}
async function periodos(db: TablesDB, titularId?: string) {
  const datos = await filas(
    db,
    databaseId,
    "periodos_punto",
    esquemaPeriodo,
    ["$id", "titular_id", "primer_anio", "ultimo_anio"],
    titularId ? [Query.equal("titular_id", titularId)] : [],
  );
  return datos.map(({ $id, ultimo_anio, ...p }) => ({
    id: $id,
    ...p,
    ultimo_anio: ultimo_anio ?? null,
  }));
}
async function cuotas(db: TablesDB, puntos?: string[]) {
  if (puntos?.length === 0) return [];
  const datos = await filas(
    db,
    databaseId,
    "cuotas_historicas",
    esquemaCuota,
    ["$id", "punto_id", "anio", "estado", "abono_historico", "valor_liquidado"],
    puntos ? [Query.equal("punto_id", puntos)] : [],
  );
  return datos.map((c) => ({
    ...c,
    valor_liquidado: c.valor_liquidado ?? null,
  }));
}

export async function leerPadronActual(eventos: EventoPadron[]) {
  const { db } = await contexto();
  const [ts, ps] = await Promise.all([titulares(db), periodos(db)]);
  return proyectarPadron(
    ts.map((t) => ({
      id: t.$id,
      nombre: t.nombre,
      documento: t.documento ?? undefined,
    })),
    ps,
    eventos,
  );
}

export async function leerDirectorioProduccion(solicitud: SolicitudDirectorio) {
  const { db, dia, valor, corte, tarifaApertura, resumen } = await contexto();
  // La agregación de los saldos se realiza exclusivamente en el servidor.
  const [ts, ps, cs, { recibos, eventosPadron, cargos, puntosAplicados }] =
    await Promise.all([titulares(db), periodos(db), cuotas(db), leerCaja()]);
  const idsTitulares = new Set(ts.map((t) => t.$id));
  const idsPuntos = new Set(ps.map((p) => p.id));
  if (
    ps.some((p) => !idsTitulares.has(p.titular_id)) ||
    cs.some((c) => !idsPuntos.has(c.punto_id)) ||
    idsTitulares.size !== ts.length ||
    idsPuntos.size !== ps.length ||
    ts.length !== resumen.titulares ||
    ps.length !== resumen.puntos_historicos ||
    ps.filter((p) => p.ultimo_anio === null).length !==
      resumen.puntos_vigentes ||
    cs.length !== resumen.cuotas ||
    cs.filter((c) => c.estado === "Pagado").length !==
      resumen.cuotas_liquidadas ||
    cs.reduce((n, c) => n + c.abono_historico, 0) !== resumen.pagos_historicos
  )
    throw Error("La apertura no coincide con sus controles");
  const porTitular = Map.groupBy(ps, (p) => p.titular_id);
  const porPunto = Map.groupBy(cs, (c) => c.punto_id);
  const proyectar = (fecha: string, tarifa: number) =>
    ts.map((t) => {
      const propios = porTitular.get(t.$id) ?? [];
      return baseTitularHistorico(
        { id: t.$id, nombre: t.nombre, documento: t.documento ?? undefined },
        propios,
        propios.flatMap((p) => porPunto.get(p.id) ?? []),
        fecha,
        tarifa,
        corte,
      );
    });
  const comprobacion = paginaDirectorio(
    proyectar(`${corte}-12-31`, tarifaApertura).map((t) => aplicar(t, [])),
    { busqueda: "", filtro: "Todos" },
    tarifaApertura,
  ).totales;
  if (
    comprobacion.saldo !== resumen.saldo_pendiente ||
    comprobacion.pendientes !== resumen.titulares_con_saldo
  )
    throw Error("Los saldos de apertura no concilian");
  const actual = proyectarPadron(
    ts.map((t) => ({
      id: t.$id,
      nombre: t.nombre,
      documento: t.documento ?? undefined,
    })),
    ps,
    eventosPadron,
  );
  const actuales = new Set(actual.titulares.map((t) => t.id));
  if (recibos.some((r) => !actuales.has(r.id)))
    throw Error("Recibo sin titular del padrón");
  return paginaDirectorio(
    actual.titulares.map((t) => {
      const propios = actual.periodos.filter((p) => p.titular_id === t.id);
      return aplicarProduccion(
        baseTitularHistorico(
          t,
          propios,
          propios
            .filter((p) => !p.traspasado)
            .flatMap((p) => porPunto.get(p.id) ?? []),
          dia,
          valor,
          corte,
        ),
        recibos,
        cargos,
        puntosAplicados,
      );
    }),
    solicitud,
    valor,
  );
}

export async function leerBaseTitularProduccion(
  titularId: string,
  eventos?: EventoPadron[],
) {
  const { db, dia, valor, corte } = await contexto();
  const actual = await leerPadronActual(
    eventos ?? (await leerCaja()).eventosPadron,
  );
  const t = actual.titulares.find((t) => t.id === titularId);
  if (!t) throw Error("Titular no disponible");
  const ps = actual.periodos.filter((p) => p.titular_id === titularId);
  const cs = await cuotas(
    db,
    ps.filter((p) => !p.traspasado).map((p) => p.id),
  );
  // El documento se usa en el buscador del servidor y no se entrega a la ficha.
  return baseTitularHistorico(
    { id: t.id, nombre: t.nombre },
    ps,
    cs,
    dia,
    valor,
    corte,
  );
}

export async function leerFichaProduccion(titularId: string) {
  const { recibos, eventosPadron, cargos, puntosAplicados } = await leerCaja();
  const base = await leerBaseTitularProduccion(titularId, eventosPadron);
  const proyectado = aplicarProduccion(base, recibos, cargos, puntosAplicados);
  return {
    id: proyectado.id,
    nombre: proyectado.nombre,
    puntos: proyectado.puntos,
    periodosPuntos: proyectado.periodosPuntos,
    registros: proyectado.registros,
    credito: proyectado.credito,
  };
}
