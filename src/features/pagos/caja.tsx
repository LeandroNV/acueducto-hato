import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cop, type Titular } from "../titulares/dominio";
import {
  anula,
  calcular,
  distribuir,
  registrar,
  type Cuota,
  type Rol,
  type Recibo,
  type Metodo,
  type Destino,
} from "./dominio";
const leer = (s: string) =>
  /^\d+$/.test(s) && Number.isSafeInteger(Number(s)) ? Number(s) : 0;
export function Caja({
  cuotas,
  t,
  rol,
  recibos,
  guardar,
}: {
  cuotas: Cuota[];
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
  const [revisar, revision] = useState(false);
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
  return (
    <section className="caja">
      <h2>{revisar ? "Revisar abono" : "Calculadora de abonos"}</h2>
      {!revisar ? (
        <>
          <label>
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
          <label>
            Dinero recibido (COP)
            <input
              inputMode="numeric"
              placeholder="Ej. 100000"
              value={efectivo}
              onChange={(e) => {
                dinero(e.target.value);
                ajustar(null);
              }}
            />
          </label>
          <label>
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
          <p>
            Déjalo vacío para aplicar hasta el total seleccionado. Si necesitas
            dar vueltas, escribe cuánto quiere abonar.
          </p>
          {recibido > objetivo && objetivo === total && (
            <label>
              Destino del excedente
              <select
                value={destino}
                onChange={(e) => elegir(e.target.value as Destino)}
              >
                <option>Vueltas</option>
                <option>Saldo a favor</option>
              </select>
            </label>
          )}
          <h3>Distribución del abono</h3>
          <p>
            Primero se cubren las cuotas más antiguas. Puedes cambiar los
            valores.
          </p>
          {lineas.map((l, i) => (
            <label key={i}>
              Punto {l.punto} · {l.anio} · hasta {cop(l.valor)}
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
            <Button variant="outline" onClick={() => ajustar(null)}>
              Restablecer distribución
            </Button>
          )}
        </>
      ) : (
        <>
          <b>
            {t.nombre} · {metodo}
          </b>
          {lineas.map((l) => (
            <p key={l.punto + "-" + l.anio}>
              Punto {l.punto} · {l.anio} · {cop(l.abono)}
            </p>
          ))}
        </>
      )}
      <div aria-live="polite">
        {resumen ? (
          <div className="balance">
            <p>
              Recibido <b>{cop(recibido)}</b>
            </p>
            <p>
              Abono <b>{cop(objetivo)}</b>
            </p>
            <p>
              Vueltas <b>{cop(resumen.vueltas)}</b>
            </p>
            <p>
              Saldo a favor generado <b>{cop(resumen.credito)}</b>
            </p>
            <p>
              Pendiente de la selección <b>{cop(total - objetivo)}</b>
            </p>
          </div>
        ) : (
          <p>{error}</p>
        )}
      </div>
      {revisar ? (
        <>
          <Button variant="outline" onClick={() => revision(false)}>
            Editar
          </Button>
          <Button
            disabled={!!error}
            onClick={() =>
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
              )
            }
          >
            Confirmar simulación
          </Button>
        </>
      ) : (
        <Button disabled={!!error} onClick={() => revision(true)}>
          Revisar abono
        </Button>
      )}
    </section>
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
