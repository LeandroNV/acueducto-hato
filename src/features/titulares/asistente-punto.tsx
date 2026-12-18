"use client";

import { useEffect, useState, useTransition } from "react";
import { Asistente } from "@/components/asistente";
import type { Titular } from "./dominio";
import { cop, pendiente } from "./dominio";
import { matricula } from "../pagos/cargos";
import { guardarTitular } from "./acciones-gestion";
import { consultarDirectorioProduccion } from "./acciones-produccion";
import type { ResumenTitular } from "./directorio-produccion";

type Operacion = "agregar_punto" | "retirar_punto" | "traspasar_punto";

export function AsistentePunto({
  titular,
  cerrar,
  confirmado,
}: {
  titular: Titular;
  cerrar: () => void;
  confirmado: () => void;
}) {
  const [paso, avanzar] = useState(0);
  const [tipo, asignarTipo] = useState<Operacion>("agregar_punto");
  const [punto, elegirPunto] = useState("");
  const [motivo, escribirMotivo] = useState("");
  const [busqueda, buscar] = useState("");
  const [resultados, cargarResultados] = useState<ResumenTitular[]>([]);
  const [destino, elegirDestino] = useState<ResumenTitular>();
  const [consultando, consultar] = useState(false);
  const [transicion, iniciarTransicion] = useTransition();
  const actualizando = consultando || transicion;
  const [errorBusqueda, indicarErrorBusqueda] = useState("");
  const [intento, asignarIntento] = useState(() => crypto.randomUUID());
  const [guardando, guardar] = useState(false);
  const [error, indicarError] = useState("");
  const activos =
    titular.periodosPuntos?.filter(
      (p) => p.id && p.hasta === undefined && !p.traspasado,
    ) ?? [];
  const seleccionado = activos.find((p) => p.id === punto);
  const deuda = pendiente(
    titular.registros.filter((r) => r.punto === seleccionado?.punto),
  );
  const alta = tipo === "agregar_punto";
  const traslado = tipo === "traspasar_punto";
  const nombre = alta
    ? "Agregar punto"
    : traslado
      ? "Traspasar punto"
      : "Retirar punto";
  const anio = Number(
    new Intl.DateTimeFormat("es-CO", {
      timeZone: "America/Bogota",
      year: "numeric",
    }).format(new Date()),
  );
  useEffect(() => {
    if (paso !== 1 || !traslado || busqueda.trim().length < 2) return;
    let vigente = true;
    const timer = setTimeout(async () => {
      try {
        const r = await consultarDirectorioProduccion({
          busqueda,
          filtro: "Todos",
        });
        if (!vigente) return;
        iniciarTransicion(() => {
          if (r.ok)
            cargarResultados(
              r.pagina.titulares.filter((t) => t.id !== titular.id),
            );
          else indicarErrorBusqueda(r.mensaje);
          consultar(false);
        });
      } catch {
        if (vigente) {
          indicarErrorBusqueda("No se pudo consultar. Intenta nuevamente.");
          consultar(false);
        }
      }
    }, 250);
    return () => {
      vigente = false;
      clearTimeout(timer);
    };
  }, [busqueda, paso, traslado, titular.id]);

  function cambiarTipo(valor: Operacion) {
    asignarTipo(valor);
    elegirPunto(activos[0]?.id ?? "");
    elegirDestino(undefined);
    escribirMotivo("");
    asignarIntento(crypto.randomUUID());
  }
  const ultimoPaso = traslado ? 3 : 2;
  async function continuar() {
    if (paso !== ultimoPaso) {
      avanzar(paso + 1);
      return;
    }
    guardar(true);
    indicarError("");
    const base = { intento, titular: titular.id };
    const datos = alta
      ? { ...base, tipo }
      : traslado
        ? { ...base, tipo, punto, destino: destino!.id, motivo }
        : { ...base, tipo, punto, motivo };
    try {
      const r = await guardarTitular(datos);
      if (r.ok) confirmado();
      else indicarError(r.mensaje);
    } catch {
      indicarError("No se confirmó el cambio. Reintenta con los mismos datos.");
    } finally {
      guardar(false);
    }
  }
  const invalido =
    guardando ||
    (paso === 0 && !alta && !seleccionado) ||
    (paso === 1 && traslado && !destino) ||
    (paso === 1 && !alta && !traslado && !motivo.trim()) ||
    (paso === 2 && traslado && !motivo.trim());
  return (
    <Asistente
      nombre="Gestión de puntos"
      cliente={titular.nombre}
      pasos={
        traslado
          ? ["Operación", "Destino", "Motivo", "Confirmar"]
          : ["Operación", "Detalles", "Confirmar"]
      }
      titulos={[
        "¿Qué deseas hacer?",
        alta
          ? "Nueva matrícula"
          : traslado
            ? "Nuevo titular"
            : "Motivo del retiro",
        ...(traslado ? ["Motivo del traspaso"] : []),
        "Revisa el cambio",
      ]}
      paso={paso}
      anterior={() => {
        if (!guardando) avanzar(paso - 1);
      }}
      continuar={continuar}
      cerrar={() => {
        if (!guardando) cerrar();
      }}
      invalido={invalido}
      confirmar={guardando ? "Guardando…" : nombre}
      peligro={tipo === "retirar_punto"}
      resumen={
        alta ? (
          <>
            Matrícula <b>{cop(matricula)}</b>
          </>
        ) : (
          <>
            Saldo del punto <b>{cop(deuda)}</b>
          </>
        )
      }
    >
      {paso === 0 && (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-2 font-bold">
            Operación
            <select
              className="w-full min-w-0 rounded-lg border border-slate-500 p-3 font-normal"
              value={tipo}
              onChange={(e) => cambiarTipo(e.target.value as Operacion)}
            >
              <option value="agregar_punto">Agregar punto</option>
              <option value="retirar_punto" disabled={!activos.length}>
                Retirar punto
              </option>
              <option value="traspasar_punto" disabled={!activos.length}>
                Traspasar punto
              </option>
            </select>
          </label>
          {!alta && (
            <label className="flex flex-col gap-2 font-bold">
              Punto activo
              <select
                className="w-full min-w-0 rounded-lg border border-slate-500 p-3 font-normal"
                value={punto}
                onChange={(e) => {
                  elegirPunto(e.target.value);
                  asignarIntento(crypto.randomUUID());
                }}
              >
                {activos.map((p) => (
                  <option key={p.id} value={p.id}>
                    Punto {p.punto}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      {paso === 1 && alta && (
        <div className="balance">
          <p>
            Matrícula <b>{cop(matricula)}</b>
          </p>
          <p>
            Primera anualidad <b>{anio + 1}</b>
          </p>
        </div>
      )}
      {paso === 1 && traslado && (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-2 font-bold">
            Buscar por nombre o cédula
            <input
              className="w-full min-w-0 rounded-lg border border-slate-500 p-3 font-normal"
              value={busqueda}
              maxLength={160}
              onChange={(e) => {
                buscar(e.target.value);
                elegirDestino(undefined);
                if (e.target.value.trim().length < 2) cargarResultados([]);
                indicarErrorBusqueda("");
                consultar(e.target.value.trim().length >= 2);
                asignarIntento(crypto.randomUUID());
              }}
            />
          </label>
          <label className="flex flex-col gap-2 font-bold">
            Titular de destino
            <select
              className="w-full min-w-0 rounded-lg border border-slate-500 p-3 font-normal"
              disabled={actualizando || !!errorBusqueda || !resultados.length}
              value={destino?.id ?? ""}
              onChange={(e) => {
                elegirDestino(resultados.find((t) => t.id === e.target.value));
                asignarIntento(crypto.randomUUID());
              }}
            >
              <option value="">
                {actualizando ? "Consultando…" : "Selecciona un titular"}
              </option>
              {resultados.map((t) => (
                <option value={t.id} key={t.id}>
                  {t.nombre}
                </option>
              ))}
            </select>
          </label>
          {errorBusqueda && (
            <p className="aviso" role="alert">
              {errorBusqueda}
            </p>
          )}
          {!actualizando &&
            busqueda.trim().length >= 2 &&
            !resultados.length &&
            !errorBusqueda && (
              <p className="pista">Sin coincidencias. Prueba otro nombre.</p>
            )}
        </div>
      )}
      {paso === 1 && !alta && !traslado && (
        <>
          <p className="pista">
            Se conservan las obligaciones hasta {anio}. No se generarán
            anualidades posteriores.
          </p>
          <label className="flex flex-col gap-2 font-bold mt-3">
            Motivo
            <textarea
              className="w-full min-w-0 rounded-lg border border-slate-500 p-3 font-normal"
              rows={2}
              maxLength={500}
              value={motivo}
              onChange={(e) => {
                escribirMotivo(e.target.value);
                asignarIntento(crypto.randomUUID());
              }}
            />
          </label>
        </>
      )}
      {paso === 2 && traslado && (
        <>
          <p className="pista">El nuevo titular asume la deuda del punto.</p>
          <label className="flex flex-col gap-2 font-bold mt-3">
            Motivo del traspaso
            <textarea
              className="w-full min-w-0 rounded-lg border border-slate-500 p-3 font-normal"
              rows={2}
              maxLength={500}
              value={motivo}
              onChange={(e) => {
                escribirMotivo(e.target.value);
                asignarIntento(crypto.randomUUID());
              }}
            />
          </label>
        </>
      )}
      {paso === ultimoPaso && (
        <div className="flex flex-col gap-3">
          <div className="balance">
            <p>
              Operación <b>{nombre}</b>
            </p>
            {alta ? (
              <p>
                Primera anualidad <b>{anio + 1}</b>
              </p>
            ) : (
              <p>
                Punto <b>{seleccionado?.punto}</b>
              </p>
            )}
            {traslado && (
              <p>
                Nuevo titular <b>{destino?.nombre}</b>
              </p>
            )}
          </div>
        </div>
      )}
      {error && (
        <p className="aviso mt-3" role="alert">
          {error}
        </p>
      )}
    </Asistente>
  );
}
