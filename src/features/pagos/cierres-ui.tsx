"use client";
import { periodo as periodoCorto } from "./filtros-reporte";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import { Asistente } from "@/components/asistente";
import { Button } from "@/components/ui/button";
import { cop } from "../titulares/dominio";
import type { Recibo, Rol } from "./dominio";
import type { Egreso } from "./egresos";
import { proyectarBalance, type AperturaCaja } from "./balance-financiero";
import {
  aplicarEventoCierre,
  mismoPeriodo,
  periodoCierre,
  puedeCerrar,
  puedeReabrir,
  rangoCierre,
  resumirCierre,
  solicitudCierre,
  solicitudReapertura,
  tipoCierre,
  tipoReapertura,
  validarCierre,
  validarReapertura,
  type Cierre,
  type PeriodoCierre,
  type ResumenCierre,
  type SolicitudCierre,
  type SolicitudReapertura,
} from "./cierres";
import {
  consultarCierres,
  reabrirCierre,
  registrarCierre,
} from "./acciones-cierres";
import { descargarReporte } from "./descargar-reporte";
import { fechaBogota } from "./tarifas";

function Desglose({ resumen }: { resumen: ResumenCierre }) {
  return (
    <div className="balance">
      <p>
        Saldo de inicio <b>{cop(resumen.saldoInicial)}</b>
      </p>
      <p>
        Recaudos netos{" "}
        <b>
          {cop(resumen.totales.recaudos - resumen.totales.anulacionesRecaudo)}
        </b>
      </p>
      <p>
        Egresos netos{" "}
        <b>
          {cop(resumen.totales.egresos - resumen.totales.anulacionesEgreso)}
        </b>
      </p>
      <p>
        Resultado <b>{cop(resumen.totales.neto)}</b>
      </p>
      <p>
        Saldo al cierre <b>{cop(resumen.saldoFinal)}</b>
      </p>
    </div>
  );
}

