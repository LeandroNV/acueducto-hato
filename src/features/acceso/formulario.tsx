"use client";
import { useActionState, useState } from "react";
import { entrar } from "./acciones";
import { Button } from "@/components/ui/button";
export function Formulario({ porUsuario = false }: { porUsuario?: boolean }) {
  const [mensaje, accion, pendiente] = useActionState(entrar, "");
  const [identificador, cambiar] = useState("");
  return (
    <form className="caja" action={accion}>
      <label>
        {porUsuario ? "Nombre de usuario" : "Correo electrónico"}
        <input
          required
          name={porUsuario ? "usuario" : "email"}
          type={porUsuario ? "text" : "email"}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={porUsuario ? 32 : 254}
          value={identificador}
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
