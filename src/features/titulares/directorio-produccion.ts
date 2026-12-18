import { aplicar } from "../pagos/dominio";
import { proyectarCuotas, type RegistroAnual } from "../pagos/tarifas";
import { coincide, pendiente, type Titular } from "./dominio";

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
  const resumen = titulares.map((t) => ({ t, saldo: pendiente(t.registros) }));
  const pendientes = resumen.filter((t) => t.saldo > 0).length;
  const filtrados = resumen
    .filter(
      ({ t, saldo }) =>
        coincide(t, solicitud.busqueda) &&
        (solicitud.filtro === "Todos" ||
          (solicitud.filtro === "Pendientes" ? saldo > 0 : saldo === 0)),
    )
    .sort((a, b) => (a.t.id < b.t.id ? -1 : a.t.id > b.t.id ? 1 : 0));
  const anterior = solicitud.cursor;
  const posteriores = anterior
    ? filtrados.filter(({ t }) => t.id > anterior)
    : filtrados;
  const pagina = posteriores.slice(0, TAMANO_PAGINA);
  return {
    titulares: pagina.map(({ t, saldo }) => ({
      id: t.id,
      nombre: t.nombre,
      puntos: t.puntos,
      saldo,
    })),
    totales: {
      titulares: titulares.length,
      pendientes,
      puntos: titulares.reduce((n, t) => n + t.puntos, 0),
      saldo: resumen.reduce((n, t) => n + t.saldo, 0),
    },
    resultados: filtrados.length,
    desde: pagina.length ? filtrados.length - posteriores.length + 1 : 0,
    ...(posteriores.length > TAMANO_PAGINA
      ? { siguiente: pagina.at(-1)!.t.id }
      : {}),
    tarifa,
  };
}
