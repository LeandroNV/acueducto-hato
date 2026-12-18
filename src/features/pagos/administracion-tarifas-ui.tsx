"use client";

import { useEffect, useRef, useState } from "react";
import { Asistente } from "@/components/asistente";
import { Button } from "@/components/ui/button";
import { cop } from "../titulares/dominio";
import { tarifaAlDia } from "./tarifas";
import {
  consultarTarifasProduccion,
  registrarTarifa,
} from "./acciones-tarifas";
import {
  solicitudTarifa,
  validarNuevaTarifa,
  type TarifaRegistrada,
} from "./administracion-tarifas";

const fechaVisible = (dia: string) =>
  new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(dia + "T00:00:00Z"));

export function AdministracionTarifas({
  tarifas,
  hoy,
  editable = true,
  alRegistrar,
}: {
  tarifas: TarifaRegistrada[];
  hoy: string;
  editable?: boolean;
  alRegistrar?: () => void;
}) {
  const vigente = tarifaAlDia(tarifas, hoy);
  const historial = [...tarifas].sort((a, b) => b.desde.localeCompare(a.desde));
  const [abierto, abrir] = useState(false);
  return (
    <section className="caja tarifas" aria-labelledby="titulo-tarifas">
      <div className="tarifas-cabecera">
        <div>
          <h2 id="titulo-tarifas">Tarifas de anualidad</h2>
          <p className="pista">Vigente desde {fechaVisible(vigente.desde)}</p>
        </div>
        <strong>{cop(vigente.valor)}</strong>
      </div>
      {editable && (
        <Button onClick={() => abrir(true)}>Registrar nueva tarifa</Button>
      )}
      <details className="tarifas-historial">
        <summary>Historial de vigencias ({historial.length})</summary>
        <ul>
          {historial.map((t) => (
            <li key={t.desde}>
              <div>
                <b>{fechaVisible(t.desde)}</b>
                <small>
                  {t.desde === vigente.desde
                    ? "Vigente"
                    : t.desde > hoy
                      ? "Programada"
                      : "Histórica"}
                </small>
              </div>
              <strong>{cop(t.valor)}</strong>
              {t.actor && (
                <small className="tarifas-auditoria">
                  Registrada por {t.actor} ·{" "}
                  {t.registrada &&
                    new Date(t.registrada).toLocaleString("es-CO", {
                      timeZone: "America/Bogota",
                    })}
                </small>
              )}
            </li>
          ))}
        </ul>
      </details>
      {abierto && (
        <EditorTarifa
          tarifas={historial}
          hoy={hoy}
          cerrar={() => abrir(false)}
          alRegistrar={() => {
            abrir(false);
            alRegistrar?.();
          }}
        />
      )}
    </section>
  );
}

