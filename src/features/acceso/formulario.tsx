"use client";
import { useActionState, useState } from "react";
import { entrar } from "./acciones";
import { Button } from "@/components/ui/button";
export function Formulario() {
  const [mensaje, accion, pendiente] = useActionState(entrar, "");
  const [correo, cambiar] = useState("");
  return (
    <form className="caja" action={accion}>
      <label>
        Correo electrónico
        <input
          required
          name="email"
          type="email"
          autoComplete="username"
          value={correo}
          onChange={(e) => cambiar(e.target.value)}
        />
      </label>
      <label>
        Contraseña
        <input
          required
          name="password"
          type="password"
          autoComplete="current-password"
        />
      </label>
      {mensaje && <p role="alert">{mensaje}</p>}
      <Button type="submit" disabled={pendiente}>
        {pendiente ? "Ingresando…" : "Iniciar sesión"}
      </Button>
    </form>
  );
}
