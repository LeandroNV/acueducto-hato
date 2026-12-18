import { buscar } from "../titulares/dominio";
import type { Recibo } from "./dominio";

export type EstadoRecibo = "Todos" | "Registrados" | "Anulados";
export type SolicitudRecibos = {
  busqueda: string;
  estado: EstadoRecibo;
  cursor?: string;
};
export type PaginaRecibos = {
  recibos: Recibo[];
  cantidades: Record<EstadoRecibo, number>;
  total: number;
  resultados: number;
  desde: number;
  siguiente?: string;
};

export function paginaRecibos(
  recibos: Recibo[],
  solicitud: SolicitudRecibos,
): PaginaRecibos {
  const consulta = buscar(solicitud.busqueda);
  const coincidentes = recibos.filter((r) =>
    buscar(`${r.nombre} ${r.numero}`).includes(consulta),
  );
  const registrados = coincidentes.filter((r) => !r.reverso).length;
  const cantidades = {
    Todos: coincidentes.length,
    Registrados: registrados,
    Anulados: coincidentes.length - registrados,
  };
  const filtrados = coincidentes
    .filter(
      (r) =>
        solicitud.estado === "Todos" ||
        (solicitud.estado === "Anulados" ? !!r.reverso : !r.reverso),
    )
    .sort((a, b) => b.numero.localeCompare(a.numero, "es", { numeric: true }));
  const cursor = solicitud.cursor;
  const posteriores = cursor
    ? filtrados.filter(
        (r) => r.numero.localeCompare(cursor, "es", { numeric: true }) < 0,
      )
    : filtrados;
  const pagina = posteriores.slice(0, 20);
  return {
    recibos: pagina,
    cantidades,
    total: recibos.length,
    resultados: filtrados.length,
    desde: pagina.length ? filtrados.length - posteriores.length + 1 : 0,
    ...(posteriores.length > pagina.length
      ? { siguiente: pagina.at(-1)!.numero }
      : {}),
  };
}
