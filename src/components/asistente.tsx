import { ArrowLeft, ArrowRight, Check, X, Droplets } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Paisaje } from "./paisaje";
import "./asistente.css";
export function Asistente({
  nombre,
  cliente,
  pasos,
  titulos,
  paso,
  anterior,
  continuar,
  cerrar,
  invalido,
  confirmar,
  peligro,
  resumen,
  children,
}: {
  nombre: string;
  cliente: string;
  pasos: string[];
  titulos: string[];
  paso: number;
  anterior: () => void;
  continuar: () => void;
  cerrar: () => void;
  invalido: boolean;
  confirmar: string;
  peligro?: boolean;
  resumen: ReactNode;
  children: ReactNode;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const d = modal.current!;
    d.showModal();
    const vp = window.visualViewport;
    function medir() {
      if (vp && vp.scale === 1) {
        d.style.setProperty("--alto", vp.height + "px");
        d.style.setProperty("--inicio", vp.offsetTop + "px");
      }
    }
    medir();
    vp?.addEventListener("resize", medir);
    vp?.addEventListener("scroll", medir);
    return () => {
      vp?.removeEventListener("resize", medir);
      vp?.removeEventListener("scroll", medir);
      d.close();
    };
  }, []);
  useEffect(() => {
    titulo.current?.focus({ preventScroll: true });
    modal.current?.querySelector(".contenido")?.scrollTo(0, 0);
  }, [paso]);
  return (
    <dialog
      ref={modal}
      className={"asistente " + (peligro ? "reversion" : "")}
      aria-labelledby="nombre-asistente"
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
    >
      <div className="guia">
        <div className="identidad">
          <Droplets aria-hidden />
          <span>{nombre}</span>
        </div>
        <div className="cliente" id="nombre-asistente">
          {cliente}
        </div>
        <button
          className="salir"
          aria-label="Cerrar asistente"
          onClick={cerrar}
        >
          <X aria-hidden />
        </button>
        <ol aria-label="Progreso">
          {pasos.map((p, i) => (
            <li
              key={p}
              aria-current={paso === i ? "step" : undefined}
              className={i < paso ? "listo" : ""}
            >
              <span>
                {i < paso ? <Check size={18} aria-label="Completado" /> : i + 1}
              </span>
              {p}
            </li>
          ))}
        </ol>
        <Paisaje />{" "}
      </div>
      <div className="etapa">
        <div className="contenido" key={paso}>
          <h2 ref={titulo} tabIndex={-1}>
            <span className="sr-only">
              Paso {paso + 1} de {pasos.length}.{" "}
            </span>
            {titulos[paso]}
          </h2>
          {children}{" "}
        </div>
        <footer>
          <div className="sumario" role="status">
            {resumen}{" "}
          </div>
          <div className="acciones">
            <button onClick={() => (paso ? anterior() : cerrar())}>
              {paso > 0 && <ArrowLeft aria-hidden />}
              {paso ? "Anterior" : "Cancelar"}
            </button>
            <button disabled={invalido} onClick={continuar}>
              {paso === pasos.length - 1 ? confirmar : "Siguiente"}
              {paso !== pasos.length - 1 && <ArrowRight aria-hidden />}
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
