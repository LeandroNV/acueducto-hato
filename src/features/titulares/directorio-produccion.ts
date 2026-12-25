import { aplicar } from "../pagos/dominio";
import { proyectarCuotas, type RegistroAnual } from "../pagos/tarifas";
import {
  coincide,
  normalizarDocumento,
  pendiente,
  type Titular,
} from "./dominio";

export type PeriodoPunto = {
  id: string;
  titular_id: string;
  primer_anio: number;
  ultimo_anio: number | null;
  orden?: number;
  traspasado?: boolean;
};
export type CuotaHistorica = {
  punto_id: string;
  anio: number;
  estado: "Pagado" | "Pendiente";
  abono_historico: number;
  valor_liquidado: number | null;
};
export type Identificacion = Pick<Titular, "id" | "nombre" | "documento">;
export type ResumenTitular = {
  id: string;
  nombre: string;
  puntos: number;
  saldo: number;
};
export type FiltroDirectorio = "Todos" | "Pendientes" | "Al día";
export type SolicitudDirectorio = {
  busqueda: string;
  filtro: FiltroDirectorio;
  cursor?: string;
};
export type DirectorioProduccion = {
  titulares: ResumenTitular[];
  totales: {
    titulares: number;
    pendientes: number;
    puntos: number;
    saldo: number;
  };
  resultados: number;
  siguiente?: string;
  desde: number;
  tarifa: number;
};
export const TAMANO_PAGINA = 20;

export function idsPorDocumento(titulares: Identificacion[], texto: string) {
  const documento = normalizarDocumento(texto);
  return titulares
    .filter(
      (t) =>
        documento &&
        t.documento &&
        normalizarDocumento(t.documento) === documento,
    )
    .map((t) => t.id);
}
export type CatalogoProduccion = Pick<
  DirectorioProduccion,
  "totales" | "tarifa"
> & { titulares: ResumenTitular[] };

export function catalogoDirectorio(
  titulares: Titular[],
  tarifa: number,
): CatalogoProduccion {
  const resumen = titulares.map((t) => ({
    id: t.id,
    nombre: t.nombre,
    puntos: t.puntos,
    saldo: pendiente(t.registros),
  }));
  resumen.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    titulares: resumen,
    tarifa,
    totales: {
      titulares: resumen.length,
      pendientes: resumen.filter((t) => t.saldo > 0).length,
      puntos: resumen.reduce((n, t) => n + t.puntos, 0),
      saldo: resumen.reduce((n, t) => n + t.saldo, 0),
    },
  };
}

export function filtrarCatalogo(
  catalogo: CatalogoProduccion,
  busqueda: string,
  filtro: FiltroDirectorio,
  ids: string[] = [],
) {
  return catalogo.titulares.filter(
    (t) =>
      (coincide(t, busqueda) || ids.includes(t.id)) &&
      (filtro === "Todos" ||
        (filtro === "Pendientes" ? t.saldo > 0 : t.saldo === 0)),
  );
}

export function paginaCatalogo(
  catalogo: CatalogoProduccion,
  solicitud: SolicitudDirectorio,
  ids: string[] = [],
): DirectorioProduccion {
  const filtrados = filtrarCatalogo(
    catalogo,
    solicitud.busqueda,
    solicitud.filtro,
    ids,
  );
  const posteriores = solicitud.cursor
    ? filtrados.filter((t) => t.id > solicitud.cursor!)
    : filtrados;
  const pagina = posteriores.slice(0, TAMANO_PAGINA);
  return {
    titulares: pagina.map(({ id, nombre, puntos, saldo }) => ({
      id,
      nombre,
      puntos,
      saldo,
    })),
    totales: catalogo.totales,
    resultados: filtrados.length,
    desde: pagina.length ? filtrados.length - posteriores.length + 1 : 0,
    ...(posteriores.length > TAMANO_PAGINA
      ? { siguiente: pagina.at(-1)!.id }
      : {}),
    tarifa: catalogo.tarifa,
  };
}

export function baseTitularHistorico(
  titular: Identificacion,
  periodos: PeriodoPunto[],
  cuotas: CuotaHistorica[],
  dia: string,
  valor: number,
  corteApertura: number,
): Titular & { idsPuntos: string[] } {
  const propios = [...periodos].sort((a, b) =>
    a.orden !== undefined && b.orden !== undefined
      ? a.orden - b.orden
      : a.id.localeCompare(b.id, "es", { numeric: true }),
  );
  if (propios.some((p) => p.titular_id !== titular.id))
    throw Error("Período ajeno al titular");
  const ids = new Set(propios.map((p) => p.id));
  if (ids.size !== propios.length || cuotas.some((c) => !ids.has(c.punto_id)))
    throw Error("Cuota o punto sin relación válida");
  const registros = propios.flatMap((p, indice) => {
    if (p.traspasado) return [];
    if (p.ultimo_anio !== null && p.ultimo_anio < p.primer_anio - 1)
      throw Error("Período de punto inválido");
    const historico: RegistroAnual[] = cuotas
      .filter((c) => c.punto_id === p.id)
      .map((c) => {
        if (
          c.anio < p.primer_anio ||
          c.anio > corteApertura ||
          (p.ultimo_anio !== null && c.anio > p.ultimo_anio)
        )
          throw Error("Cuota fuera del período exigible");
        if (
          c.estado === "Pagado" &&
          (c.valor_liquidado !== c.abono_historico || !c.valor_liquidado)
        )
          throw Error("Cierre histórico inválido");
        if (c.estado === "Pendiente" && c.valor_liquidado !== null)
          throw Error("Cuota abierta inválida");
        return {
          anio: c.anio,
          estado: c.estado,
          valor: c.valor_liquidado ?? undefined,
          abonoHistorico:
            c.estado === "Pendiente" ? c.abono_historico : undefined,
        };
      });
    const esperadas = Math.max(
      0,
      Math.min(corteApertura, p.ultimo_anio ?? corteApertura) -
        p.primer_anio +
        1,
    );
    if (historico.length !== esperadas)
      throw Error("El histórico del punto está incompleto");
    return proyectarCuotas(
      indice + 1,
      historico,
      p.primer_anio,
      dia,
      valor,
      p.ultimo_anio ?? undefined,
    );
  });
  return {
    ...titular,
    puntos: propios.filter((p) => p.ultimo_anio === null && !p.traspasado)
      .length,
    idsPuntos: propios.map((p) => p.id),
    periodosPuntos: propios.map((p, indice) => ({
      punto: indice + 1,
      id: p.id,
      ...(p.traspasado ? { traspasado: true } : {}),
      desde: p.primer_anio,
      hasta: p.ultimo_anio ?? undefined,
    })),
    registros,
  };
}

export function proyectarTitularHistorico(
  titular: Identificacion,
  periodos: PeriodoPunto[],
  cuotas: CuotaHistorica[],
  dia: string,
  valor: number,
  corteApertura: number,
): Titular {
  const base = baseTitularHistorico(
    titular,
    periodos,
    cuotas,
    dia,
    valor,
    corteApertura,
  );
  return aplicar(
    {
      id: base.id,
      nombre: base.nombre,
      puntos: base.puntos,
      periodosPuntos: base.periodosPuntos,
      registros: base.registros,
      ...(base.documento ? { documento: base.documento } : {}),
    },
    [],
  );
}

export function paginaDirectorio(
  titulares: Titular[],
  solicitud: SolicitudDirectorio,
  tarifa: number,
): DirectorioProduccion {
  return paginaCatalogo(
    catalogoDirectorio(titulares, tarifa),
    solicitud,
    idsPorDocumento(titulares, solicitud.busqueda),
  );
}
