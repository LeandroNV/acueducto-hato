"use client";

import { Asistente } from "@/components/asistente";
import { cop, type Titular, type Registro } from "../titulares/dominio";
import { crearCargo, anularCargo } from "./acciones-cargos";
import { matricula } from "./cargos";
import { useRef, useState } from "react";

export function AsistenteCargo({
  titular,
  cerrar,
  actual,
}: {
  titular: Titular;
  cerrar: () => void;
  actual?: Registro;
}) {
  const [paso, cambiar] = useState(0);
  const [tipo, tipoCargo] = useState<"matricula" | "otro">("otro");
  const [punto, asignarPunto] = useState(0);
  const [concepto, escribir] = useState("");
  const [importe, escribirImporte] = useState("");
  const [motivo, escribirMotivo] = useState("");
  const [ocupado, ocupar] = useState(false);
  const [error, indicarError] = useState("");
  const enviando = useRef(false);
  const intento = useRef<string | undefined>(undefined);
  const valor =
    actual && "valor" in actual
      ? actual.valor
      : tipo === "matricula"
        ? matricula
        : Number(importe);
  const invalido = actual
    ? !motivo.trim()
    : tipo === "matricula"
      ? !punto
      : concepto.trim().length < 3 ||
        !/^\d+$/.test(importe) ||
        !Number.isSafeInteger(valor) ||
        valor < 1 ||
        valor > 2_147_483_647;
  const nombre =
    actual?.concepto ?? (tipo === "matricula" ? "Matrícula" : concepto);
  async function continuar() {
    if (invalido || enviando.current) return;
    if (paso === 0) {
      cambiar(1);
      return;
    }
    intento.current ??= crypto.randomUUID();
    enviando.current = true;
    ocupar(true);
    indicarError("");
    try {
      const r = actual
        ? await anularCargo({
            intento: intento.current,
            cargo: actual.cargoId,
            motivo,
          })
        : await crearCargo({
            intento: intento.current,
            titular: titular.id,
            tipo,
            punto,
            concepto,
            valor,
          });
      if (r.ok) cerrar();
      else indicarError(r.mensaje);
    } catch {
      indicarError("No se confirmó la operación. Reintenta desde este paso.");
    } finally {
      enviando.current = false;
      ocupar(false);
    }
  }
  return (
    <Asistente
      nombre={actual ? "Anular cargo" : "Nuevo cargo"}
      cliente={titular.nombre}
      pasos={[actual ? "Motivo" : "Cargo", "Revisión"]}
      titulos={[
        actual ? "Motivo de anulación" : "Selecciona el concepto",
        "Revisa la operación",
      ]}
      paso={paso}
      anterior={() => {
        if (!enviando.current) cambiar(0);
      }}
      continuar={continuar}
      cerrar={() => {
        if (!enviando.current) cerrar();
      }}
      invalido={invalido || ocupado}
      confirmar={
        ocupado ? "Guardando…" : actual ? "Confirmar anulación" : "Crear cargo"
      }
      peligro={!!actual}
      resumen={
        <>
          Importe <b>{cop(Number.isFinite(valor) ? valor : 0)}</b>
        </>
      }
    >
      {paso === 0 && actual ? (
        <>
          <p className="pista">{nombre}</p>
          <label className="campo">
            Motivo obligatorio
            <textarea
              rows={3}
              maxLength={500}
              value={motivo}
              onChange={(e) => escribirMotivo(e.target.value)}
            />
          </label>
        </>
      ) : paso === 0 ? (
        <>
          <label className="campo">
            Tipo de cargo
            <select
              value={tipo}
              onChange={(e) => {
                tipoCargo(e.target.value as typeof tipo);
                asignarPunto(0);
              }}
            >
              <option value="otro">Otro cargo o multa</option>
              <option value="matricula">Matrícula</option>
            </select>
          </label>
          <label className="campo">
            Punto
            <select
              value={punto}
              onChange={(e) => asignarPunto(Number(e.target.value))}
            >
              <option value={0}>
                {tipo === "matricula"
                  ? "Seleccionar punto"
                  : "A nombre del titular"}
              </option>
              {Array.from({ length: titular.puntos }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  Punto {i + 1}
                </option>
              ))}
            </select>
          </label>
          {tipo === "otro" ? (
            <>
              <label className="campo">
                Concepto o motivo
                <input
                  maxLength={160}
                  value={concepto}
                  onChange={(e) => escribir(e.target.value)}
                />
              </label>
              <label className="campo">
                Valor (COP)
                <input
                  inputMode="numeric"
                  value={importe}
                  onChange={(e) => escribirImporte(e.target.value)}
                />
              </label>
            </>
          ) : (
            <p>
              Importe de matrícula {cop(matricula)}. Selecciona el punto al que
              corresponde la obligación.
            </p>
          )}
        </>
      ) : (
        <>
          <div className="balance">
            <p>
              Concepto <b>{nombre}</b>
            </p>
            <p>
              Importe <b>{cop(valor)}</b>
            </p>
            <p>
              {actual ? "Motivo" : "Asociado a"}{" "}
              <b>{actual ? motivo : punto ? "Punto " + punto : "Titular"}</b>
            </p>
          </div>
          <p className="pista">
            {actual
              ? "El cargo quedará anulado si no tiene abonos activos."
              : "El cargo aparecerá en la cartera y se podrá abonar desde Cobrar."}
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
