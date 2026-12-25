"use client";
import {
  FiltrosReporte,
  TotalReporte,
  periodo,
  fechaCorta,
} from "./filtros-reporte";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Asistente } from "@/components/asistente";
import { cop } from "../titulares/dominio";
import type { Recibo, Rol } from "./dominio";
import type { Egreso } from "./egresos";
import { consultarBalance, registrarAperturaCaja } from "./acciones-reportes";
import { descargarReporte } from "./descargar-reporte";
import {
  filtrosBalance,
  periodoBalance,
  proyectarBalance,
  paginaBalance,
  solicitudAperturaCaja,
  type AperturaCaja,
  type FiltrosBalance,
  type SolicitudAperturaCaja,
  type PaginaBalance,
} from "./balance-financiero";
import { fechaBogota } from "./tarifas";

function AsistenteApertura({
  cerrar,
  guardar,
}: {
  cerrar: () => void;
  guardar: (
    solicitud: SolicitudAperturaCaja,
  ) => Promise<{ ok: boolean; mensaje?: string }>;
}) {
  const [paso, cambiar] = useState(0);
  const [limite] = useState(() =>
    fechaBogota(new Date(Date.now() - 86_400_000)),
  );
  const [corte, fecha] = useState("");
  const [importe, escribir] = useState("");
  const [referencia, anotar] = useState("");
  const [ocupado, ocupar] = useState(false);
  const [error, indicarError] = useState("");
  const activo = useRef(false);
  const intento = useRef<string | undefined>(undefined);
  const saldo = Number(importe);
  const valido =
    /^\d+$/.test(importe) &&
    Number.isSafeInteger(saldo) &&
    saldo >= 0 &&
    saldo <= 2_147_483_647 &&
    !!corte &&
    corte <= limite &&
    referencia.trim().length >= 3;
  async function continuar() {
    if (!valido || activo.current) return;
    if (paso === 0) {
      cambiar(1);
      return;
    }
    intento.current ??= crypto.randomUUID();
    const entrada = solicitudAperturaCaja.safeParse({
      intento: intento.current,
      corte,
      saldo,
      referencia,
    });
    if (!entrada.success) {
      indicarError("Revisa el saldo y la fecha de corte.");
      return;
    }
    activo.current = true;
    ocupar(true);
    indicarError("");
    try {
      const r = await guardar(entrada.data);
      if (r.ok) cerrar();
      else indicarError(r.mensaje ?? "No se confirmó la apertura.");
    } catch {
      indicarError(
        "No se confirmó la apertura. Reintenta desde este mismo paso.",
      );
    } finally {
      activo.current = false;
      ocupar(false);
    }
  }
  return (
    <Asistente
      nombre="Apertura de caja"
      cliente="Saldo inicial"
      pasos={["Datos", "Revisión"]}
      titulos={["Saldo al cierre de la fecha de corte", "Confirma la apertura"]}
      paso={paso}
      anterior={() => {
        if (!activo.current && !intento.current) cambiar(0);
      }}
      continuar={continuar}
      cerrar={() => {
        if (!activo.current) cerrar();
      }}
      invalido={!valido || ocupado}
      confirmar={ocupado ? "Guardando…" : "Registrar apertura"}
      resumen={
        <>
          Saldo inicial <b>{cop(Number.isFinite(saldo) ? saldo : 0)}</b>
        </>
      }
    >
      {paso === 0 ? (
        <>
          <label className="campo">
            Fecha de corte
            <input
              type="date"
              max={limite}
              value={corte}
              onChange={(e) => fecha(e.target.value)}
            />
          </label>
          <label className="campo">
            Saldo total (COP)
            <input
              inputMode="numeric"
              value={importe}
              maxLength={10}
              placeholder="0"
              onChange={(e) => escribir(e.target.value)}
            />
          </label>
          <label className="campo">
            Referencia de conciliación
            <input
              value={referencia}
              maxLength={300}
              placeholder="Ej. Acta o arqueo de caja"
              onChange={(e) => anotar(e.target.value)}
            />
          </label>
        </>
      ) : (
        <>
          <div className="balance">
            <p>
              Fecha de corte <b>{corte}</b>
            </p>
            <p>
              Saldo al cierre <b>{cop(saldo)}</b>
            </p>
            <p>
              Referencia <b>{referencia}</b>
            </p>
          </div>
          <p className="pista">
            El saldo debe incluir todos los movimientos hasta el cierre de esta
            fecha. Se agregarán los movimientos posteriores. La apertura quedará
            registrada de forma permanente.
          </p>
        </>
      )}
      {error && (
        <p className="aviso" role="alert">
          {error}
        </p>
      )}
    </Asistente>
  );
}

