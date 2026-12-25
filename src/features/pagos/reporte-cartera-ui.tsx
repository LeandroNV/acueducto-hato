"use client";

import { FiltrosReporte, TotalReporte } from "./filtros-reporte";
import { useEffect, useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cop, type Titular } from "../titulares/dominio";
import { consultarReporteCartera } from "./acciones-reportes";
import {
  conceptosCartera,
  vencimientosCartera,
  filtrosInicialesCartera,
  proyectarCartera,
  paginaCartera,
  type FiltrosCartera,
  type PaginaCartera,
} from "./reporte-cartera";
import { descargarReporte } from "./descargar-reporte";

export function ReporteCartera({
  titulares,
  persistente,
}: {
  titulares: Titular[];
  persistente: boolean;
}) {
  const [borrador, editar] = useState(filtrosInicialesCartera);
  const [filtros, aplicar] = useState<FiltrosCartera>(filtrosInicialesCartera);
  const [pagina, cambiarPagina] = useState(1);
  const [revision, actualizar] = useState(0);
  const [remoto, cargar] = useState<PaginaCartera>();
  const [cargando, ocupar] = useState(persistente);
  const [error, indicarError] = useState("");
  const [exportando, exportar] = useState(false);
  const [errorExportacion, indicarErrorExportacion] = useState("");
  const cambios = JSON.stringify(borrador) !== JSON.stringify(filtros);
  useEffect(() => {
    if (!persistente) return;
    let vigente = true;
    consultarReporteCartera({ filtros, pagina })
      .then((r) => {
        if (!vigente) return;
        if (r.ok) cargar(r.reporte);
        else indicarError(r.mensaje);
      })
      .catch(() => {
        if (vigente) indicarError("No se pudo consultar la cartera.");
      })
      .finally(() => {
        if (vigente) ocupar(false);
      });
    return () => {
      vigente = false;
    };
  }, [persistente, filtros, pagina, revision]);
  const informe = persistente
    ? remoto
    : paginaCartera(proyectarCartera(titulares, filtros), pagina);
  function consultar() {
    indicarError("");
    indicarErrorExportacion("");
    ocupar(persistente);
    if (persistente) cargar(undefined);
    aplicar(borrador);
    cambiarPagina(1);
    actualizar((n) => n + 1);
  }
  function irPagina(n: number) {
    ocupar(persistente);
    indicarError("");
    cambiarPagina(n);
  }
  async function descargar() {
    if (!informe) return;
    exportar(true);
    indicarErrorExportacion("");
    try {
      await descargarReporte(
        "/reportes/cartera",
        filtros,
        `cartera-${informe.dia}.xlsx`,
        "POST",
      );
    } catch {
      indicarErrorExportacion(
        "No se pudo descargar el archivo. Inténtalo de nuevo.",
      );
    } finally {
      exportar(false);
    }
  }
  return (
    <section
      className="reporte-recaudos"
      aria-labelledby="titulo-cartera-reporte"
    >
      {informe && (
        <TotalReporte>
          <span>Total por cobrar</span>
          <strong>{cop(informe.total.saldo)}</strong>
          {informe.saldoGlobal !== informe.total.saldo && (
            <small>Cartera total {cop(informe.saldoGlobal)}</small>
          )}
          <small>
            {informe.total.titularesVencidos}{" "}
            {informe.total.titularesVencidos === 1
              ? "titular con anualidades vencidas"
              : "titulares con anualidades vencidas"}
          </small>
        </TotalReporte>
      )}
      <FiltrosReporte
        habilitado={!cargando}
        criterios={[
          filtros.busqueda.trim() ? "Titular seleccionado" : "",
          filtros.anio,
          filtros.concepto,
          filtros.vencimiento,
        ]}
        cambios={cambios}
        aplicar={consultar}
        exportacion={
          persistente && (
            <Button
              variant="outline"
              onClick={descargar}
              disabled={
                !informe || cambios || cargando || exportando || !!error
              }
            >
              <Download size={18} aria-hidden />
              {exportando ? "Generando…" : "Exportar Excel"}
            </Button>
          )
        }
      >
        {" "}
        <label className="campo">
          Buscar titular
          <input
            type="search"
            value={borrador.busqueda}
            maxLength={160}
            autoComplete="off"
            placeholder="Nombre o cédula"
            onChange={(e) =>
              editar((f) => ({ ...f, busqueda: e.target.value }))
            }
          />
        </label>
        <div className="reporte-campos">
          <label className="campo">
            Año de obligación
            <select
              value={borrador.anio}
              onChange={(e) => editar((f) => ({ ...f, anio: e.target.value }))}
            >
              <option>Todos</option>
              {informe?.anios.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            Concepto
            <select
              value={borrador.concepto}
              onChange={(e) =>
                editar((f) => ({
                  ...f,
                  concepto: e.target.value as FiltrosCartera["concepto"],
                }))
              }
            >
              {conceptosCartera.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="campo">
            Vencimiento
            <select
              value={borrador.vencimiento}
              onChange={(e) =>
                editar((f) => ({
                  ...f,
                  vencimiento: e.target.value as FiltrosCartera["vencimiento"],
                }))
              }
            >
              {vencimientosCartera.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        <Button type="submit" disabled={cargando}>
          Aplicar filtros
        </Button>
      </FiltrosReporte>
      {errorExportacion && (
        <p className="aviso" role="alert">
          {errorExportacion}
        </p>
      )}
      {cargando && (
        <p className="reporte-estado" role="status">
          Consultando cartera…
        </p>
      )}
      {error && (
        <div role="alert" className="aviso">
          {error}{" "}
          <Button variant="outline" onClick={consultar}>
            Reintentar
          </Button>
        </div>
      )}
      {informe && (
        <>
          <div className="reporte-metricas">
            <div>
              <span>Anualidades vencidas</span>
              <strong>{cop(informe.total.vencido)}</strong>
            </div>
            <div>
              <span>Anualidades no vencidas</span>
              <strong>{cop(informe.total.noVencido)}</strong>
            </div>
            <div>
              <span>Cargos sin fecha de vencimiento</span>
              <strong>{cop(informe.total.sinFecha)}</strong>
            </div>
            <div>
              <span>Obligaciones pendientes</span>
              <strong>{informe.total.obligaciones}</strong>
            </div>
          </div>
          <section className="caja reporte-medios">
            <h3>Saldo por año de obligación</h3>
            {informe.porAnio.length ? (
              informe.porAnio.map((a) => (
                <p key={a.anio}>
                  <span>
                    {a.anio} · {a.obligaciones}{" "}
                    {a.obligaciones === 1 ? "obligación" : "obligaciones"}
                  </span>
                  <b>{cop(a.saldo)}</b>
                </p>
              ))
            ) : (
              <p className="pista">Sin saldos en el período seleccionado.</p>
            )}
          </section>
          <section aria-labelledby="deudores-reporte">
            <div className="reporte-lista-cabecera">
              <h3 id="deudores-reporte">Titulares con deuda</h3>
              <span role="status">
                {informe.total.titulares}{" "}
                {informe.total.titulares === 1 ? "titular" : "titulares"}
              </span>
            </div>
            {informe.titulares.length ? (
              <div className="mas-lista-recibos" aria-busy={cargando}>
                {informe.titulares.map((t) => (
                  <details
                    className="recibo-compacto reporte-movimiento"
                    key={t.id}
                  >
                    <summary>
                      <span className="reporte-identidad">
                        <b>{t.nombre}</b>
                        <small>
                          {t.obligaciones.length}{" "}
                          {t.obligaciones.length === 1
                            ? "obligación pendiente"
                            : "obligaciones pendientes"}
                        </small>
                      </span>
                      <span>
                        <strong>{cop(t.saldo)}</strong>
                        {t.vencido > 0 && (
                          <small className="estado" data-estado="Pendiente">
                            Vencido {cop(t.vencido)}
                          </small>
                        )}
                      </span>
                      <ChevronDown size={18} aria-hidden />
                    </summary>
                    <div className="reporte-detalle">
                      <h4>Obligaciones pendientes</h4>
                      {t.obligaciones.map((r, i) => (
                        <div key={i} className="cartera-obligacion">
                          <p>
                            <b>
                              {r.punto ? `Punto ${r.punto} · ` : ""}
                              {r.concepto} {r.anio}
                            </b>
                            <b>{cop(r.saldo)}</b>
                          </p>
                          <small>
                            <span
                              className="cartera-vencimiento"
                              data-vencido={r.vencimiento === "Vencidos"}
                            >
                              {r.vencimiento === "Vencidos"
                                ? "Vencida"
                                : r.vencimiento === "No vencidos"
                                  ? "No vencida"
                                  : "Sin fecha definida"}
                            </span>
                            {r.abonado > 0
                              ? ` · Abonado ${cop(r.abonado)}`
                              : ""}
                          </small>
                        </div>
                      ))}
                    </div>
                  </details>
                ))}
              </div>
            ) : (
              <div className="caja reporte-vacio">
                No hay obligaciones pendientes que coincidan con los filtros.
              </div>
            )}
            {informe.paginas > 1 && (
              <div
                className="paginacion-directorio"
                role="group"
                aria-label="Página de cartera"
              >
                <Button
                  variant="outline"
                  disabled={cargando || informe.pagina === 1}
                  onClick={() => irPagina(informe.pagina - 1)}
                >
                  Anterior
                </Button>
                <span>
                  {informe.pagina} de {informe.paginas}
                </span>
                <Button
                  variant="outline"
                  disabled={cargando || informe.pagina === informe.paginas}
                  onClick={() => irPagina(informe.pagina + 1)}
                >
                  Siguiente
                </Button>
              </div>
            )}
          </section>
        </>
      )}
      <p className="pista reporte-nota">
        Saldos actuales con abonos descontados. Fecha de referencia para el
        vencimiento anual: 31 de diciembre. Los cargos adicionales no tienen
        fecha de vencimiento definida.
      </p>
    </section>
  );
}
