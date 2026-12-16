import { ArrowLeft, ArrowRight, Check, X, Droplets } from "lucide-react";
import "./asistente.css";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cop, type Titular } from "../titulares/dominio";
import {
  anula,
  calcular,
  distribuir,
  registrar,
  type Rol,
  type Recibo,
  type Metodo,
  type Destino,
} from "./dominio";
const leer = (s: string) =>
  /^\d+$/.test(s) && Number.isSafeInteger(Number(s)) ? Number(s) : 0;
export function Caja({
  cerrar,
  t,
  rol,
  recibos,
  guardar,
}: {
  cerrar: () => void;
  t: Titular;
  rol: Rol;
  recibos: Recibo[];
  guardar: (r: Recibo) => void;
}) {
  const [efectivo, dinero] = useState("");
  const [abono, abonar] = useState("");
  const [metodo, medio] = useState<Metodo>("Efectivo");
  const [destino, elegir] = useState<Destino>("Vueltas");
  const [ajustes, ajustar] = useState<string[] | null>(null);
  const [paso, avanzar] = useState(0);
  const [items, marcar] = useState<number[]>([]);
  const disponibles = t.registros
    .flatMap((r) => (r.estado === "Pendiente" ? [r] : []))
    .sort((a, b) => a.anio - b.anio || a.punto - b.punto);
  const cuotas = disponibles.filter((_, i) => items.includes(i));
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
  const total = cuotas.reduce((s, c) => s + c.valor, 0);
  const recibido = leer(efectivo);
  const objetivo = abono === "" ? Math.min(recibido, total) : leer(abono);
  const lineas = distribuir(cuotas, objetivo).map((l, i) => ({
    ...l,
    abono: ajustes ? leer(ajustes[i]) : l.abono,
  }));
  const suma = lineas.reduce((s, l) => s + l.abono, 0);
  const opcion = objetivo < total ? "Vueltas" : destino;
  const error = !recibido
    ? "Escribe el dinero recibido en pesos enteros."
    : !objetivo || objetivo > total || objetivo > recibido
      ? "El abono debe ser positivo y no superar lo recibido ni la deuda seleccionada."
      : lineas.some(
            (l, i) =>
              l.abono > l.valor || (ajustes && !/^\d+$/.test(ajustes[i])),
          )
        ? "Revisa cada cuota. Usa cero si no vas a abonarle o un valor hasta su saldo."
        : suma !== objetivo
          ? "Distribuiste " +
            cop(suma) +
            ". La suma debe ser " +
            cop(objetivo) +
            "."
          : "";
  const resumen = error ? null : calcular(lineas, recibido, objetivo, opcion);
  const pasos = ["Cuotas", "Pago", "Reparto", "Revisión"];
  const titulos = [
    "Elige las cuotas",
    "¿Cuánto recibiste?",
    "Distribuye el abono",
    "Revisa el cobro",
  ];
  const importeValido =
    recibido > 0 && objetivo > 0 && objetivo <= total && objetivo <= recibido;
  const invalido = paso === 0 ? !total : paso === 1 ? !importeValido : !!error;
  const extra = recibido - objetivo;
  const aviso =
    paso === 1 && efectivo && !importeValido ? error : paso === 2 ? error : "";
  function continuar() {
    if (invalido) return;
    if (paso < 3) {
      avanzar(paso + 1);
      return;
    }
    guardar(
      registrar(
        recibos,
        rol,
        t,
        lineas,
        metodo,
        recibido,
        objetivo,
        opcion,
        new Date(),
      ),
    );
  }
  return (
    <dialog
      ref={modal}
      className="asistente"
      aria-labelledby="nombre-cobro"
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
    >
      <div className="guia">
        <div className="identidad">
          <Droplets aria-hidden />
          <span>Cobro de prueba</span>
        </div>
        <div className="cliente" id="nombre-cobro">
          {t.nombre}
        </div>
        <button
          className="salir"
          aria-label="Cerrar asistente"
          onClick={cerrar}
        >
          <X aria-hidden />
        </button>
        <ol aria-label="Progreso del cobro">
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
        <svg
          className="paisaje"
          aria-hidden
          viewBox="0 0 280 150"
          preserveAspectRatio="none"
        >
          <circle cx="198" cy="61" r="28" fill="#ffcf79" />
          <path fill="#217773" d="M0 26Q60 12 148 76T280 46V150H0Z" />
          <path fill="#34938a" d="M0 96Q96 103 180 65T280 38V150H0Z" />
          <path fill="#103f47" d="M0 47Q80 106 160 90T280 89V150H0Z" />
          <path
            fill="#94e3d2"
            d="M145 93Q260 100 159 115T217 150H57Q-2 128 129 114T145 93"
          />
        </svg>
      </div>
      <div className="etapa">
        <div className="contenido" key={paso}>
          <h2 ref={titulo} tabIndex={-1}>
            <span className="sr-only">Paso {paso + 1} de 4. </span>
            {titulos[paso]}
          </h2>
          {paso === 0 && (
            <>
              <p className="pista">
                Puedes pagar una o varias, completas o en parte.
              </p>
              {!!t.credito && <p>Saldo a favor {cop(t.credito)}</p>}
              {disponibles.map((r, i) => (
                <label key={i} className="seleccion">
                  <input
                    type="checkbox"
                    checked={items.includes(i)}
                    onChange={(e) => {
                      marcar(
                        e.target.checked
                          ? [...items, i]
                          : items.filter((x) => x !== i),
                      );
                      ajustar(null);
                    }}
                  />
                  <span>
                    <b>Cuota {r.anio}</b>
                    <small>
                      Punto {r.punto}
                      {r.abonado ? " · Parcial" : ""}
                    </small>
                  </span>
                  <strong>{cop(r.valor)}</strong>
                </label>
              ))}
            </>
          )}
          {paso === 1 && (
            <>
              <label className="campo">
                Método de pago
                <select
                  value={metodo}
                  onChange={(e) => medio(e.target.value as Metodo)}
                >
                  {["Efectivo", "Nequi", "Transferencia"].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label className="campo">
                Dinero recibido (COP)
                <input
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="Ej. 100000"
                  value={efectivo}
                  onChange={(e) => {
                    dinero(e.target.value);
                    ajustar(null);
                  }}
                />
              </label>
              <label className="campo">
                Valor a abonar (COP)
                <input
                  inputMode="numeric"
                  placeholder={String(Math.min(recibido, total))}
                  value={abono}
                  onChange={(e) => {
                    abonar(e.target.value);
                    ajustar(null);
                  }}
                />
              </label>
              {importeValido && extra > 0 && objetivo === total ? (
                <label className="campo">
                  Excedente de {cop(extra)}
                  <select
                    aria-label="Destino del excedente"
                    value={destino}
                    onChange={(e) => elegir(e.target.value as Destino)}
                  >
                    <option>Vueltas</option>
                    <option>Saldo a favor</option>
                  </select>
                </label>
              ) : (
                <p className="pista">
                  {importeValido && extra > 0
                    ? "Vueltas " + cop(extra)
                    : "Deja el abono vacío para aplicar hasta el total seleccionado."}
                </p>
              )}
            </>
          )}
          {paso === 2 && (
            <>
              <p className="pista">
                Primero las más antiguas. Ajusta los valores si lo necesitas.
              </p>
              {lineas.map((l, i) => (
                <label className="reparto" key={i}>
                  <span>
                    Punto {l.punto} · {l.anio}
                    <small>Hasta {cop(l.valor)}</small>
                  </span>
                  <input
                    inputMode="numeric"
                    value={ajustes?.[i] ?? l.abono}
                    onChange={(e) => {
                      const a =
                        ajustes?.slice() ?? lineas.map((l) => String(l.abono));
                      a[i] = e.target.value;
                      ajustar(a);
                    }}
                  />
                </label>
              ))}
              {ajustes && (
                <button className="restaurar" onClick={() => ajustar(null)}>
                  Restablecer distribución
                </button>
              )}
            </>
          )}
          {paso === 3 && resumen && (
            <>
              <p className="pista">{metodo} · Simulación sin valor contable</p>
              <div className="detalle">
                {lineas.map((l) => (
                  <p key={l.punto + "-" + l.anio}>
                    Punto {l.punto} · {l.anio}
                    <b>{cop(l.abono)}</b>
                  </p>
                ))}
              </div>
              <div className="balance">
                <p>
                  Recibido <b>{cop(recibido)}</b>
                </p>
                <p>
                  Vueltas <b>{cop(resumen.vueltas)}</b>
                </p>
                <p>
                  Saldo a favor generado <b>{cop(resumen.credito)}</b>
                </p>
                <p>
                  Queda por pagar de la selección <b>{cop(total - objetivo)}</b>
                </p>
              </div>
            </>
          )}
          {aviso && (
            <p className="aviso" role="alert">
              {aviso}
            </p>
          )}
        </div>
        <footer>
          <div className="sumario" role="status">
            {
              [
                "Total seleccionado",
                "Total seleccionado",
                "A distribuir",
                "Abono total",
              ][paso]
            }
            <b>{cop(paso < 2 ? total : objetivo)}</b>
          </div>
          <div className="acciones">
            <button onClick={() => (paso ? avanzar(paso - 1) : cerrar())}>
              {paso > 0 && <ArrowLeft aria-hidden />}
              {paso ? "Anterior" : "Cancelar"}
            </button>
            <button disabled={invalido} onClick={continuar}>
              {paso === 3 ? "Confirmar simulación" : "Siguiente"}
              {paso !== 3 && <ArrowRight aria-hidden />}
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}

const cuando = (iso: string) =>
  new Date(iso).toLocaleString("es-CO", { timeZone: "America/Bogota" });
export function Comprobante({
  r,
  rol,
  revertir,
}: {
  r: Recibo;
  rol: Rol;
  revertir: (motivo: string) => void;
}) {
  const [motivo, escribir] = useState("");
  const [abierto, mostrar] = useState(false);
  return (
    <article className="caja">
      <h3>
        Recibo {r.numero} · {r.reverso ? "Anulado" : "Simulado"}
      </h3>
      <b>{r.nombre}</b>
      <p>
        {cuando(r.fecha)} · {r.rol} · {r.metodo}
      </p>
      {r.lineas.map((l) => (
        <p key={l.punto + "-" + l.anio}>
          Punto {l.punto} · {l.anio} · {cop(l.abono)}
        </p>
      ))}
      <p>
        Recibido {cop(r.recibido)} · Abono {cop(r.aplicado)}
      </p>
      <p>
        Vueltas {cop(r.vueltas)} · Saldo a favor {cop(r.credito)}
      </p>
      {r.reverso ? (
        <p>
          Anulado por {r.reverso.rol} el {cuando(r.reverso.fecha)}. Motivo de
          anulación: {r.reverso.motivo}
        </p>
      ) : (
        anula(rol) &&
        (abierto ? (
          <>
            <label>
              Motivo obligatorio
              <textarea
                maxLength={500}
                value={motivo}
                onChange={(e) => escribir(e.target.value)}
              />
            </label>
            <p>Se revertirán los abonos y el saldo a favor de este recibo.</p>
            <Button variant="outline" onClick={() => mostrar(false)}>
              Cancelar
            </Button>
            <Button disabled={!motivo.trim()} onClick={() => revertir(motivo)}>
              Confirmar anulación
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={() => mostrar(true)}>
            Anular recibo
          </Button>
        ))
      )}
    </article>
  );
}
