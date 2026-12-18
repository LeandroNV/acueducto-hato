import { ChevronDown, ReceiptText } from "lucide-react";
import { Asistente } from "@/components/asistente";
import { confirmarAnulacion, confirmarCobro } from "./acciones";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cop, type Titular } from "../titulares/dominio";
import {
  anula,
  calcular,
  claveCuota,
  nombreCuota,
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
  persistente,
  produccion = false,
  alConfirmar,
}: {
  cerrar: () => void;
  t: Titular;
  rol: Rol;
  recibos: Recibo[];
  guardar: (r: Recibo) => void;
  persistente: boolean;
  produccion?: boolean;
  alConfirmar: () => void;
}) {
  const intento = useRef<string | undefined>(undefined);
  const enviando = useRef(false);
  const [ocupado, ocupar] = useState(false);
  const [fallo, indicarFallo] = useState("");
  const router = useRouter();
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
  async function continuar() {
    if (invalido || enviando.current) return;
    if (paso < 3) {
      avanzar(paso + 1);
      return;
    }
    if (persistente) {
      intento.current ??= crypto.randomUUID();
      enviando.current = true;
      ocupar(true);
      indicarFallo("");
      try {
        const resultado = await confirmarCobro({
          intento: intento.current,
          titular: t.id,
          lineas,
          metodo,
          recibido,
          objetivo,
          destino: opcion,
        });
        if (resultado.ok) {
          router.refresh();
          alConfirmar();
        } else {
          indicarFallo(resultado.mensaje);
          router.refresh();
        }
      } catch {
        indicarFallo("No se pudo confirmar. Reintenta desde este mismo paso.");
      } finally {
        enviando.current = false;
        ocupar(false);
      }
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
      nombre={
        produccion
          ? "Registrar cobro"
          : persistente
            ? "Cobro en Dev"
            : "Cobro de prueba"
      }
      cliente={t.nombre}
      pasos={pasos}
      titulos={titulos}
      paso={paso}
      anterior={() => {
        if (!enviando.current) avanzar(paso - 1);
      }}
      continuar={continuar}
      cerrar={() => {
        if (!enviando.current) cerrar();
      }}
      invalido={invalido || ocupado}
      confirmar={
        ocupado
          ? "Guardando…"
          : persistente
            ? "Confirmar cobro"
            : "Confirmar simulación"
      }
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
                <b>{r.cargoId ? r.concepto : "Cuota " + r.anio}</b>
                <small>
                  {r.punto ? "Punto " + r.punto : "Titular"}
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
                {nombreCuota(l)}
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
          <p className="pista">
            {metodo} ·{" "}
            {produccion
              ? "Movimiento del libro real"
              : persistente
                ? "Datos de prueba de Dev"
                : "Simulación sin valor contable"}
          </p>
          <div className="detalle">
            {lineas.map((l) => (
              <p key={claveCuota(l)}>
                {nombreCuota(l)}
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
      {fallo && (
        <p className="aviso" role="alert">
          {fallo}
        </p>
      )}
    </Asistente>
  );
}
const fechaRecibo = (iso: string) =>
  new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    dateStyle: "medium",
  }).format(new Date(iso));
const cuando = (iso: string) =>
  new Date(iso).toLocaleString("es-CO", { timeZone: "America/Bogota" });
export function Comprobante({
  r,
  rol,
  revertir,
  persistente,
  produccion = false,
  alAnular,
}: {
  r: Recibo;
  rol: Rol;
  revertir: (motivo: string) => void;
  persistente: boolean;
  produccion?: boolean;
  alAnular?: () => void;
}) {
  const intento = useRef<string | undefined>(undefined);
  const enviando = useRef(false);
  const [ocupado, ocupar] = useState(false);
  const [fallo, indicarFallo] = useState("");
  const router = useRouter();
  const [motivo, escribir] = useState("");
  const [paso, cambiar] = useState<number | null>(null);
  function cerrar() {
    if (enviando.current) return;
    intento.current = undefined;
    indicarFallo("");
    cambiar(null);
    escribir("");
  }
  async function continuar() {
    if (enviando.current) return;
    if (paso === 0) {
      cambiar(1);
      return;
    }
    if (!persistente) {
      revertir(motivo);
      return;
    }
    intento.current ??= crypto.randomUUID();
    enviando.current = true;
    ocupar(true);
    indicarFallo("");
    try {
      const resultado = await confirmarAnulacion({
        intento: intento.current,
        numero: r.numero,
        motivo,
      });
      if (resultado.ok) {
        router.refresh();
        cambiar(null);
        alAnular?.();
      } else {
        indicarFallo(resultado.mensaje);
        router.refresh();
      }
    } catch {
      indicarFallo(
        "No se pudo confirmar la anulación. Reintenta desde este paso.",
      );
    } finally {
      enviando.current = false;
      ocupar(false);
    }
  }
  return (
    <article className="recibo-compacto">
      <details name="historial-recibos" className="recibo-desplegable">
        <summary className="recibo-fila">
          <span className="recibo-icono">
            <ReceiptText size={22} aria-hidden />
          </span>
          <span className="recibo-identidad">
            <b>{r.nombre}</b>
            <small>Recibo {r.numero}</small>
            <small>{fechaRecibo(r.fecha)}</small>
          </span>
          <span className="recibo-importe">
            <strong>{cop(r.aplicado)}</strong>
            <span
              className="estado"
              data-estado={r.reverso ? "Anulado" : "Pagado"}
            >
              {r.reverso ? "Anulado" : persistente ? "Registrado" : "Simulado"}
            </span>
          </span>
          <ChevronDown className="recibo-chevron" size={20} aria-hidden />
        </summary>
        <div className="recibo-contenido">
          <div className="recibo-meta">
            <span>
              Operador <b>{r.rol}</b>
            </span>
            <span>
              Método <b>{r.metodo}</b>
            </span>
          </div>
          <p className="recibo-fecha-completa">{cuando(r.fecha)}</p>
          <h3>Distribución del abono</h3>
          <div className="detalle">
            {r.lineas.map((l) => (
              <p key={claveCuota(l)}>
                {nombreCuota(l)}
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
          {r.reverso ? (
            <p className="motivo">
              Anulado por {r.reverso.rol} el {cuando(r.reverso.fecha)}. Motivo
              de anulación: {r.reverso.motivo}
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
                    nombre={
                      produccion
                        ? "Anular recibo"
                        : persistente
                          ? "Anulación en Dev"
                          : "Anulación de prueba"
                    }
                    cliente={r.nombre}
                    pasos={["Motivo", "Revisión"]}
                    titulos={["¿Por qué lo anulas?", "Confirma la anulación"]}
                    paso={paso}
                    anterior={() => {
                      if (!enviando.current) cambiar(0);
                    }}
                    continuar={continuar}
                    cerrar={cerrar}
                    invalido={!motivo.trim() || ocupado}
                    confirmar={ocupado ? "Guardando…" : "Confirmar anulación"}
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
                            <p key={claveCuota(l)}>
                              {nombreCuota(l)}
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
                    {fallo && (
                      <p className="aviso" role="alert">
                        {fallo}
                      </p>
                    )}
                  </Asistente>
                )}
              </>
            )
          )}
        </div>
      </details>
    </article>
  );
}
