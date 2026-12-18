"use client";
import { Asistente } from "@/components/asistente";
import { Paisaje } from "@/components/paisaje";
import { Mas } from "./mas";

import { AsistenteCargo } from "@/features/pagos/asistente-cargo";
import type { TarifaRegistrada } from "@/features/pagos/administracion-tarifas";
import { Caja } from "@/features/pagos/caja";
import {
  anular,
  anula,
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
  Waves,
  CircleUserRound,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  coincide,
  cop,
  pendiente,
  type Titular,
  type Registro,
} from "@/features/titulares/dominio";
const secciones = ["Inicio", "Cobrar", "Titulares", "Cartera", "Más"] as const;
const iconos = [House, ReceiptText, UsersRound, Wallet, Ellipsis];
type Vista = (typeof secciones)[number];
const filtros = ["Todos", "Pendientes", "Al día"] as const;
type Filtro = (typeof filtros)[number];

function Puntos({
  titular,
  anularCargo,
}: {
  titular: Titular;
  anularCargo?: (r: Registro) => void;
}) {
  return (
    <div className="puntos">
      {[
        ...Array.from({ length: titular.puntos }, (_, i) => i + 1),
        ...(titular.registros.some((r) => r.punto === 0) ? [0] : []),
      ].map((punto) => (
        <section className="punto" key={punto}>
          <h2>{punto ? "Punto " + punto : "Cargos del titular"}</h2>
          {titular.registros.map((r, j) => {
            if (r.punto !== punto) return null;
            const texto = (
              <>
                <b>{r.cargoId ? r.concepto : "Cuota " + r.anio}</b>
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
                {r.motivoAnulacion && <small>{r.motivoAnulacion}</small>}
                {anularCargo &&
                  r.cargoId &&
                  r.estado === "Pendiente" &&
                  !r.abonado && (
                    <Button variant="outline" onClick={() => anularCargo(r)}>
                      Anular cargo
                    </Button>
                  )}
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
  persistente,
  nuevoCargo,
  anularCargo,
}: {
  titular: Titular;
  nuevoCargo?: () => void;
  anularCargo?: (r: Registro) => void;
  cerrar: () => void;
  iniciarCobro?: () => void;
  persistente: boolean;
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
      confirmar={
        iniciarCobro
          ? persistente
            ? "Registrar cobro"
            : "Simular cobro"
          : "Cerrar ficha"
      }
      resumen={
        <>
          Total pendiente <b>{cop(deuda)}</b>
        </>
      }
    >
      {paso === 0 ? (
        <>
          {" "}
          <div className="balance">
            <p>
              Estado{" "}
              <b
                className="estado"
                data-estado={deuda ? "Pendiente" : "Pagado"}
              >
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
          {nuevoCargo && (
            <Button
              variant="outline"
              className="mt-4 w-full"
              onClick={nuevoCargo}
            >
              Añadir cargo
            </Button>
          )}
        </>
      ) : (
        <Puntos titular={titular} anularCargo={anularCargo} />
      )}
    </Asistente>
  );
}

export default function Panel({
  datos: base,
  perfil,
  recibosPersistentes,
  tarifaVigente,
  administracionTarifas,
}: {
  datos: Titular[];
  perfil?: Rol;
  recibosPersistentes?: Recibo[];
  tarifaVigente?: number;
  administracionTarifas?: { historial: TarifaRegistrada[]; hoy: string };
}) {
  const [rol, asignar] = useState<Rol>(perfil ?? "tesorero");
  const [simulados, guardar] = useState<Recibo[]>([]);
  const persistente = recibosPersistentes !== undefined;
  const recibos = recibosPersistentes ?? simulados;
  const datos = base.map((t) => aplicar(t, recibos));
  const [vista, cambiar] = useState<Vista>("Inicio");
  const [filtro, seleccionarFiltro] = useState<Filtro>("Todos");
  const [detalle, mostrarDetalle] = useState<Titular>();
  const [editorCargo, editarCargo] = useState<{
    titular: Titular;
    actual?: Registro;
  }>();
  const permiteFiltros = vista === "Inicio" || vista === "Titulares";
  const [q, filtrar] = useState("");
  const [cliente, cobrarA] = useState<Titular>();
  const titulo = useRef<HTMLHeadingElement>(null);
  function ir(v: Vista, t?: Titular) {
    if (t && v !== "Cobrar") {
      mostrarDetalle(t);
      return;
    }
    if (v === "Cobrar" && t) {
      cobrarA(t);
      return;
    }
    if (v !== vista) {
      filtrar("");
      seleccionarFiltro("Todos");
    }
    cambiar(v);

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
      (!permiteFiltros ||
        filtro === "Todos" ||
        (filtro === "Pendientes" ? debe : !debe))
    );
  });
  const total = pendiente(datos.flatMap((t) => t.registros));
  return (
    <>
      <aside>
        <div className="marca">
          <span className="simbolo">
            <Waves aria-hidden size={24} />
          </span>
          <div>
            Acueducto Hato<small>Ramo · San Joaquín</small>
          </div>
        </div>
        <div className="perfil">
          <CircleUserRound aria-hidden size={21} />
          <span>
            {perfil ? "Sesión" : "Demo"} · {rol}
          </span>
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
      <main className="columna-principal">
        <h1 tabIndex={-1} ref={titulo}>
          {vista === "Inicio" ? "Resumen del acueducto" : vista}
        </h1>
        {vista === "Más" ? (
          <Mas
            perfil={perfil}
            rol={rol}
            recibos={recibos}
            persistente={persistente}
            tarifaVigente={tarifaVigente}
            administracionTarifas={administracionTarifas}
            asignar={asignar}
            revertir={(r, motivo) =>
              guardar(
                recibos.map((x) =>
                  x === r ? anular(x, rol, motivo, new Date()) : x,
                ),
              )
            }
          />
        ) : (
          <>
            {vista === "Inicio" ? (
              <div className="resumen resumen-inicio">
                <Paisaje />
                <div>
                  <p className="concepto">Cuotas pendientes</p>
                  <strong>{cop(total)}</strong>
                  <p>
                    {conDeuda.length} de {datos.length} titulares con saldo
                    pendiente
                  </p>
                </div>
                {cobra(rol) && (
                  <Button
                    className="bg-white text-sea hover:bg-cyan-50"
                    onClick={() => ir("Cobrar")}
                  >
                    {persistente ? "Registrar cobro" : "Simular cobro"}{" "}
                    <ArrowRight />
                  </Button>
                )}
              </div>
            ) : vista === "Cartera" ? (
              <div className="resumen resumen-inicio">
                <Paisaje />
                <div>
                  <p className="concepto">Pendiente del padrón</p>
                  <strong>{cop(total)}</strong>
                  <p>
                    {conDeuda.length} de {datos.length} titulares con saldo
                    pendiente
                  </p>
                  {tarifaVigente !== undefined && (
                    <p>
                      Anualidad vigente <b>{cop(tarifaVigente)}</b>
                    </p>
                  )}
                </div>
              </div>
            ) : null}
            <section className="directorio">
              <div>
                <div className="titulo-lista">
                  <h2>
                    {cobrar
                      ? "Elige a quién cobrar"
                      : vista === "Cartera"
                        ? "Titulares con cuotas pendientes"
                        : vista === "Inicio"
                          ? "Titulares"
                          : "Padrón de titulares"}
                  </h2>
                  {permiteFiltros && (
                    <span>
                      {datos.reduce((n, t) => n + t.puntos, 0)} puntos
                    </span>
                  )}
                </div>
                <label htmlFor="busqueda" className="sr-only">
                  Buscar titular por nombre o cédula
                </label>
                <div className="busqueda">
                  <Search aria-hidden />
                  <input
                    type="search"
                    id="busqueda"
                    placeholder="Buscar por nombre o cédula"
                    value={q}
                    onChange={(e) => filtrar(e.target.value)}
                  />
                </div>
                {permiteFiltros && (
                  <div
                    role="group"
                    aria-label="Filtrar por saldo"
                    className="filtros-saldo"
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
                  className={
                    q || lista.length === 0
                      ? "resultados-directorio"
                      : "sr-only"
                  }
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
                            {deuda > 0 && <strong>{cop(deuda)}</strong>}
                            <span
                              className="estado"
                              data-estado={deuda ? "Pendiente" : "Pagado"}
                            >
                              {deuda ? "Pendiente" : "Al día"}
                            </span>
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
          nuevoCargo={
            persistente && cobra(rol)
              ? () => {
                  editarCargo({ titular: detalle });
                  mostrarDetalle(undefined);
                }
              : undefined
          }
          anularCargo={
            persistente && anula(rol)
              ? (actual) => {
                  editarCargo({ titular: detalle, actual });
                  mostrarDetalle(undefined);
                }
              : undefined
          }
          persistente={persistente}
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
      {editorCargo && (
        <AsistenteCargo
          titular={editorCargo.titular}
          actual={editorCargo.actual}
          cerrar={() => editarCargo(undefined)}
        />
      )}
      {cliente && (
        <Caja
          t={cliente}
          rol={rol}
          recibos={recibos}
          persistente={persistente}
          alConfirmar={() => {
            cobrarA(undefined);
            ir("Más");
          }}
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
