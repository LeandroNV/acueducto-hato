"use client";
import { Asistente } from "@/components/asistente";
import { Paisaje } from "@/components/paisaje";
import { salir } from "@/features/acceso/acciones";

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
const filtros = ["Todos", "Pendientes", "Al día"] as const;
type Filtro = (typeof filtros)[number];

function Puntos({ titular }: { titular: Titular }) {
  return (
    <div className="puntos">
      {Array.from({ length: titular.puntos }, (_, i) => (
        <section className="punto" key={i}>
          <h2>Punto {i + 1}</h2>
          {titular.registros.map((r, j) => {
            if (r.punto !== i + 1) return null;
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
                  {r.estado === "Pendiente" && r.abonado
                    ? "Abono parcial"
                    : r.estado}
                </span>
                {"valor" in r && <strong>{cop(r.valor)}</strong>}
              </>
            );
            return (
              <div key={j} className="fila">
                {texto}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function Detalle({
  titular,
  cerrar,
  iniciarCobro,
}: {
  titular: Titular;
  cerrar: () => void;
  iniciarCobro?: () => void;
}) {
  const [paso, avanzar] = useState(0);
  const deuda = pendiente(titular.registros);
  return (
    <Asistente
      nombre="Ficha del titular"
      cliente={titular.nombre}
      pasos={["Saldo", "Cuotas"]}
      titulos={["Estado de cuenta", "Historial por punto"]}
      paso={paso}
      anterior={() => avanzar(0)}
      cerrar={cerrar}
      invalido={false}
      continuar={() => {
        if (paso === 0) avanzar(1);
        else (iniciarCobro ?? cerrar)();
      }}
      confirmar={iniciarCobro ? "Simular cobro" : "Cerrar ficha"}
      resumen={
        <>
          Total pendiente <b>{cop(deuda)}</b>
        </>
      }
    >
      {paso === 0 ? (
        <div className="balance">
          <p>
            Estado{" "}
            <b className="estado" data-estado={deuda ? "Pendiente" : "Pagado"}>
              {deuda ? "Pendiente" : "Al día"}
            </b>
          </p>
          <p>
            Puntos de acueducto <b>{titular.puntos}</b>
          </p>
          <p>
            Saldo a favor <b>{cop(titular.credito ?? 0)}</b>
          </p>
        </div>
      ) : (
        <Puntos titular={titular} />
      )}
    </Asistente>
  );
}

export default function Panel({
  datos: base,
  perfil,
}: {
  datos: Titular[];
  perfil?: Rol;
}) {
  const [rol, asignar] = useState<Rol>(perfil ?? "tesorero");
  const [recibos, guardar] = useState<Recibo[]>([]);
  const datos = base.map((t) => aplicar(t, recibos));
  const [vista, cambiar] = useState<Vista>("Inicio");
  const [filtro, seleccionarFiltro] = useState<Filtro>("Todos");
  const [detalle, mostrarDetalle] = useState<Titular>();
  const inicio = vista === "Inicio";
  const [q, filtrar] = useState("");
  const [persona, abrir] = useState<Titular>();
  const [cliente, cobrarA] = useState<Titular>();
  const titulo = useRef<HTMLHeadingElement>(null);
  function ir(v: Vista, t?: Titular) {
    if (v === "Inicio" && t) {
      mostrarDetalle(t);
      return;
    }
    if (v === "Cobrar" && t) {
      cobrarA(t);
      return;
    }
    if (v !== vista) filtrar("");
    cambiar(v);
    abrir(t);

    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      titulo.current?.focus();
    });
  }
  const cobrar = vista === "Cobrar";
  const conDeuda = datos.filter((t) => pendiente(t.registros) > 0);
  const conteos = {
    Todos: datos.length,
    Pendientes: conDeuda.length,
    "Al día": datos.length - conDeuda.length,
  };
  const lista = datos.filter((t) => {
    const debe = pendiente(t.registros) > 0;
    return (
      coincide(t, q) &&
      (!(cobrar || vista === "Cartera") || debe) &&
      (!inicio ||
        filtro === "Todos" ||
        (filtro === "Pendientes" ? debe : !debe))
    );
  });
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
      <main className={inicio ? "inicio" : undefined}>
        <header>
          <span>Ramo · San Joaquín</span>
          <strong>
            {perfil ? "Sesión" : "Demo"} · {rol}
          </strong>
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
            <div className="ficha">
              <div className="resumen">
                <Paisaje />
                <div>
                  <p>Total pendiente</p>
                  <strong>{cop(pendiente(persona.registros))}</strong>
                  {!!persona.credito && (
                    <p>
                      Saldo a favor <b>{cop(persona.credito)}</b>
                    </p>
                  )}
                </div>
                {cobra(rol) && pendiente(persona.registros) > 0 && (
                  <Button
                    className="bg-white text-sea hover:bg-cyan-50"
                    onClick={() => cobrarA(persona)}
                  >
                    Simular cobro <ArrowRight />
                  </Button>
                )}
              </div>
              <Puntos titular={persona} />
            </div>{" "}
          </>
        ) : vista === "Más" ? (
          <section className="mas">
            <div className="preferencias">
              {perfil ? (
                <form action={salir} className="caja">
                  <b>Sesión de {perfil}</b>
                  <Button type="submit">Cerrar sesión</Button>
                </form>
              ) : (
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
              )}
              <details className="ayuda">
                <summary>Ayuda de la demo</summary> <h2>Sobre esta versión</h2>
                <p>
                  Explora el padrón ficticio y selecciona cuotas para practicar.
                  No ingreses datos personales. La simulación se borra al
                  recargar la página.
                </p>
                <h2>Cómo leer la ficha</h2>
                <p>
                  «Sin información» indica que falta evidencia. «No aplica»
                  indica que el punto no tenía obligación ese año. Ninguno se
                  suma al total pendiente.
                </p>
              </details>
            </div>
            <div>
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
            </div>{" "}
          </section>
        ) : (
          <>
            {vista === "Inicio" ? (
              <div className="resumen resumen-inicio">
                <Paisaje />
                <div>
                  <p>Cuotas pendientes</p>
                  <strong>{cop(total)}</strong>
                  <p>
                    {conDeuda.length} de {datos.length} titulares con saldo
                    pendiente
                  </p>
                  <p className="puntos-padron">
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
              <div className="resumen">
                <Paisaje />
                <div>
                  <p>Pendiente del padrón</p>
                  <strong>{cop(total)}</strong>
                </div>
              </div>
            ) : null}
            <section
              className={inicio ? "directorio directorio-inicio" : "directorio"}
            >
              <div>
                <h2>
                  {cobrar
                    ? "Elige a quién cobrar"
                    : vista === "Cartera"
                      ? "Titulares con cuotas pendientes"
                      : inicio
                        ? "Titulares"
                        : "Buscar titular"}
                </h2>
                <label htmlFor="busqueda">
                  {inicio
                    ? "Buscar titular por nombre o cédula"
                    : "Nombre o cédula de prueba"}
                </label>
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
                {inicio && (
                  <div
                    role="group"
                    aria-label="Filtrar por saldo"
                    className="filtros-inicio"
                  >
                    {filtros.map((opcion) => (
                      <button
                        key={opcion}
                        type="button"
                        aria-pressed={filtro === opcion}
                        onClick={() => seleccionarFiltro(opcion)}
                      >
                        {opcion} <span>({conteos[opcion]})</span>
                      </button>
                    ))}
                  </div>
                )}
                <p
                  className={inicio ? "resultados-inicio" : "my-4"}
                  role="status"
                >
                  {lista.length === 0
                    ? "Sin coincidencias. Revisa el nombre o la cédula."
                    : lista.length === 1
                      ? "1 resultado"
                      : lista.length + " resultados"}
                </p>
              </div>
              {lista.length > 0 && (
                <ul>
                  {lista.map((t) => {
                    const deuda = pendiente(t.registros);
                    return (
                      <li key={t.id}>
                        <button
                          className="titular"
                          onClick={() => ir(vista, t)}
                        >
                          <span className="avatar" aria-hidden>
                            {t.nombre[0] + t.nombre.split(" ").at(-1)?.[0]}
                          </span>
                          <span>
                            <b>{t.nombre}</b>
                            <small>
                              {t.puntos === 1
                                ? "1 punto"
                                : t.puntos + " puntos"}
                            </small>
                          </span>
                          <span className="importe">
                            {inicio ? (
                              <>
                                {deuda > 0 && <strong>{cop(deuda)}</strong>}
                                <span
                                  className="estado"
                                  data-estado={deuda ? "Pendiente" : "Pagado"}
                                >
                                  {deuda ? "Pendiente" : "Al día"}
                                </span>
                              </>
                            ) : (
                              <>
                                {deuda ? cop(deuda) : "Al día"}
                                {deuda > 0 && <small>Pendiente</small>}
                              </>
                            )}
                          </span>
                          <ChevronRight aria-hidden />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
      {detalle && (
        <Detalle
          titular={detalle}
          cerrar={() => mostrarDetalle(undefined)}
          iniciarCobro={
            cobra(rol) && pendiente(detalle.registros) > 0
              ? () => {
                  mostrarDetalle(undefined);
                  cobrarA(detalle);
                }
              : undefined
          }
        />
      )}
      {cliente && (
        <Caja
          t={cliente}
          rol={rol}
          recibos={recibos}
          cerrar={() => cobrarA(undefined)}
          guardar={(r) => {
            guardar([r, ...recibos]);
            cobrarA(undefined);
            ir("Más");
          }}
        />
      )}
    </>
  );
}
