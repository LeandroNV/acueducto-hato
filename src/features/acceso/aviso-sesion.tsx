"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { salir } from "./acciones";

export function AvisoSesion({
  referencia,
  restante,
}: {
  referencia: string;
  restante: number;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const continuar = useRef(() => {});
  const [segundos, contar] = useState(0);
  const [error, fallo] = useState(false);
  useEffect(() => {
    const aviso = dialogo.current!;
    let vence = Date.now() + restante;
    let actividad = false;
    let pendiente = false;
    let activo = true;
    let ultima = 0;
    function bloquear() {
      activo = false;
      document.body.hidden = true;
      window.location.replace("/acceso");
    }
    async function comprobar(renovar: boolean) {
      if (!activo || pendiente) return;
      pendiente = true;
      ultima = Date.now();
      if (renovar) actividad = false;
      try {
        const respuesta = await fetch("/acceso/actividad", {
          method: "POST",
          headers: {
            "x-hato-sesion": referencia,
            "x-hato-actividad": renovar ? "1" : "0",
          },
          signal: AbortSignal.timeout(5000),
        });
        if (!activo) return;
        if (respuesta.status === 401) return bloquear();
        if (!respuesta.ok) throw Error();
        const datos = await respuesta.json();
        if (!activo) return;
        vence = ultima + datos.restante;
        fallo(false);
        if (vence - Date.now() > 120000) aviso.close();
      } catch {
        if (activo) {
          fallo(true);
          if (renovar) actividad = true;
        }
      } finally {
        pendiente = false;
      }
    }
    continuar.current = () => void comprobar(true);
    function revisar() {
      if (!activo) return;
      const ahora = Date.now();
      const falta = vence - ahora;
      if (falta <= 0) return bloquear();
      // El reloj sigue corriendo sin red. Evitar dos avisos superpuestos.
      if (document.querySelector("#conexion-hato[open]")) return;
      if (falta <= 120000) {
        contar(Math.ceil(falta / 1000));
        if (!aviso.open) aviso.showModal();
      }
      if ((actividad || aviso.open) && ahora - ultima >= 15000)
        void comprobar(actividad);
    }
    function marcar(evento: Event) {
      if (
        evento.isTrusted &&
        !aviso.open &&
        !document.hidden &&
        !document.querySelector("#conexion-hato[open]")
      )
        actividad = true;
    }
    function volver() {
      if (document.hidden) return;
      revisar();
      void comprobar(false);
    }
    const eventos = ["pointerdown", "keydown", "wheel", "touchmove"];
    for (const nombre of eventos) window.addEventListener(nombre, marcar, true);
    document.addEventListener("visibilitychange", volver);
    window.addEventListener("pageshow", volver);
    const reloj = setInterval(revisar, 1000);
    void comprobar(false);
    return () => {
      activo = false;
      clearInterval(reloj);
      for (const nombre of eventos)
        window.removeEventListener(nombre, marcar, true);
      document.removeEventListener("visibilitychange", volver);
      window.removeEventListener("pageshow", volver);
      aviso.close();
    };
  }, [referencia, restante]);
  return (
    <dialog
      ref={dialogo}
      data-reloj={referencia}
      aria-labelledby="aviso-sesion"
      onCancel={(e) => e.preventDefault()}
      className="m-auto w-[90%] max-w-sm rounded-2xl bg-white p-6 text-slate-900 backdrop:bg-slate-950/60"
    >
      <h2 id="aviso-sesion">Tu sesión está por terminar</h2>
      <p className="my-4">
        Por seguridad, la sesión se cerrará en{" "}
        <strong className="tabular-nums">
          {Math.floor(segundos / 60)}:{String(segundos % 60).padStart(2, "0")}
        </strong>
        . Los cambios sin guardar se perderán.
      </p>
      {error && (
        <p role="alert">
          No se pudo confirmar la conexión. Vuelve a intentarlo.
        </p>
      )}
      <Button className="w-full" onClick={() => continuar.current()}>
        Continuar sesión
      </Button>
      <form action={salir}>
        <Button type="submit" variant="outline" className="mt-3 w-full">
          Cerrar sesión
        </Button>
      </form>
    </dialog>
  );
}
