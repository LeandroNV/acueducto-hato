import type { FiltroDirectorio } from "./directorio-produccion";

export type ParametrosBusqueda = {
  q?: string | string[];
  estado?: string | string[];
};
const estadosURL: Record<FiltroDirectorio, string> = {
  Todos: "todos",
  Pendientes: "pendientes",
  "Al día": "al-dia",
};

export function filtrosDesdeURL(params: ParametrosBusqueda): {
  busqueda: string;
  filtro: FiltroDirectorio;
} {
  const busqueda = typeof params.q === "string" ? params.q.slice(0, 160) : "";
  const filtro =
    params.estado === "pendientes"
      ? "Pendientes"
      : params.estado === "al-dia"
        ? "Al día"
        : "Todos";
  return { busqueda, filtro };
}

export function urlConFiltros(
  url: URL,
  busqueda: string,
  filtro: FiltroDirectorio,
) {
  if (busqueda) url.searchParams.set("q", busqueda);
  else url.searchParams.delete("q");
  url.searchParams.set("estado", estadosURL[filtro]);
  return `${url.pathname}${url.search}${url.hash}`;
}