function AsistenteCierre({
  periodo,
  resumen,
  revision,
  actual,
  cerrar,
  guardar,
}: {
  periodo: PeriodoCierre;
  resumen: ResumenCierre;
  revision: number;
  actual?: Cierre;
  cerrar: () => void;
  guardar: (
    solicitud: SolicitudCierre | SolicitudReapertura,
  ) => Promise<{ ok: boolean; mensaje?: string }>;
}) {
  const [paso, cambiar] = useState(0);
  const [texto, escribir] = useState("");
  const [ocupado, ocupar] = useState(false);
  const [error, indicarError] = useState("");
  const activo = useRef(false);
  const intento = useRef<string | undefined>(undefined);
  async function continuar() {
    if (texto.trim().length < 3 || activo.current) return;
    if (!paso) {
      cambiar(1);
      return;
    }
    intento.current ??= crypto.randomUUID();
    const entrada = actual
      ? solicitudReapertura.safeParse({
          intento: intento.current,
          cierre: actual.solicitud.intento,
          motivo: texto,
          revision,
        })
      : solicitudCierre.safeParse({
          intento: intento.current,
          periodo,
          revision,
          referencia: texto,
          resumen,
        });
    if (!entrada.success) {
      indicarError("Revisa los datos de la operación.");
      return;
    }
    activo.current = true;
    ocupar(true);
    indicarError("");
    try {
      const r = await guardar(entrada.data);
      if (r.ok) cerrar();
      else indicarError(r.mensaje ?? "No se confirmó la operación.");
    } catch {
      indicarError(
        "No se confirmó la operación. Reintenta desde este mismo paso.",
      );
    } finally {
      activo.current = false;
      ocupar(false);
    }
  }
  return (
    <Asistente
      nombre={actual ? "Reabrir ejercicio" : "Cierre contable"}
      cliente={`Ejercicio ${periodo.periodo}`}
      pasos={[actual ? "Motivo" : "Conciliación", "Revisión"]}
      titulos={
        actual
          ? ["Motivo de reapertura", "Confirma la reapertura"]
          : ["Referencia de conciliación", "Confirma el cierre anual"]
      }
      paso={paso}
      anterior={() => {
        if (!activo.current && !intento.current) cambiar(0);
      }}
      continuar={continuar}
      cerrar={() => {
        if (!activo.current) cerrar();
      }}
      invalido={texto.trim().length < 3 || ocupado}
      confirmar={
        ocupado
          ? "Guardando…"
          : actual
            ? "Confirmar reapertura"
            : "Confirmar cierre"
      }
      peligro={!!actual}
      resumen={
        <>
          Saldo al cierre <b>{cop(resumen.saldoFinal)}</b>
        </>
      }
    >
      {!paso ? (
        <>
          <p className="pista">
            {actual
              ? "Indica qué se necesita corregir. El cierre anterior permanecerá en el historial."
              : "Registra el documento o acta con el que verificaste los ingresos, egresos y el saldo anual."}
          </p>
          <label className="campo">
            {actual ? "Motivo obligatorio" : "Referencia obligatoria"}
            <textarea
              rows={3}
              value={texto}
              maxLength={actual ? 500 : 300}
              onChange={(e) => escribir(e.target.value)}
            />
          </label>
        </>
      ) : (
        <>
          <Desglose resumen={resumen} />
          <p className="pista">
            {actual ? "Motivo" : "Referencia"} {texto}
          </p>
          <p className="pista">
            {actual
              ? "Se permitirán correcciones en este ejercicio y deberás cerrarlo de nuevo."
              : "Los movimientos con fecha de este ejercicio quedarán protegidos hasta que el administrador lo reabra."}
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

type Consulta = Extract<
  Awaited<ReturnType<typeof consultarCierres>>,
  { ok: true }
>;
export function CierresAnuales({
  rol,
  persistente,
  recibos,
  egresos,
  aperturaDemo,
  cierresDemo,
  guardarDemo,
}: {
  rol: Rol;
  persistente: boolean;
  recibos: Recibo[];
  egresos: Egreso[];
  aperturaDemo?: AperturaCaja;
  cierresDemo: Cierre[];
  guardarDemo: (cierres: Cierre[]) => void;
}) {
  const hoy = fechaBogota(new Date());
  const [borrador, editar] = useState(hoy.slice(0, 4));
  const [periodo, aplicar] = useState<PeriodoCierre>({ periodo: borrador });
  const [remoto, cargar] = useState<Consulta>();
  const [cargando, ocupar] = useState(persistente);
  const [revision, actualizar] = useState(0);
  const [error, indicarError] = useState("");
  const [editor, abrir] = useState<"cerrar" | "reabrir">();
  const [mensaje, informar] = useState("");
  const [exportando, exportar] = useState(false);
  useEffect(() => {
    if (!persistente) return;
    let vigente = true;
    consultarCierres(periodo)
      .then((r) => {
        if (!vigente) return;
        if (r.ok) cargar(r);
        else indicarError(r.mensaje);
      })
      .catch(() => {
        if (vigente) indicarError("No se pudo consultar el cierre.");
      })
      .finally(() => {
        if (vigente) ocupar(false);
      });
    return () => {
      vigente = false;
    };
  }, [persistente, periodo, revision]);
  const informe = persistente
    ? remoto
    : (() => {
        const cerrado = cierresDemo.find(
          (c) => !c.reapertura && mismoPeriodo(c.solicitud.periodo, periodo),
        );
        const problema = cerrado
          ? null
          : validarCierre(periodo, aperturaDemo, cierresDemo, hoy);
        const rango = rangoCierre(periodo, aperturaDemo);
        const resumen =
          cerrado?.resumen ??
          (!problema
            ? resumirCierre(
                proyectarBalance(recibos, egresos, rango, {}, aperturaDemo),
                rango,
              )
            : undefined);
        const problemaReapertura = cerrado
          ? validarReapertura(cierresDemo, cerrado.solicitud.intento)
          : null;
        const ultima = cierresDemo.reduce(
          (n, c) => Math.max(n, c.revision, c.reapertura?.revision ?? 0),
          0,
        );
        return {
          revision: ultima,
          registros: cierresDemo
            .filter((c) => mismoPeriodo(c.solicitud.periodo, periodo))
            .reverse(),
          resumen,
          cerrado,
          problema,
          problemaReapertura,
          puedeCerrar: puedeCerrar(rol) && !cerrado && !problema,
          puedeReabrir: puedeReabrir(rol) && !!cerrado && !problemaReapertura,
        };
      })();
  function recargar() {
    indicarError("");
    if (persistente) ocupar(true);
    actualizar((n) => n + 1);
  }
  async function guardar(solicitud: SolicitudCierre | SolicitudReapertura) {
    const cerrando = "periodo" in solicitud;
    const r = persistente
      ? cerrando
        ? await registrarCierre(solicitud)
        : await reabrirCierre(solicitud)
      : (() => {
          try {
            if (cerrando) {
              if (rol !== "admin" && rol !== "contador")
                return {
                  ok: false,
                  mensaje: "Tu rol no permite cerrar ejercicios.",
                };
              guardarDemo(
                aplicarEventoCierre(
                  cierresDemo,
                  {
                    tipo: tipoCierre,
                    solicitud,
                    fecha: new Date().toISOString(),
                    rol,
                    resumen: solicitud.resumen,
                  },
                  "demo",
                  solicitud.revision + 1,
                  aperturaDemo,
                ),
              );
            } else {
              if (rol !== "admin")
                return {
                  ok: false,
                  mensaje: "Solo el administrador puede reabrir ejercicios.",
                };
              guardarDemo(
                aplicarEventoCierre(
                  cierresDemo,
                  {
                    tipo: tipoReapertura,
                    solicitud,
                    fecha: new Date().toISOString(),
                    rol,
                  },
                  "demo",
                  solicitud.revision + 1,
                  aperturaDemo,
                ),
              );
            }
            return { ok: true };
          } catch {
            return { ok: false, mensaje: "No se pudo registrar la operación." };
          }
        })();
    if (r.ok) {
      informar(cerrando ? "Ejercicio cerrado." : "Ejercicio reabierto.");
      recargar();
    }
    return r;
  }
  async function descargar() {
    exportar(true);
    indicarError("");
    try {
      await descargarReporte(
        "/reportes/cierre",
        periodo,
        `cierre-${periodo.periodo}.xlsx`,
      );
    } catch {
      indicarError("No se pudo descargar el cierre.");
    } finally {
      exportar(false);
    }
  }
  const valido =
    periodoCierre.safeParse({ periodo: borrador }).success &&
    borrador <= hoy.slice(0, 4);
  const cambios = borrador !== periodo.periodo;
  return (
    <section className="reporte-recaudos" aria-labelledby="titulo-cierres">
      <form
        className="caja reporte-filtros cierre-filtro"
        onSubmit={(e) => {
          e.preventDefault();
          if (valido && !cargando) {
            if (persistente && borrador !== periodo.periodo) cargar(undefined);
            aplicar({ periodo: borrador });
            informar("");
            recargar();
          }
        }}
      >
        <label className="campo">
          Ejercicio anual
          <input
            type="number"
            min="1900"
            max={hoy.slice(0, 4)}
            value={borrador}
            onChange={(e) => editar(e.target.value)}
            inputMode="numeric"
            required
          />
        </label>
        <Button type="submit" disabled={!valido || cargando}>
          Consultar ejercicio
        </Button>
      </form>
      {cargando && (
        <p className="reporte-estado" role="status">
          Consultando cierre…
        </p>
      )}
      {mensaje && (
        <p className="reporte-estado" role="status">
          {mensaje}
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
      {informe && !cargando && (
        <>
          <div className="caja cierre-estado">
            <div className="reporte-lista-cabecera">
              <h3>Ejercicio {periodo.periodo}</h3>
              <span
                className="estado"
                data-estado={informe.cerrado ? "Pagado" : "Pendiente"}
              >
                {informe.cerrado ? "Cerrado" : "Abierto"}
              </span>
            </div>
            {informe.problema && <p>{informe.problema}</p>}
            {informe.resumen && (
              <>
                <p className="cierre-rango">{periodoCorto(informe.resumen)}</p>
                <Desglose resumen={informe.resumen} />
                <p>
                  {informe.resumen.cantidad}{" "}
                  {informe.resumen.cantidad === 1
                    ? "movimiento"
                    : "movimientos"}
                </p>
              </>
            )}
            {!error && !cambios && (
              <div className="reporte-acciones">
                {informe.puedeCerrar && (
                  <Button
                    onClick={() => {
                      informar("");
                      abrir("cerrar");
                    }}
                  >
                    Cerrar ejercicio
                  </Button>
                )}
                {informe.puedeReabrir && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      informar("");
                      abrir("reabrir");
                    }}
                  >
                    Reabrir ejercicio
                  </Button>
                )}
                {informe.cerrado && persistente && (
                  <Button
                    variant="outline"
                    disabled={exportando}
                    onClick={descargar}
                  >
                    <Download size={18} aria-hidden />
                    {exportando ? "Generando…" : "Exportar cierre"}
                  </Button>
                )}
              </div>
            )}
            {rol === "admin" && informe.problemaReapertura && (
              <p className="pista">{informe.problemaReapertura}</p>
            )}
          </div>
          {informe.registros.length > 0 && (
            <section aria-labelledby="historial-cierres">
              <div className="reporte-lista-cabecera">
                <h3 id="historial-cierres">Historial del ejercicio</h3>
                <span>
                  {informe.registros.length}{" "}
                  {informe.registros.length === 1 ? "cierre" : "cierres"}
                </span>
              </div>
              <div className="mas-lista-recibos">
                {informe.registros.map((c) => (
                  <details
                    className="recibo-compacto reporte-movimiento"
                    key={c.solicitud.intento}
                  >
                    <summary>
                      <span>
                        <b>Cierre {c.solicitud.periodo.periodo}</b>
                        <small>
                          {fechaBogota(new Date(c.fecha))} · {c.rol}
                        </small>
                      </span>
                      <span>
                        <strong>{cop(c.resumen.saldoFinal)}</strong>
                        <small
                          className="estado"
                          data-estado={c.reapertura ? "Pendiente" : "Pagado"}
                        >
                          {c.reapertura ? "Reabierto" : "Cerrado"}
                        </small>
                      </span>
                      <ChevronDown size={18} aria-hidden />
                    </summary>
                    <div className="reporte-detalle">
                      <h4>Totales confirmados</h4>
                      <Desglose resumen={c.resumen} />
                      <p>
                        Referencia <b>{c.solicitud.referencia}</b>
                      </p>
                      <p>
                        Operador <b>{c.actor}</b>
                      </p>
                      <p>
                        Revisión <b>{c.revision}</b>
                      </p>
                      {c.reapertura && (
                        <div className="aviso">
                          <b>Motivo de reapertura</b>
                          <p>{c.reapertura.motivo}</p>
                          <p>
                            {fechaBogota(new Date(c.reapertura.fecha))} ·{" "}
                            {c.reapertura.actor}
                          </p>
                        </div>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      {editor && informe?.resumen && (
        <AsistenteCierre
          periodo={periodo}
          resumen={informe.resumen}
          revision={informe.revision}
          actual={editor === "reabrir" ? informe.cerrado : undefined}
          cerrar={() => abrir(undefined)}
          guardar={guardar}
        />
      )}
    </section>
  );
}