export function TarifasProduccion() {
  const [datos, cargar] = useState<{
    historial: TarifaRegistrada[];
    hoy: string;
    editable: boolean;
  }>();
  const [revision, actualizar] = useState(0);
  const [pendiente, ocupar] = useState(true);
  const [error, indicarError] = useState("");
  function recargar() {
    ocupar(true);
    indicarError("");
    actualizar((n) => n + 1);
  }
  useEffect(() => {
    let vigente = true;
    consultarTarifasProduccion()
      .then((r) => {
        if (!vigente) return;
        if (r.ok) cargar(r);
        else indicarError(r.mensaje);
      })
      .catch(() => {
        if (vigente)
          indicarError("No se pudo consultar el historial de tarifas.");
      })
      .finally(() => {
        if (vigente) ocupar(false);
      });
    return () => {
      vigente = false;
    };
  }, [revision]);
  return (
    <>
      {pendiente && (
        <p className="pista" role="status">
          Consultando tarifas…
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
      {datos && (
        <AdministracionTarifas
          tarifas={datos.historial}
          hoy={datos.hoy}
          editable={datos.editable && !pendiente && !error}
          alRegistrar={recargar}
        />
      )}
    </>
  );
}

function EditorTarifa({
  tarifas,
  hoy,
  cerrar,
  alRegistrar,
}: {
  tarifas: TarifaRegistrada[];
  hoy: string;
  cerrar: () => void;
  alRegistrar: () => void;
}) {
  const ultima = tarifas[0];
  const siguienteDia = new Date(ultima.desde + "T00:00:00Z");
  siguienteDia.setUTCDate(siguienteDia.getUTCDate() + 1);
  const minimo = [hoy, siguienteDia.toISOString().slice(0, 10)].sort().at(-1)!;
  const [desde, cambiarFecha] = useState(minimo);
  const [importe, cambiarImporte] = useState("");
  const [paso, cambiarPaso] = useState(0);
  const [ocupado, ocupar] = useState(false);
  const [error, indicarError] = useState("");
  const intento = useRef<string | undefined>(undefined);
  const enviando = useRef(false);
  const valor = Number(importe);
  const entrada = {
    desde,
    valor,
    anterior: { desde: ultima.desde, valor: ultima.valor },
  };
  const formato = solicitudTarifa.omit({ intento: true }).safeParse(entrada);
  const problema = formato.success
    ? validarNuevaTarifa(tarifas, entrada, hoy)
    : "Introduce un importe entero y una fecha válida.";
  const invalido = !/^\d+$/.test(importe) || !!problema;
  async function continuar() {
    if (invalido || enviando.current) return;
    if (paso === 0) {
      cambiarPaso(1);
      return;
    }
    intento.current ??= crypto.randomUUID();
    enviando.current = true;
    ocupar(true);
    indicarError("");
    try {
      const resultado = await registrarTarifa({
        ...entrada,
        intento: intento.current,
      });
      if (resultado.ok) alRegistrar();
      else indicarError(resultado.mensaje);
    } catch {
      indicarError("No se confirmó la tarifa. Reintenta desde este paso.");
    } finally {
      enviando.current = false;
      ocupar(false);
    }
  }
  return (
    <Asistente
      nombre="Nueva tarifa"
      cliente="Anualidad por punto"
      pasos={["Vigencia", "Revisión"]}
      titulos={["Define la nueva tarifa", "Confirma el cambio"]}
      paso={paso}
      anterior={() => {
        if (!enviando.current) {
          cambiarPaso(0);
          indicarError("");
        }
      }}
      continuar={continuar}
      cerrar={() => {
        if (!enviando.current) cerrar();
      }}
      invalido={invalido || ocupado}
      confirmar={ocupado ? "Guardando…" : "Registrar tarifa"}
      resumen={
        <>
          Nueva anualidad <b>{cop(Number.isFinite(valor) ? valor : 0)}</b>
        </>
      }
    >
      {paso === 0 ? (
        <>
          <p className="pista">Última tarifa registrada: {cop(ultima.valor)}</p>
          <label className="campo">
            Nuevo valor (COP)
            <input
              inputMode="numeric"
              value={importe}
              onChange={(e) => {
                cambiarImporte(e.target.value);
                intento.current = undefined;
              }}
            />
          </label>
          <label className="campo">
            Fecha de vigencia
            <input
              type="date"
              min={minimo}
              value={desde}
              onChange={(e) => {
                cambiarFecha(e.target.value);
                intento.current = undefined;
              }}
            />
          </label>
          {importe && problema && <p className="pista">{problema}</p>}
        </>
      ) : (
        <>
          <div className="balance">
            <p>
              Última tarifa <b>{cop(ultima.valor)}</b>
            </p>
            <p>
              Nueva anualidad <b>{cop(valor)}</b>
            </p>
            <p>
              En vigor desde <b>{fechaVisible(desde)}</b>
            </p>
          </div>
          <p className="pista">
            Las cuotas anuales abiertas adoptarán el nuevo valor desde esa
            fecha, conservando los abonos. Las cuotas liquidadas, matrículas y
            otros cargos conservan su importe.
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="aviso">
          {error}
        </p>
      )}
    </Asistente>
  );
}
