import "server-only";
import { Client, Query, TablesDB } from "node-appwrite";
import { z } from "zod";
import { cacheLife, cacheTag } from "next/cache";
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

function almacenPadron() {
  const cfg = config();
  const key = process.env.APPWRITE_ROWS_READ_KEY;
  if (
    cfg?.project !== proyectoProduccion ||
    cfg.team !== "personal" ||
    cfg.endpoint !== "https://nyc.cloud.appwrite.io/v1" ||
    process.env.APPWRITE_DATABASE_ID !== databaseId ||
    !key
  )
    throw Error("Consulta de producción no autorizada");
  return new TablesDB(
    new Client().setEndpoint(cfg.endpoint).setProject(cfg.project).setKey(key),
  );
}

async function autorizar() {
  const actor = await identidad();
  if (!actor || actor === "denegado") throw Error("Consulta no autorizada");
  return almacenPadron();
}

function leerTarifas(db: TablesDB) {
  return filas(db, databaseId, "tarifas", esquemaTarifa, [
    "$id",
    "desde",
    "valor",
  ]);
}

async function aperturaConciliada(proyecto: string) {
  "use cache";
  cacheTag(`apertura:${proyecto}`);
  cacheLife({ stale: 0, revalidate: 300, expire: 600 });
  if (proyecto !== proyectoProduccion) throw Error("Entorno incorrecto");
  const db = almacenPadron();
  const [marca, ts, ps, cs, tarifas] = await Promise.all([
    db.getRow({ databaseId, tableId: "apertura", rowId: "inicial" }),
    titulares(db),
    periodos(db),
    cuotas(db),
    leerTarifas(db),
  ]);
  const apertura = z.object({ corte: anio, resumen: z.string() }).parse(marca);
  const corte = apertura.corte;
  const tarifaApertura = tarifaAlDia(tarifas, `${corte}-12-31`).valor;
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
  return { ts, ps, cs, corte };
}

async function titulares(db: TablesDB) {
  return filas(
    db,
    databaseId,
    "titulares",
    esquemaTitular,
    ["$id", "nombre", "documento"],
    [Query.equal("estado", "activo")],
    1000,
  );
}
async function periodos(db: TablesDB) {
  const datos = await filas(
    db,
    databaseId,
    "periodos_punto",
    esquemaPeriodo,
    ["$id", "titular_id", "primer_anio", "ultimo_anio"],
    [],
    1000,
  );
  return datos.map(({ $id, ultimo_anio, ...p }) => ({
    id: $id,
    ...p,
    ultimo_anio: ultimo_anio ?? null,
  }));
}
async function cuotas(db: TablesDB) {
  const datos = await filas(
    db,
    databaseId,
    "cuotas_historicas",
    esquemaCuota,
    ["$id", "punto_id", "anio", "estado", "abono_historico", "valor_liquidado"],
    [],
    1000,
  );
  return datos.map((c) => ({
    ...c,
    valor_liquidado: c.valor_liquidado ?? null,
  }));
}

export async function leerPadronActual(eventos: EventoPadron[]) {
  await autorizar();
  const { ts, ps } = await aperturaConciliada(proyectoProduccion);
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
  const db = await autorizar();
  const [
    { ts, ps, cs, corte },
    tarifas,
    { recibos, eventosPadron, cargos, puntosAplicados },
  ] = await Promise.all([
    aperturaConciliada(proyectoProduccion),
    leerTarifas(db),
    leerCaja(),
  ]);
  const dia = fechaBogota(new Date());
  const valor = tarifaAlDia(tarifas, dia).valor;
  const porPunto = Map.groupBy(cs, (c) => c.punto_id);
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
  eventos?: EventoPadron[] | Promise<EventoPadron[]>,
) {
  const db = await autorizar();
  const [{ ts, ps, cs, corte }, tarifas, eventosPadron] = await Promise.all([
    aperturaConciliada(proyectoProduccion),
    leerTarifas(db),
    eventos
      ? Promise.resolve(eventos)
      : leerCaja().then((c) => c.eventosPadron),
  ]);
  const dia = fechaBogota(new Date());
  const valor = tarifaAlDia(tarifas, dia).valor;
  const actual = proyectarPadron(
    ts.map((t) => ({
      id: t.$id,
      nombre: t.nombre,
      documento: t.documento ?? undefined,
    })),
    ps,
    eventosPadron,
  );
  const t = actual.titulares.find((t) => t.id === titularId);
  if (!t) throw Error("Titular no disponible");
  const propios = actual.periodos.filter((p) => p.titular_id === titularId);
  const ids = new Set(propios.filter((p) => !p.traspasado).map((p) => p.id));
  const propias = cs.filter((c) => ids.has(c.punto_id));
  // El documento se usa en el buscador del servidor y no se entrega a la ficha.
  return baseTitularHistorico(
    { id: t.id, nombre: t.nombre },
    propios,
    propias,
    dia,
    valor,
    corte,
  );
}

export async function leerFichaProduccion(titularId: string) {
  const libro = leerCaja();
  const [base, { recibos, cargos, puntosAplicados }] = await Promise.all([
    leerBaseTitularProduccion(
      titularId,
      libro.then((c) => c.eventosPadron),
    ),
    libro,
  ]);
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
