"use client";

import { useEffect, useRef, useState } from "react";
import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Conexion() {
  const modal = useRef<HTMLDialogElement>(null);
  const reintentar = useRef(() => {});
  const [mensaje, informar] = useState("");
  useEffect(() => {
    const aviso = modal.current!;
    let consulta: AbortController | undefined;
    let fallos = 0;
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .catch(() => {
          document.documentElement.dataset.sinCache = "true";
        });
    }
    function desconectar() {
      consulta?.abort();
      consulta = undefined;
      if (!aviso.open) aviso.showModal();
      informar("Volveremos a intentar automáticamente.");
    }
    async function comprobar(manual = false) {
      if (consulta || document.hidden) return;
      if (manual) informar("Comprobando la conexión…");
      const control = new AbortController();
      consulta = control;
      const limite = setTimeout(() => control.abort(), 10000);
      try {
        const respuesta = await fetch("/red", {
          cache: "no-store",
          signal: control.signal,
        });
        if (
          respuesta.status !== 204 ||
          respuesta.headers.get("x-hato-red") !== "ok"
        )
          throw Error();
        if (aviso.open) {
          const referencia =
            document.querySelector<HTMLElement>("[data-reloj]")?.dataset.reloj;
          if (referencia) {
            const sesion = await fetch("/acceso/actividad", {
              method: "POST",
              signal: control.signal,
              headers: { "x-hato-sesion": referencia, "x-hato-actividad": "0" },
            });
            if (sesion.status === 401) {
              location.replace("/acceso");
              return;
            }
            if (!sesion.ok) throw Error();
          }
          if (consulta === control) aviso.close();
        }
        fallos = 0;
      } catch {
        if (consulta !== control) return;
        if (++fallos >= 2 || !navigator.onLine || aviso.open) {
          if (!aviso.open) aviso.showModal();
          informar("Aún no hay conexión. Seguiremos intentando.");
        }
      } finally {
        clearTimeout(limite);
        if (consulta === control) consulta = undefined;
      }
    }
    const revisar = () => void comprobar();
    reintentar.current = () => void comprobar(true);
    const reloj = setInterval(() => {
      if (aviso.open || fallos || document.querySelector("[data-reloj]"))
        revisar();
    }, 15000);
    window.addEventListener("offline", desconectar);
    window.addEventListener("online", revisar);
    document.addEventListener("visibilitychange", revisar);
    if (!navigator.onLine) desconectar();
    return () => {
      clearInterval(reloj);
      consulta?.abort();
      consulta = undefined;
      window.removeEventListener("offline", desconectar);
      window.removeEventListener("online", revisar);
      document.removeEventListener("visibilitychange", revisar);
      aviso.close();
    };
  }, []);
  return (
    <dialog
      id="conexion-hato"
      ref={modal}
      aria-labelledby="titulo-conexion"
      onCancel={(e) => e.preventDefault()}
      className="m-auto w-[91%] max-w-md rounded-2xl bg-white p-6 text-tinta backdrop:bg-[#073c40]"
    >
      <WifiOff aria-hidden size={36} className="mb-4 text-sea" />
      <h2 id="titulo-conexion" className="text-2xl">
        Sin conexión
      </h2>
      <p>
        Deja la aplicación abierta. Podrás continuar cuando vuelva la señal si
        tu sesión sigue activa.
      </p>
      <p className="my-4 font-bold">
        Si ya confirmaste un pago, revisa los recibos antes de repetirlo.
      </p>
      <Button className="min-h-14 w-full" onClick={() => reintentar.current()}>
        Volver a intentar
      </Button>
      <p role="status" className="mt-3 text-base">
        {mensaje}
      </p>
    </dialog>
  );
}
