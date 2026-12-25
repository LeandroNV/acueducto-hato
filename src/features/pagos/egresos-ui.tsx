"use client";

import {
  FiltrosReporte,
  TotalReporte,
  periodo,
  fechaCorta,
} from "./filtros-reporte";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { Asistente } from "@/components/asistente";
import { Button } from "@/components/ui/button";
import { cop } from "../titulares/dominio";
import { anula, cobra, type Rol } from "./dominio";
import {
  aplicarEgreso,
  categoriasEgreso,
  filtrarEgresos,
  filtrosEgresos,
  metodosEgreso,
  solicitudEgreso,
  type Egreso,
  type FiltrosEgresos,
  type SolicitudEgreso,
} from "./egresos";
import { consultarEgresos, registrarOperacionEgreso } from "./acciones-egresos";
import { fechaBogota } from "./tarifas";
import { periodoCerrado, type Cierre } from "./cierres";

function AsistenteEgreso({
  actual,
  hoy,
  cerrar,
  guardar,
}: {
  actual?: Egreso;
  hoy: string;
  cerrar: () => void;
  guardar: (
    datos: SolicitudEgreso,
  ) => Promise<{ ok: boolean; mensaje?: string }>;
}) {
  const [paso, cambiar] = useState(0);
  const [categoria, elegirCategoria] = useState<
    (typeof categoriasEgreso)[number]
  >(categoriasEgreso[0]);
  const [concepto, escribirConcepto] = useState("");
  const [beneficiario, escribirBeneficiario] = useState("");
  const [fechaPago, cambiarFecha] = useState(hoy);
  const [importe, escribirImporte] = useState("");
  const [metodo, elegirMetodo] = useState<(typeof metodosEgreso)[number]>(
    metodosEgreso[0],
  );
  const [soporte, escribirSoporte] = useState("");
  const [motivo, escribirMotivo] = useState("");
  const [ocupado, ocupar] = useState(false);
  const [error, indicarError] = useState("");
  const intento = useRef<string | undefined>(undefined);
  const activo = useRef(false);
  const pasos = actual
    ? ["Motivo", "Revisión"]
    : ["Concepto", "Pago", "Soporte", "Revisión"];
  const valor = actual?.valor ?? Number(importe);
  const validoPago =
    /^\d+$/.test(importe) &&
    Number.isSafeInteger(valor) &&
    valor > 0 &&
    valor <= 2_147_483_647 &&
    !!fechaPago &&
    fechaPago <= hoy;
  const valido = actual
    ? motivo.trim().length >= 3
    : paso === 0
      ? concepto.trim().length >= 3 && beneficiario.trim().length >= 2
      : paso === 1
        ? validoPago
        : true;
  async function continuar() {
    if (!valido || activo.current) return;
    if (paso < pasos.length - 1) {
      cambiar(paso + 1);
      return;
    }
    intento.current ??= crypto.randomUUID();
    const entrada = solicitudEgreso.safeParse(
      actual
        ? {
            tipo: "anular_egreso",
            intento: intento.current,
            egreso: actual.intento,
            motivo,
          }
        : {
            tipo: "registrar_egreso",
            intento: intento.current,
            categoria,
            concepto,
            beneficiario,
            fechaPago,
            valor,
            metodo,
            soporte,
          },
    );
    if (!entrada.success) {
      indicarError("Revisa los datos del egreso.");
      return;
    }
    activo.current = true;
    ocupar(true);
    indicarError("");
    try {
      const r = await guardar(entrada.data);
      if (r.ok) cerrar();
      else indicarError(r.mensaje ?? "No se confirmó el egreso.");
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
      nombre={actual ? "Anular egreso" : "Nuevo egreso"}
      cliente={actual?.concepto ?? "Registro de gastos"}
      pasos={pasos}
      titulos={
        actual
          ? ["Motivo de anulación", "Revisa la anulación"]
          : [
              "¿En qué se realizó el gasto?",
              "Datos del pago",
              "Referencia del soporte",
              "Revisa el egreso",
            ]
      }
      paso={paso}
      anterior={() => {
        if (!activo.current && !intento.current) cambiar(paso - 1);
      }}
      continuar={continuar}
      cerrar={() => {
        if (!activo.current) cerrar();
      }}
      invalido={!valido || ocupado}
      confirmar={
        ocupado
          ? "Guardando…"
          : actual
            ? "Confirmar anulación"
            : "Registrar egreso"
      }
      peligro={!!actual}
      resumen={
        <>
          Importe <b>{cop(Number.isFinite(valor) ? valor : 0)}</b>
        </>
      }
    >
      {actual ? (
        paso === 0 ? (
          <label className="campo">
            Motivo obligatorio
            <textarea
              rows={3}
              maxLength={500}
              value={motivo}
              onChange={(e) => escribirMotivo(e.target.value)}
            />
          </label>
        ) : (
          <div className="balance">
            <p>
              Concepto <b>{actual.concepto}</b>
            </p>
            <p>
              Importe <b>{cop(valor)}</b>
            </p>
            <p>
              Motivo <b>{motivo}</b>
            </p>
            <p className="pista">
              La anulación conserva el registro original y su auditoría.
            </p>
          </div>
        )
      ) : paso === 0 ? (
        <>
          <label className="campo">
            Categoría
            <select
              value={categoria}
              onChange={(e) =>
                elegirCategoria(e.target.value as typeof categoria)
              }
            >
              {categoriasEgreso.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="campo">
            Concepto
            <input
              value={concepto}
              maxLength={200}
              placeholder="Ej. Reparación de tubería"
              onChange={(e) => escribirConcepto(e.target.value)}
            />
          </label>
          <label className="campo">
            Beneficiario o proveedor
            <input
              value={beneficiario}
              maxLength={160}
              onChange={(e) => escribirBeneficiario(e.target.value)}
              placeholder="Nombre de quien recibió el pago"
            />
          </label>
        </>
      ) : paso === 1 ? (
        <>
          <label className="campo">
            Fecha del pago
            <input
              type="date"
              max={hoy}
              value={fechaPago}
              onChange={(e) => cambiarFecha(e.target.value)}
            />
          </label>
          <label className="campo">
            Importe pagado (COP)
            <input
              inputMode="numeric"
              value={importe}
              maxLength={10}
              onChange={(e) => escribirImporte(e.target.value)}
              placeholder="0"
            />
          </label>
          <label className="campo">
            Método de pago
            <select
              value={metodo}
              onChange={(e) => elegirMetodo(e.target.value as typeof metodo)}
            >
              {metodosEgreso.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        </>
      ) : paso === 2 ? (
        <>
          <label className="campo">
            Número o referencia (opcional)
            <input
              value={soporte}
              maxLength={200}
              placeholder="Ej. Factura 123"
              onChange={(e) => escribirSoporte(e.target.value)}
            />
          </label>
          <p className="pista">
            Anota la referencia del comprobante físico o digital, si existe.
          </p>
        </>
      ) : (
        <div className="balance">
          <p>
            Concepto <b>{concepto}</b>
          </p>
          <p>
            Categoría <b>{categoria}</b>
          </p>
          <p>
            Beneficiario <b>{beneficiario}</b>
          </p>
          <p>
            Fecha <b>{fechaCorta(fechaPago)}</b>
          </p>
          <p>
            Método <b>{metodo}</b>
          </p>
          <p>
            Soporte <b>{soporte || "Sin referencia"}</b>
          </p>
          <p>
            Total <b>{cop(valor)}</b>
          </p>
        </div>
      )}
      {error && (
        <p className="aviso" role="alert">
          {error}
        </p>
      )}
    </Asistente>
  );
}

export function GestionEgresos({
  rol,
  persistente,
  simulados,
  guardarSimulados,
  cierresDemo,
}: {
  rol: Rol;
  persistente: boolean;
  simulados: Egreso[];
  guardarSimulados: (egresos: Egreso[]) => void;
  cierresDemo: Cierre[];
}) {
  const hoy = fechaBogota(new Date());
  const [borrador, editar] = useState<FiltrosEgresos>({
    desde: hoy.slice(0, 7) + "-01",
    hasta: hoy,
    categoria: "Todas",
    estado: "Todos",
  });
  const [filtros, aplicar] = useState(borrador);
  const [pagina, cambiarPagina] = useState(1);
  const [revision, actualizar] = useState(0);
  const [remoto, cargar] =
    useState<Awaited<ReturnType<typeof consultarEgresos>>>();
  const [cargando, ocupar] = useState(persistente);
  const [error, indicarError] = useState("");
  const [editor, abrir] = useState<{ actual?: Egreso }>();
  const [mensaje, informar] = useState("");
  useEffect(() => {
    if (!persistente) return;
    let vigente = true;
    consultarEgresos({ filtros, pagina })
      .then((r) => {
        if (vigente) cargar(r);
      })
      .catch(() => {
        if (vigente) indicarError("No se pudo consultar el historial.");
      })
      .finally(() => {
        if (vigente) ocupar(false);
      });
    return () => {
      vigente = false;
    };
  }, [persistente, filtros, pagina, revision]);
  const informe = persistente
    ? remoto?.ok
      ? remoto.informe
      : undefined
    : filtrarEgresos(simulados, filtros, pagina);
  const editable =
    !persistente || (remoto?.ok && remoto.editable && !cargando && !error);
  const disponible = !persistente || (remoto?.ok && remoto.disponibles);
  function recargar() {
    indicarError("");
    if (persistente) ocupar(true);
    actualizar((n) => n + 1);
  }
  async function guardar(datos: SolicitudEgreso) {
    if (rol === "consulta")
      return { ok: false, mensaje: "Tu rol no permite esta operación." };
    if (
      !persistente &&
      periodoCerrado(
        cierresDemo,
        datos.tipo === "registrar_egreso"
          ? datos.fechaPago
          : fechaBogota(new Date()),
      )
    )
      return {
        ok: false,
        mensaje:
          "El ejercicio está cerrado. El administrador debe reabrirlo para registrar una corrección.",
      };
    const r = persistente
      ? await registrarOperacionEgreso(datos)
      : (() => {
          try {
            guardarSimulados(
              aplicarEgreso(
                simulados,
                { solicitud: datos, fecha: new Date().toISOString(), rol },
                "demo",
              ),
            );
            return { ok: true };
          } catch {
            return { ok: false, mensaje: "No se pudo registrar la operación." };
          }
        })();
    if (r.ok) {
      if (datos.tipo === "registrar_egreso") {
        const nuevoFiltro: FiltrosEgresos = {
          ...filtros,
          desde:
            datos.fechaPago < filtros.desde ? datos.fechaPago : filtros.desde,
          hasta:
            datos.fechaPago > filtros.hasta ? datos.fechaPago : filtros.hasta,
          categoria: "Todas",
          estado: "Todos",
        };
        editar(nuevoFiltro);
        aplicar(nuevoFiltro);
        cambiarPagina(1);
      }
      informar(
        datos.tipo === "registrar_egreso"
          ? "Egreso registrado."
          : "Egreso anulado.",
      );
      recargar();
    }
    return r;
  }
  const problema = error || (remoto && !remoto.ok ? remoto.mensaje : "");
  return (
    <section
      className="reporte-recaudos gestion-egresos"
      aria-labelledby="titulo-egresos"
    >
      <div className="reporte-cabecera">
        <h2 id="titulo-egresos">Egresos</h2>
        {editable && cobra(rol) && (
          <Button
            onClick={() => {
              informar("");
              abrir({});
            }}
          >
            <Plus size={20} aria-hidden />
            Nuevo egreso
          </Button>
        )}
      </div>
      {!cargando && !problema && !disponible && (
        <p className="aviso">El registro de egresos está desactivado.</p>
      )}
      {mensaje && (
        <p className="reporte-estado" role="status">
          {mensaje}
        </p>
      )}
      {informe && disponible && (
        <TotalReporte>
          <span>Egresos vigentes del período</span>
          <strong>{cop(informe.total)}</strong>
          <small>Pagos registrados con las anulaciones descontadas</small>
        </TotalReporte>
      )}
      <FiltrosReporte
        habilitado={!cargando && filtrosEgresos.safeParse(borrador).success}
        criterios={[periodo(filtros), filtros.categoria, filtros.estado]}
        cambios={JSON.stringify(borrador) !== JSON.stringify(filtros)}
        aplicar={() => {
          if (persistente) cargar(undefined);
          aplicar(borrador);
          cambiarPagina(1);
          recargar();
        }}
      >
        {" "}
        <div className="reporte-campos">
          <label className="campo">
            Desde
            <input
              type="date"
              required
              value={borrador.desde}
              max={borrador.hasta}
              onChange={(e) => editar((f) => ({ ...f, desde: e.target.value }))}
            />
          </label>
          <label className="campo">
            Hasta
            <input
              type="date"
              required
              value={borrador.hasta}
              min={borrador.desde}
              max={hoy}
              onChange={(e) => editar((f) => ({ ...f, hasta: e.target.value }))}
            />
          </label>
          <label className="campo">
            Categoría
            <select
              value={borrador.categoria}
              onChange={(e) =>
                editar((f) => ({
                  ...f,
                  categoria: e.target.value as FiltrosEgresos["categoria"],
                }))
              }
            >
              {["Todas", ...categoriasEgreso].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="campo">
            Estado
            <select
              value={borrador.estado}
              onChange={(e) =>
                editar((f) => ({
                  ...f,
                  estado: e.target.value as FiltrosEgresos["estado"],
                }))
              }
            >
              {["Todos", "Registrados", "Anulados"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <Button
          type="submit"
          disabled={cargando || !filtrosEgresos.safeParse(borrador).success}
        >
          Aplicar filtros
        </Button>
      </FiltrosReporte>
      {cargando && (
        <p className="reporte-estado" role="status">
          Consultando egresos…
        </p>
      )}
      {problema && (
        <div className="aviso" role="alert">
          {problema}{" "}
          <Button variant="outline" onClick={recargar}>
            Reintentar
          </Button>
        </div>
      )}
      {informe && disponible && (
        <>
          <section aria-labelledby="historial-egresos">
            <div className="reporte-lista-cabecera">
              <h3 id="historial-egresos">Historial de egresos</h3>
              <span role="status">
                {informe.cantidad}{" "}
                {informe.cantidad === 1 ? "egreso" : "egresos"}
              </span>
            </div>
            {informe.egresos.length ? (
              <div className="mas-lista-recibos" aria-busy={cargando}>
                {informe.egresos.map((e) => (
                  <details
                    className="recibo-compacto reporte-movimiento"
                    key={e.intento}
                  >
                    <summary>
                      <span>
                        <b>{e.concepto}</b>
                        <small>
                          {fechaCorta(e.fechaPago)} · {e.categoria}
                        </small>
                      </span>
                      <span>
                        <strong>{cop(e.valor)}</strong>
                        <small
                          className="estado"
                          data-estado={e.anulacion ? "Anulado" : "Pagado"}
                        >
                          {e.anulacion ? "Anulado" : "Registrado"}
                        </small>
                      </span>
                      <ChevronDown size={18} aria-hidden />
                    </summary>
                    <div className="reporte-detalle">
                      <h4>Detalle del egreso</h4>
                      <p>
                        Beneficiario <b>{e.beneficiario}</b>
                      </p>
                      <p>
                        Método <b>{e.metodo}</b>
                      </p>
                      <p>
                        Soporte <b>{e.soporte || "Sin referencia"}</b>
                      </p>
                      <p>
                        Registrado{" "}
                        <b>
                          {new Date(e.registrado).toLocaleString("es-CO", {
                            timeZone: "America/Bogota",
                          })}
                        </b>
                      </p>
                      <p>
                        Operador{" "}
                        <b>
                          {e.rol} · {e.actor}
                        </b>
                      </p>
                      {e.anulacion ? (
                        <div className="aviso">
                          <p>Motivo: {e.anulacion.motivo}</p>
                          <p>
                            Por {e.anulacion.rol} · {e.anulacion.actor}
                          </p>
                          <p>
                            {new Date(e.anulacion.fecha).toLocaleString(
                              "es-CO",
                              { timeZone: "America/Bogota" },
                            )}
                          </p>
                        </div>
                      ) : (
                        editable &&
                        anula(rol) && (
                          <Button
                            variant="outline"
                            onClick={() => {
                              informar("");
                              abrir({ actual: e });
                            }}
                          >
                            Anular egreso
                          </Button>
                        )
                      )}
                    </div>
                  </details>
                ))}
              </div>
            ) : (
              <div className="caja reporte-vacio">
                No hay egresos para este período.
              </div>
            )}
            {informe.paginas > 1 && (
              <div
                className="paginacion-directorio"
                role="group"
                aria-label="Página de egresos"
              >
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
        </>
      )}
      {editor && (
        <AsistenteEgreso
          actual={editor.actual}
          hoy={hoy}
          cerrar={() => abrir(undefined)}
          guardar={guardar}
        />
      )}
    </section>
  );
}
