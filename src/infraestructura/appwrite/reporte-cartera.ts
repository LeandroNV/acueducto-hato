import "server-only";
import { config } from "@/features/acceso/sesion";
import { proyectoProduccion } from "@/features/acceso/entorno";
import { aplicar } from "@/features/pagos/dominio";
import { adjuntarCargos } from "@/features/pagos/cargos";
import {
  proyectarCartera,
  type FiltrosCartera,
} from "@/features/pagos/reporte-cartera";
import { leerCarteraProduccion } from "./padron-produccion";
import { leerPadronDev } from "./padron";
import { leerCaja } from "./caja";

export async function leerReporteCartera(filtros: FiltrosCartera) {
  if (config()?.project === proyectoProduccion) {
    const { titulares, dia } = await leerCarteraProduccion();
    return proyectarCartera(titulares, filtros, dia);
  }
  const [padron, caja] = await Promise.all([leerPadronDev(), leerCaja()]);
  return proyectarCartera(
    padron.titulares.map((t) =>
      aplicar(adjuntarCargos(t, caja.cargos), caja.recibos),
    ),
    filtros,
    padron.dia,
  );
}
