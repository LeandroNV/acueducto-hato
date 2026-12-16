"use client";
import { Caja, Comprobante } from "@/features/pagos/caja";
import {
  anular,
  aplicar,
  cobra,
  type Rol,
  type Recibo,
} from "@/features/pagos/dominio";
import { useState, useRef } from "react";
import {
  House,
  UsersRound,
  Wallet,
  Ellipsis,
  ReceiptText,
  Search,
  ChevronRight,
  ArrowLeft,
  Droplets,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  coincide,
  cop,
  pendiente,
  type Titular,
} from "@/features/titulares/dominio";
const secciones = ["Inicio", "Cobrar", "Titulares", "Cartera", "Más"] as const;
const iconos = [House, ReceiptText, UsersRound, Wallet, Ellipsis];
type Vista = (typeof secciones)[number];
export default function Panel({ datos: base }: { datos: Titular[] }) {
  const [rol, asignar] = useState<Rol>("tesorero");
  const [recibos, guardar] = useState<Recibo[]>([]);
  const datos = base.map((t) => aplicar(t, recibos));
  const [vista, cambiar] = useState<Vista>("Inicio");
  const [q, filtrar] = useState("");
  const [persona, abrir] = useState<Titular>();
  const [items, marcar] = useState<number[]>([]);
  const titulo = useRef<HTMLHeadingElement>(null);
  function ir(v: Vista, t?: Titular) {
    if (v !== vista) filtrar("");
    cambiar(v);
    abrir(t);
    marcar([]);
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      titulo.current?.focus();
    });
  }
  const cobrar = vista === "Cobrar";
  const lista = datos.filter(
    (t) =>
      coincide(t, q) &&
      (!(cobrar || vista === "Cartera") || pendiente(t.registros) > 0),
  );
  const total = pendiente(datos.flatMap((t) => t.registros));
  return (
    <>
      <aside>
        <div className="marca">
          <Droplets size={36} aria-hidden />
          Acueducto Hato
        </div>
        <nav aria-label="Principal">
          {secciones.map((v, i) => {
            if (v === "Cobrar" && !cobra(rol)) return null;
            const Icon = iconos[i];
            return (
              <button
                key={v}
                onClick={() => ir(v)}
                aria-current={v === vista ? "page" : undefined}
              >
                <Icon aria-hidden />
                {v}
              </button>
            );
          })}
        </nav>
      </aside>
      <main>
        <header>
          <span>Ramo · San Joaquín</span>
          <strong>Demo · {rol}</strong>
        </header>
        {persona && (
          <Button variant="outline" className="mb-5" onClick={() => ir(vista)}>
            <ArrowLeft /> Volver a la lista
          </Button>
        )}
        <h1 tabIndex={-1} ref={titulo}>
          {persona?.nombre ??
            (vista === "Inicio" ? "Resumen del acueducto" : vista)}
        </h1>
        {persona ? (
          <>
            <p>
              {cobrar
                ? "Selecciona las cuotas que quieres simular."
                : "Historial por punto"}
            </p>
            {!!persona.credito && (
              <p>
                Saldo a favor <b>{cop(persona.credito)}</b>
              </p>
            )}
            {Array.from({ length: persona.puntos }, (_, i) => (
              <section key={i}>
                <h2>Punto {i + 1}</h2>
                {persona.registros.map((r, j) => {
                  if (r.punto !== i + 1 || (cobrar && r.estado !== "Pendiente"))
                    return null;
                  const texto = (
                    <>
                      <b>Cuota {r.anio}</b>
                      <span
                        className="estado"
                        data-estado={
                          r.estado === "Pendiente" && r.abonado
                            ? "Abono parcial"
                            : r.estado
                        }
                      >
                        {r.estado}
                      </span>
                      {"valor" in r && <strong>{cop(r.valor)}</strong>}
                    </>
                  );
                  return cobrar ? (
                    <label key={j} className="fila">
                      <input
                        type="checkbox"
                        checked={items.includes(j)}
                        onChange={(e) =>
                          marcar(
                            e.target.checked
                              ? [...items, j]
                              : items.filter((x) => x !== j),
                          )
                        }
                      />
                      {texto}
                    </label>
                  ) : (
                    <div key={j} className="fila">
                      {texto}
                    </div>
                  );
                })}
                {cobrar &&
                  !persona.registros.some(
                    (r) => r.punto === i + 1 && r.estado === "Pendiente",
                  ) && <p>Sin cuotas pendientes registradas.</p>}
              </section>
            ))}
            <div className="total" role="status">
              {cobrar ? "Total seleccionado" : "Total pendiente"}{" "}
              <strong>
                {cop(
                  pendiente(
                    persona.registros.filter(
                      (_, j) => !cobrar || items.includes(j),
                    ),
                  ),
                )}
              </strong>
            </div>
            {cobrar ? (
              <>
                <p>Simulación sin valor contable. Se borra al recargar.</p>
                {items.length > 0 && (
                  <Caja
                    key={items.join(",")}
                    t={persona}
                    rol={rol}
                    recibos={recibos}
                    cuotas={persona.registros.flatMap((r, i) =>
                      items.includes(i) && r.estado === "Pendiente" ? [r] : [],
                    )}
                    guardar={(r) => {
                      guardar([r, ...recibos]);
                      ir("Más");
                    }}
                  />
                )}
              </>
            ) : (
              cobra(rol) &&
              pendiente(persona.registros) > 0 && (
                <Button onClick={() => ir("Cobrar", persona)}>
                  Simular cobro <ArrowRight />
                </Button>
              )
            )}
          </>
        ) : vista === "Más" ? (
          <section>
            <div className="caja">
              <label>
                Rol de prueba
                <select
                  value={rol}
                  onChange={(e) => asignar(e.target.value as Rol)}
                >
                  <option value="tesorero">Tesorero</option>
                  <option value="contador">Contador</option>
                  <option value="admin">Administrador</option>
                  <option value="consulta">Consulta</option>
                </select>
              </label>
            </div>
            <h2>Recibos de prueba</h2>
            {!recibos.length && <p>Aún no hay recibos.</p>}
            {recibos.map((r) => (
              <Comprobante
                key={r.numero}
                r={r}
                rol={rol}
                revertir={(motivo) =>
                  guardar(
                    recibos.map((x) =>
                      x === r ? anular(x, rol, motivo, new Date()) : x,
                    ),
                  )
                }
              />
            ))}
            <h2>Sobre esta versión</h2>
            <p>
              Explora el padrón ficticio y selecciona cuotas para practicar. No
              ingreses datos personales. La simulación se borra al recargar la
              página.
            </p>
            <h2>Cómo leer la ficha</h2>
            <p>
              «Sin información» indica que falta evidencia. «No aplica» indica
              que el punto no tenía obligación ese año. Ninguno se suma al total
              pendiente.
            </p>
          </section>
        ) : (
          <>
            {vista === "Inicio" ? (
              <div className="resumen">
                <div>
                  <p>Cuotas pendientes</p>
                  <strong>{cop(total)}</strong>
                  <p>
                    {datos.length} titulares ·{" "}
                    {datos.reduce((n, t) => n + t.puntos, 0)} puntos
                  </p>
                </div>
                {cobra(rol) && (
                  <Button
                    className="bg-white text-sea hover:bg-cyan-50"
                    onClick={() => ir("Cobrar")}
                  >
                    Simular cobro <ArrowRight />
                  </Button>
                )}
              </div>
            ) : vista === "Cartera" ? (
              <div className="total">
                Pendiente del padrón <strong>{cop(total)}</strong>
              </div>
            ) : null}
            <section>
              <h2>
                {cobrar
                  ? "Elige a quién cobrar"
                  : vista === "Cartera"
                    ? "Titulares con cuotas pendientes"
                    : "Buscar titular"}
              </h2>
              <label htmlFor="busqueda">Nombre o cédula de prueba</label>
              <div className="busqueda">
                <Search aria-hidden />
                <input
                  type="search"
                  id="busqueda"
                  placeholder="Ej. Amalia"
                  value={q}
                  onChange={(e) => filtrar(e.target.value)}
                />
              </div>
              <p className="my-4" role="status">
                {lista.length === 0
                  ? "Sin coincidencias. Revisa el nombre o la cédula."
                  : lista.length === 1
                    ? "1 resultado"
                    : lista.length + " resultados"}
              </p>
              <ul>
                {lista.map((t) => {
                  const deuda = pendiente(t.registros);
                  return (
                    <li key={t.id}>
                      <button className="titular" onClick={() => ir(vista, t)}>
                        <span className="avatar" aria-hidden>
                          {t.nombre[0] + t.nombre.split(" ").at(-1)?.[0]}
                        </span>
                        <span>
                          <b>{t.nombre}</b>
                          <small>
                            {t.puntos === 1 ? "1 punto" : t.puntos + " puntos"}
                          </small>
                        </span>
                        <span className="importe">
                          {deuda ? cop(deuda) : "Al día"}
                          {deuda > 0 && <small>Pendiente</small>}
                        </span>
                        <ChevronRight aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </>
        )}
      </main>
    </>
  );
}