export function BalanceFinanciero({
  recibos,
  egresos,
  persistente,
  rol,
  aperturaDemo,
  guardarAperturaDemo,
}: {
  recibos: Recibo[];
  egresos: Egreso[];
  persistente: boolean;
  rol: Rol;
  aperturaDemo?: AperturaCaja;
  guardarAperturaDemo: (apertura: AperturaCaja) => void;
}) {
  const hoy = fechaBogota(new Date());
  const [borrador, editar] = useState(() => periodoBalance(hoy));
  const [filtros, aplicar] = useState<FiltrosBalance>(borrador);
  const [pagina, cambiarPagina] = useState(1);
  const [revision, actualizar] = useState(0);
  const [remoto, cargar] = useState<PaginaBalance>();
  const [puedeAbrir, habilitar] = useState(false);
  const [cargando, ocupar] = useState(persistente);
  const [error, indicarError] = useState("");
  const [exportando, exportar] = useState(false);
  const [errorExportacion, indicarErrorExportacion] = useState("");
  const [editor, abrir] = useState(false);
  const valido =
    filtrosBalance.safeParse(borrador).success && borrador.hasta <= hoy;
  const cambios =
    borrador.desde !== filtros.desde || borrador.hasta !== filtros.hasta;
  useEffect(() => {
    if (!persistente) return;
    let vigente = true;
    consultarBalance({ filtros, pagina })
      .then((r) => {
        if (!vigente) return;
        if (r.ok) {
          cargar(r.reporte);
          habilitar(r.puedeAbrir);
        } else indicarError(r.mensaje);
      })
      .catch(() => {
        if (vigente) indicarError("No se pudo consultar el balance.");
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
    : paginaBalance(
        proyectarBalance(recibos, egresos, filtros, {}, aperturaDemo),
        pagina,
      );
  function recargar() {
    indicarError("");
    indicarErrorExportacion("");
    if (persistente) ocupar(true);
    actualizar((n) => n + 1);
  }
  async function guardar(solicitud: SolicitudAperturaCaja) {
    if (rol !== "admin")
      return {
        ok: false,
        mensaje: "Solo el administrador puede registrar la apertura.",
      };
    if (persistente) {
      const r = await registrarAperturaCaja(solicitud);
      if (r.ok) recargar();
      return r;
    }
    if (aperturaDemo)
      return { ok: false, mensaje: "La apertura ya fue registrada." };
    guardarAperturaDemo({
      ...solicitud,
      actor: "demo",
      registrada: new Date().toISOString(),
    });
    return { ok: true };
  }
  async function descargar() {
    exportar(true);
    indicarErrorExportacion("");
    try {
      await descargarReporte(
        "/reportes/balance",
        filtros,
        `balance-${filtros.desde}-${filtros.hasta}.xlsx`,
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
  const editable =
    rol === "admin" &&
    !cargando &&
    !error &&
    (persistente ? puedeAbrir : !aperturaDemo);
  return (
    <section className="reporte-recaudos" aria-labelledby="titulo-balance">
      {informe && (
        <TotalReporte>
          <span>
            {informe.saldoFinal === null
              ? "Resultado del período"
              : "Saldo disponible según el libro"}
          </span>
          <strong>{cop(informe.saldoFinal ?? informe.totales.neto)}</strong>

          {informe.saldoFinal !== null && (
            <small>Resultado del período {cop(informe.totales.neto)}</small>
          )}
        </TotalReporte>
      )}
      <FiltrosReporte
        habilitado={valido && !cargando}
        criterios={[periodo(filtros)]}
        cambios={cambios}
        aplicar={() => {
          if (persistente) cargar(undefined);
          aplicar(borrador);
          cambiarPagina(1);
          recargar();
        }}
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
              max={borrador.hasta}
              value={borrador.desde}
              onChange={(e) => editar((f) => ({ ...f, desde: e.target.value }))}
            />
          </label>
          <label className="campo">
            Hasta
            <input
              type="date"
              required
              min={borrador.desde}
              max={hoy}
              value={borrador.hasta}
              onChange={(e) => editar((f) => ({ ...f, hasta: e.target.value }))}
            />
          </label>
        </div>
        <Button type="submit" disabled={!valido || cargando}>
          Aplicar período
        </Button>
      </FiltrosReporte>
      {errorExportacion && (
        <p className="aviso" role="alert">
          {errorExportacion}
        </p>
      )}
      {informe && !informe.apertura && (
        <div className="caja balance-apertura">
          <div>
            <h3>Apertura de caja pendiente</h3>
            <p>
              Registra el saldo total al cierre de una fecha de corte para
              calcular el saldo disponible.
            </p>
          </div>
          {editable && (
            <Button onClick={() => abrir(true)}>Registrar saldo inicial</Button>
          )}
        </div>
      )}
      {informe?.apertura && (
        <details className="caja balance-apertura">
          <summary>
            <b>Apertura de caja</b> <span>{cop(informe.apertura.saldo)}</span>
            <ChevronDown size={18} aria-hidden />
          </summary>
          <div className="reporte-detalle">
            <p>
              Fecha de corte <b>{fechaCorta(informe.apertura.corte)}</b>
            </p>
            <p>
              Referencia <b>{informe.apertura.referencia}</b>
            </p>
            <p>
              Registrado por <b>{informe.apertura.actor}</b>
            </p>
            <p>
              Registro{" "}
              <b>{fechaBogota(new Date(informe.apertura.registrada))}</b>
            </p>
          </div>
        </details>
      )}
      {cargando && (
        <p className="reporte-estado" role="status">
          Consultando balance…
        </p>
      )}
      {error && (
        <div className="aviso" role="alert">
          {error}{" "}
          <Button variant="outline" onClick={recargar}>
            Reintentar
          </Button>
        </div>
      )}
      {informe && t && (
        <>
          {informe.apertura && (
            <section className="caja reporte-medios">
              <h3>Saldos del período</h3>
              <p>
                Saldo al inicio{" "}
                <b>
                  {informe.saldoInicialPeriodo === null
                    ? "No determinado"
                    : cop(informe.saldoInicialPeriodo)}
                </b>
              </p>
              <p>
                Saldo al cierre{" "}
                <b>
                  {informe.saldoFinal === null
                    ? "No determinado"
                    : cop(informe.saldoFinal)}
                </b>
              </p>
              {informe.saldoInicialPeriodo === null && (
                <small>
                  El inicio del período es anterior o igual a la fecha de corte.
                </small>
              )}
            </section>
          )}
          <div className="reporte-metricas">
            <div>
              <span>Recaudos netos</span>
              <strong>{cop(t.recaudos - t.anulacionesRecaudo)}</strong>
            </div>
            <div>
              <span>Egresos netos</span>
              <strong>{cop(t.egresos - t.anulacionesEgreso)}</strong>
            </div>
            <div>
              <span>Anulaciones de recaudos</span>
              <strong>{cop(t.anulacionesRecaudo)}</strong>
            </div>
            <div>
              <span>Anulaciones de egresos</span>
              <strong>{cop(t.anulacionesEgreso)}</strong>
            </div>
          </div>
          <section className="caja reporte-medios">
            <h3>Movimiento por medio de pago</h3>
            {informe.porMetodo.map((m) => (
              <p key={m.metodo}>
                <span>{m.metodo}</span>
                <b>{cop(m.neto)}</b>
              </p>
            ))}
          </section>
          {informe.porCategoria.length > 0 && (
            <section className="caja reporte-medios">
              <h3>Egresos netos por categoría</h3>
              {informe.porCategoria.map((c) => (
                <p key={c.categoria}>
                  <span>{c.categoria}</span>
                  <b>{cop(-c.neto)}</b>
                </p>
              ))}
            </section>
          )}
          <section aria-labelledby="movimientos-balance">
            <div className="reporte-lista-cabecera">
              <h3 id="movimientos-balance">Movimientos del período</h3>
              <span>
                {informe.cantidad}{" "}
                {informe.cantidad === 1 ? "movimiento" : "movimientos"}
              </span>
            </div>
            {informe.movimientos.length ? (
              <div className="mas-lista-recibos" aria-busy={cargando}>
                {informe.movimientos.map((m) => (
                  <details
                    className="recibo-compacto reporte-movimiento"
                    key={`${m.id}-${m.tipo}`}
                  >
                    <summary>
                      <span>
                        <b>{m.concepto}</b>
                        <small>
                          {m.dia} · {m.metodo}
                        </small>
                      </span>
                      <span>
                        <strong
                          className={m.valor < 0 ? "balance-negativo" : ""}
                        >
                          {m.valor > 0 ? "+" : ""}
                          {cop(m.valor)}
                        </strong>
                        <small>{m.tipo}</small>
                      </span>
                      <ChevronDown size={18} aria-hidden />
                    </summary>
                    <div className="reporte-detalle">
                      <h4>Detalle contable</h4>
                      <p>
                        Referencia <b>{m.id}</b>
                      </p>
                      {m.categoria && (
                        <p>
                          Categoría <b>{m.categoria}</b>
                        </p>
                      )}
                      <p>
                        Fecha de registro{" "}
                        <b>{fechaBogota(new Date(m.registrado))}</b>
                      </p>
                      {m.actor && (
                        <p>
                          Operador <b>{m.actor}</b>
                        </p>
                      )}
                      {m.motivo && (
                        <p>
                          Motivo <b>{m.motivo}</b>
                        </p>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            ) : (
              <div className="caja reporte-vacio">
                No hay movimientos para este período.
              </div>
            )}
            {informe.paginas > 1 && (
              <div className="paginacion-directorio">
                <Button
                  variant="outline"
                  disabled={cargando || informe.pagina === 1}
                  onClick={() => {
                    if (persistente) ocupar(true);
                    cambiarPagina(informe.pagina - 1);
                  }}
                >
                  Anterior
                </Button>
                <span>
                  {informe.pagina} de {informe.paginas}
                </span>
                <Button
                  variant="outline"
                  disabled={cargando || informe.pagina === informe.paginas}
                  onClick={() => {
                    if (persistente) ocupar(true);
                    cambiarPagina(informe.pagina + 1);
                  }}
                >
                  Siguiente
                </Button>
              </div>
            )}
          </section>
          <p className="pista reporte-nota">
            Las anulaciones se contabilizan como devoluciones en su fecha de
            registro. El saldo disponible se calcula con los movimientos
            posteriores al corte de apertura.
          </p>
        </>
      )}
      {editor && (
        <AsistenteApertura cerrar={() => abrir(false)} guardar={guardar} />
      )}
    </section>
  );
}
