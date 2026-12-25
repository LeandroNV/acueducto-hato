"use client";

import { useState } from "react";
import { Asistente } from "@/components/asistente";
import type { Titular } from "./dominio";
import { guardarTitular } from "./acciones-gestion";

export function AsistenteTitular({
  titular,
  cerrar,
  confirmado,
}: {
  titular?: Titular;
  cerrar: () => void;
  confirmado: () => void;
}) {
  const [paso, avanzar] = useState(0);
  const [nombre, cambiarNombre] = useState(titular?.nombre ?? "");
  const [documento, cambiarDocumento] = useState("");
  const [intento, cambiarIntento] = useState(() => crypto.randomUUID());
  const [guardando, guardar] = useState(false);
  const [error, indicarError] = useState("");
  async function continuar() {
    if (paso === 0) {
      avanzar(1);
      return;
    }
    guardar(true);
    indicarError("");
    try {
      const datos = {
        intento,
        nombre,
        ...(documento.trim() ? { documento } : {}),
      };
      const res = await guardarTitular(
        titular
          ? { ...datos, tipo: "actualizar", titular: titular.id }
          : { ...datos, tipo: "alta" },
      );
      if (res.ok) confirmado();
      else indicarError(res.mensaje);
    } catch {
      indicarError("No se confirmó el cambio. Reintenta con los mismos datos.");
    } finally {
      guardar(false);
    }
  }
  return (
    <Asistente
      nombre="Gestión de titulares"
      cliente={titular ? "Editar titular" : "Nuevo titular"}
      pasos={["Datos", "Confirmar"]}
      titulos={["Datos del titular", "Revisa los datos"]}
      paso={paso}
      anterior={() => {
        if (!guardando) avanzar(0);
      }}
      continuar={continuar}
      cerrar={() => {
        if (!guardando) cerrar();
      }}
      invalido={guardando || nombre.trim().length < 2}
      confirmar={guardando ? "Guardando…" : "Guardar titular"}
      resumen={titular ? "Editar datos del titular" : "Registrar titular"}
    >
      {paso === 0 ? (
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-2 font-bold">
            Nombre completo
            <input
              className="rounded-lg border border-slate-500 p-3 font-normal"
              value={nombre}
              maxLength={160}
              onChange={(e) => {
                cambiarNombre(e.target.value);
                cambiarIntento(crypto.randomUUID());
              }}
            />
          </label>
          <label className="flex flex-col gap-2 font-bold">
            {titular ? "Nuevo documento (opcional)" : "Documento (opcional)"}
            <input
              className="rounded-lg border border-slate-500 p-3 font-normal"
              value={documento}
              maxLength={32}
              onChange={(e) => {
                cambiarDocumento(e.target.value);
                cambiarIntento(crypto.randomUUID());
              }}
            />
          </label>
          {titular && (
            <p className="pista">
              Si dejas el documento vacío, se conservará el registrado.
            </p>
          )}
        </div>
      ) : (
        <div className="balance">
          <p>
            Nombre <b>{nombre.trim()}</b>
          </p>
          <p>
            Documento{" "}
            <b>
              {documento.trim() || (titular ? "Se conserva" : "Sin registrar")}
            </b>
          </p>
        </div>
      )}
      {error && (
        <p className="aviso mt-4" role="alert">
          {error}
        </p>
      )}
    </Asistente>
  );
}
