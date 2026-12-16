import { Asistente } from "@/components/asistente";
import { useState } from "react";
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
    <Asistente
      nombre="Cobro de prueba"
      cliente={t.nombre}
      pasos={pasos}
      titulos={titulos}
      paso={paso}
      anterior={() => avanzar(paso - 1)}
      continuar={continuar}
      cerrar={cerrar}
      invalido={invalido}
      confirmar="Confirmar simulación"
      resumen={
        <>
          {" "}
          {
            [
              "Total seleccionado",
              "Total seleccionado",
              "A distribuir",
              "Abono total",
            ][paso]
          }
          <b>{cop(paso < 2 ? total : objetivo)}</b>
        </>
      }
    >
      {" "}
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
    </Asistente>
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
  const [paso, cambiar] = useState<number | null>(null);
  function cerrar() {
    cambiar(null);
    escribir("");
  }
  return (
    <article className="caja recibo">
      <div className="recibo-top">
        <h3>Recibo {r.numero}</h3>
        <span className="estado" data-estado={r.reverso ? "Anulado" : "Pagado"}>
          {r.reverso ? "Anulado" : "Simulado"}
        </span>
      </div>
      <div>
        <b>{r.nombre}</b>
        <small>
          {cuando(r.fecha)} · {r.rol} · {r.metodo}
        </small>
      </div>
      <div className="recibo-top">
        Abono <strong>{cop(r.aplicado)}</strong>
      </div>
      <details>
        <summary>Ver distribución y vueltas</summary>
        <div className="detalle">
          {r.lineas.map((l) => (
            <p key={l.punto + "-" + l.anio}>
              Punto {l.punto} · {l.anio}
              <b>{cop(l.abono)}</b>
            </p>
          ))}
        </div>
        <div className="balance">
          <p>
            Recibido<b>{cop(r.recibido)}</b>
          </p>
          <p>
            Vueltas<b>{cop(r.vueltas)}</b>
          </p>
          <p>
            Saldo a favor<b>{cop(r.credito)}</b>
          </p>
        </div>
      </details>
      {r.reverso ? (
        <p className="motivo">
          Anulado por {r.reverso.rol} el {cuando(r.reverso.fecha)}. Motivo de
          anulación: {r.reverso.motivo}
        </p>
      ) : (
        anula(rol) && (
          <>
            <Button variant="outline" onClick={() => cambiar(0)}>
              Anular recibo
            </Button>
            {paso !== null && (
              <Asistente
                peligro
                nombre="Anulación de prueba"
                cliente={r.nombre}
                pasos={["Motivo", "Revisión"]}
                titulos={["¿Por qué lo anulas?", "Confirma la anulación"]}
                paso={paso}
                anterior={() => cambiar(0)}
                continuar={() => (paso === 0 ? cambiar(1) : revertir(motivo))}
                cerrar={cerrar}
                invalido={!motivo.trim()}
                confirmar="Confirmar anulación"
                resumen={
                  <>
                    Abono a revertir <b>{cop(r.aplicado)}</b>
                  </>
                }
              >
                <p className="pista">
                  Recibo {r.numero} · {r.metodo}
                </p>
                {paso === 0 ? (
                  <label className="campo">
                    Motivo obligatorio
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={motivo}
                      onChange={(e) => escribir(e.target.value)}
                    />
                  </label>
                ) : (
                  <>
                    <p className="motivo">
                      <b>Motivo</b>
                      <br />
                      {motivo}
                    </p>
                    <div className="detalle">
                      {r.lineas.map((l) => (
                        <p key={l.punto + "-" + l.anio}>
                          Punto {l.punto} · {l.anio}
                          <b>{cop(l.abono)}</b>
                        </p>
                      ))}
                    </div>
                  </>
                )}
                <p className="pista">
                  Las cuotas volverán a quedar pendientes por el importe
                  abonado.
                  {r.credito > 0 &&
                    " Se retirarán " +
                      cop(r.credito) +
                      " del saldo a favor."}{" "}
                  El recibo quedará marcado como anulado.
                </p>
              </Asistente>
            )}
          </>
        )
      )}
    </article>
  );
}
