"use client";

import { FiltrosReporte, TotalReporte, periodo } from "./filtros-reporte";
import { useEffect, useState } from "react";
import { Download, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cop } from "../titulares/dominio";
import type { Recibo } from "./dominio";
import { consultarReporteRecaudos } from "./acciones-reportes";
import { descargarReporte } from "./descargar-reporte";
import {
  filtrosMes,
  filtrosRecaudos,
  metodos,
  tipos,
  proyectarRecaudos,
  paginaRecaudos,
  type FiltrosRecaudos,
  type PaginaRecaudos,
} from "./reporte-recaudos";

const fechaLocal = new Intl.DateTimeFormat("es-CO", {
  timeZone: "America/Bogota",
  dateStyle: "medium",
  timeStyle: "short",
});

export function ReporteRecaudos({
  recibos,
  persistente,
}: {
  recibos: Recibo[];
  persistente: boolean;
}) {
  const [borrador, editar] = useState(filtrosMes);
  const [filtros, aplicar] = useState<FiltrosRecaudos>(borrador);
  const [pagina, cambiarPagina] = useState(1);
  const [revision, actualizar] = useState(0);
  const [remoto, cargar] = useState<PaginaRecaudos>();
  const [cargando, ocupar] = useState(persistente);
  const [error, indicarError] = useState("");
  const [exportando, exportar] = useState(false);
  const [errorExportacion, indicarErrorExportacion] = useState("");
  const valido = filtrosRecaudos.safeParse(borrador).success;
  const cambios = JSON.stringify(borrador) !== JSON.stringify(filtros);
  useEffect(() => {
    if (!persistente) return;
    let vigente = true;
    consultarReporteRecaudos({ filtros, pagina })
      .then((r) => {
        if (!vigente) return;
        if (r.ok) cargar(r.reporte);
        else indicarError(r.mensaje);
      })
      .catch(() => {
        if (vigente) indicarError("No se pudo consultar el reporte.");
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
    : paginaRecaudos(proyectarRecaudos(recibos, filtros), pagina);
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
    exportar(true);
    indicarErrorExportacion("");
    try {
      await descargarReporte(
        "/reportes/recaudos",
        filtros,
        `recaudos-${filtros.desde}-${filtros.hasta}.xlsx`,
      );
    } catch {
      indicarErrorExportacion(
        "No se pudo descargar el archivo. Inténtalo de nuevo.",
      );
    } finally {
      exportar(false);
    }
  }
  const t = informe?.totales;
  return (
    <section className="reporte-recaudos" aria-labelledby="titulo-reporte">
      {t && (
        <TotalReporte>
          <span>Movimiento neto del período</span>
          <strong>{cop(t.neto)}</strong>
          <small>
            {t.cobros} {t.cobros === 1 ? "cobro" : "cobros"} · {t.anulaciones}{" "}
            {t.anulaciones === 1 ? "anulación" : "anulaciones"}
          </small>
        </TotalReporte>
      )}
      <FiltrosReporte
        habilitado={valido && !cargando}
        criterios={[periodo(filtros), filtros.metodo, filtros.tipo]}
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
        <div className="reporte-campos">
          <label className="campo">
            Desde
            <input
              type="date"
              required
              value={borrador.desde}
              max={borrador.hasta || undefined}
              onChange={(e) => editar((f) => ({ ...f, desde: e.target.value }))}
            />
          </label>
          <label className="campo">
            Hasta
            <input
              type="date"
              required
              value={borrador.hasta}
              min={borrador.desde || undefined}
              onChange={(e) => editar((f) => ({ ...f, hasta: e.target.value }))}
            />
          </label>
          <label className="campo">
            Método de pago
            <select
              value={borrador.metodo}
              onChange={(e) =>
                editar((f) => ({
                  ...f,
                  metodo: e.target.value as FiltrosRecaudos["metodo"],
                }))
              }
            >
              {metodos.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label className="campo">
            Movimiento
            <select
              value={borrador.tipo}
              onChange={(e) =>
                editar((f) => ({
                  ...f,
                  tipo: e.target.value as FiltrosRecaudos["tipo"],
                }))
              }
            >
              {tipos.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        </div>
        <Button type="submit" disabled={!valido || cargando}>
          Aplicar filtros
        </Button>
        {!valido && <p className="pista">Revisa las fechas del período.</p>}
      </FiltrosReporte>
      {errorExportacion && (
        <p role="alert" className="aviso">
          {errorExportacion}
        </p>
      )}
      {cargando && (
        <p className="reporte-estado" role="status">
          Consultando movimientos…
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
      {t && (
        <>
          <div className="reporte-metricas">
            <div>
              <span>Recaudado después de vueltas</span>
              <strong>{cop(t.recaudado)}</strong>
            </div>
            <div>
              <span>Anulaciones contables</span>
              <strong>{cop(t.revertido)}</strong>
            </div>
            <div>
              <span>Abonos netos</span>
              <strong>{cop(t.aplicado)}</strong>
            </div>
            <div>
              <span>Variación del saldo a favor</span>
              <strong>{cop(t.credito)}</strong>
            </div>
          </div>
          <section className="caja reporte-medios">
            <h3>Por medio de pago</h3>
            {informe.porMetodo.map((m) => (
              <p key={m.metodo}>
                <span>{m.metodo}</span>
                <b>{cop(m.neto)}</b>
              </p>
            ))}
          </section>
          <section aria-labelledby="titulo-movimientos">
            <div className="reporte-lista-cabecera">
              <h3 id="titulo-movimientos">Movimientos del período</h3>
              <span role="status">
                {informe.resultados}{" "}
                {informe.resultados === 1 ? "movimiento" : "movimientos"}
              </span>
            </div>
            {informe.movimientos.length ? (
              <div className="mas-lista-recibos" aria-busy={cargando}>
                {informe.movimientos.map((m) => (
                  <details
                    className="recibo-compacto reporte-movimiento"
                    key={`${m.numero}-${m.tipo}`}
                  >
                    <summary>
                      <span className="reporte-identidad">
                        <b>{m.titular}</b>
                        <small>Recibo {m.numero}</small>
                        <small>{fechaLocal.format(new Date(m.fecha))}</small>
                      </span>
                      <span>
                        <small>Neto</small>
                        <strong>{cop(m.neto)}</strong>
                        {m.usado !== 0 && (
                          <small>Saldo a favor: {cop(Math.abs(m.usado))}</small>
                        )}
                        <small
                          className="estado"
                          data-estado={
                            m.tipo === "Anulación" ? "Anulado" : "Pagado"
                          }
                        >
                          {m.tipo}
                        </small>
                      </span>
                      <ChevronDown size={18} aria-hidden />
                    </summary>
                    <div className="reporte-detalle">
                      <h4>Detalle del movimiento</h4>
                      <p>
                        {m.metodo} · {m.rol}
                      </p>
                      {m.operador && (
                        <p className="pista">Operador {m.operador}</p>
                      )}
                      <p>
                        Recibido <b>{cop(m.recibido)}</b>
                      </p>
                      <p>
                        Vueltas <b>{cop(m.vueltas)}</b>
                      </p>
                      <p>
                        Abonado <b>{cop(m.aplicado)}</b>
                      </p>
                      <p>
                        {m.usado ? "Saldo usado" : "Saldo generado"}{" "}
                        <b>{cop(m.usado || m.credito)}</b>
                      </p>
                      {m.motivo && (
                        <p className="pista">Motivo de anulación: {m.motivo}</p>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            ) : (
              <div className="caja reporte-vacio">
                No hay movimientos para el período seleccionado.
              </div>
            )}
            {informe.paginas > 1 && (
              <div
                className="paginacion-directorio"
                role="group"
                aria-label="Página de movimientos"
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
        Libro operativo desde la puesta en funcionamiento · Zona horaria de
        Bogotá. Las anulaciones se reflejan en su fecha de registro. Una
        anulación contable no acredita una devolución de dinero.
      </p>
    </section>
  );
}
