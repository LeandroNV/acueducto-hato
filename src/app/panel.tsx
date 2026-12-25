"use client";
import { Asistente } from "@/components/asistente";
import { Paisaje } from "@/components/paisaje";
import { Mas, roles } from "./mas";

import { AsistentePunto } from "@/features/titulares/asistente-punto";
import { AsistenteTitular } from "@/features/titulares/asistente-titular";
import { AsistenteCargo } from "@/features/pagos/asistente-cargo";
import type { TarifaRegistrada } from "@/features/pagos/administracion-tarifas";
import { Caja } from "@/features/pagos/caja";
import type { Egreso } from "@/features/pagos/egresos";
import type { AperturaCaja } from "@/features/pagos/balance-financiero";
import type { Cierre } from "@/features/pagos/cierres";
import {
  anular,
  anula,
  aplicar,
  cobra,
  type Rol,
  type Recibo,
} from "@/features/pagos/dominio";
import { useEffect, useState, useRef, useTransition } from "react";
import {
  consultarCatalogoProduccion,
  consultarFichaProduccion,
} from "@/features/titulares/acciones-produccion";
import {
  paginaCatalogo,
  type CatalogoProduccion,
  type ResumenTitular,
} from "@/features/titulares/directorio-produccion";
import { urlConFiltros } from "@/features/titulares/filtros-url";
import { useDocumento } from "@/features/titulares/use-documento";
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
  X,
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
  const periodos =
    titular.periodosPuntos ??
    Array.from({ length: titular.puntos }, (_, i) => ({
      punto: i + 1,
      desde: undefined,
      hasta: undefined,
      traspasado: false,
    }));
  const propios = [
    ...periodos,
    ...(titular.registros.some((r) => r.punto === 0)
      ? [{ punto: 0, desde: undefined, hasta: undefined, traspasado: false }]
      : []),
  ];
  return (
    <div className="puntos">
      {propios.map(({ punto, desde, hasta, traspasado }) => (
        <section className="punto" key={punto}>
          <h2>
            {punto ? "Punto " + punto : "Cargos del titular"}{" "}
            {traspasado && <small>Traspasado</small>}
            {hasta !== undefined && (
              <small>Retirado · último período {hasta}</small>
            )}
          </h2>
          {desde !== undefined &&
            !traspasado &&
            !titular.registros.some((r) => r.punto === punto) && (
              <p className="pista">Primera anualidad exigible: {desde}</p>
            )}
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
                {r.estado === "Pendiente" && !!r.abonoHistorico && (
                  <small>Abono histórico: {cop(r.abonoHistorico)}</small>
                )}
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
  editarTitular,
  gestionarPuntos,
}: {
  titular: Titular;
  nuevoCargo?: () => void;
  editarTitular?: () => void;
  gestionarPuntos?: () => void;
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
          {editarTitular && (
            <Button
              variant="outline"
              className="mt-4 w-full"
              onClick={editarTitular}
            >
              Editar titular
            </Button>
          )}
          {gestionarPuntos && (
            <Button
              variant="outline"
              className="mt-2 w-full"
              onClick={gestionarPuntos}
            >
              Gestionar puntos
            </Button>
          )}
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
  produccion,
  cajaProduccion = false,
  filtrosIniciales = { busqueda: "", filtro: "Todos" },
}: {
  datos: Titular[];
  produccion?: CatalogoProduccion;
  filtrosIniciales?: { busqueda: string; filtro: Filtro };
  cajaProduccion?: boolean;
  perfil?: Rol;
  recibosPersistentes?: Recibo[];
  tarifaVigente?: number;
  administracionTarifas?: { historial: TarifaRegistrada[]; hoy: string };
}) {
  const [rol, asignar] = useState<Rol>(perfil ?? "tesorero");
  const [simulados, guardar] = useState<Recibo[]>([]);
  const [egresosSimulados, guardarEgresosSimulados] = useState<Egreso[]>([]);
  const [aperturaDemo, guardarAperturaDemo] = useState<AperturaCaja>();
  const [cierresDemo, guardarCierresDemo] = useState<Cierre[]>([]);
  const persistente = recibosPersistentes !== undefined;
  const recibos = recibosPersistentes ?? simulados;
  const datos = base.map((t) => aplicar(t, recibos));
  const puedeCobrar = (!produccion || cajaProduccion) && cobra(rol);
  const [catalogo, actualizarCatalogo] = useState(produccion);
  const [cursores, guardarCursores] = useState<(string | undefined)[]>([
    undefined,
  ]);
  const [consultando, consultar] = useState(false);
  const [transicion, iniciarTransicion] = useTransition();
  const actualizando = consultando || transicion;
  const [errorConsulta, indicarErrorConsulta] = useState("");
  const [cargandoFicha, cargarFicha] = useState<string>();
  const [errorFicha, indicarErrorFicha] = useState("");
  const fichaIntento = useRef(0);
  const ultimaConsulta = useRef(0);
  const [reintento, reintentar] = useState(0);
  const [vista, cambiar] = useState<Vista>("Inicio");
  const [filtro, seleccionarFiltro] = useState<Filtro>(filtrosIniciales.filtro);
  const [detalle, mostrarDetalle] = useState<Titular>();
  const [editorTitular, editarTitular] = useState<{ titular?: Titular }>();
  const [editorPunto, editarPunto] = useState<Titular>();
  const gestionarPadron = !!produccion && cajaProduccion && rol === "admin";
  const [editorCargo, editarCargo] = useState<{
    titular: Titular;
    actual?: Registro;
  }>();
  const permiteFiltros = vista === "Inicio" || vista === "Titulares";
  const [q, filtrar] = useState(filtrosIniciales.busqueda);
  const busquedaRef = useRef<HTMLInputElement>(null);
  const [cliente, cobrarA] = useState<Titular>();
  const titulo = useRef<HTMLHeadingElement>(null);
  const directorioRef = useRef<HTMLElement>(null);
  function cancelarFicha() {
    fichaIntento.current++;
    cargarFicha(undefined);
    indicarErrorFicha("");
  }
  function refrescarCatalogo() {
    if (!produccion) return;
    consultar(true);
    indicarErrorConsulta("");
    reintentar((n) => n + 1);
  }
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("q"))
      window.history.replaceState(
        null,
        "",
        urlConFiltros(url, filtrosIniciales.filtro),
      );
  }, [filtrosIniciales.filtro]);
  function sincronizarURL(estado: Filtro) {
    window.history.replaceState(
      null,
      "",
      urlConFiltros(new URL(window.location.href), estado),
    );
  }
  function cambiarBusqueda(valor: string) {
    cancelarFicha();
    filtrar(valor);
    guardarCursores([undefined]);
  }
  function cambiarFiltro(valor: Filtro) {
    if (valor === filtro) return;
    cancelarFicha();
    seleccionarFiltro(valor);
    guardarCursores([undefined]);
    sincronizarURL(valor);
  }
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
      cancelarFicha();
      guardarCursores([undefined]);
      const conservaFiltros =
        (vista === "Inicio" || vista === "Titulares") &&
        (v === "Inicio" || v === "Titulares");
      if (!conservaFiltros) {
        filtrar("");
        seleccionarFiltro("Todos");
        sincronizarURL("Todos");
      }
      if (vista === "Más" && v !== "Más") refrescarCatalogo();
    }
    cambiar(v);
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      titulo.current?.focus();
    });
  }
  const cursor = cursores.at(-1);
  const filtroActivo =
    vista === "Cartera" || vista === "Cobrar" ? "Pendientes" : filtro;
  const documento = useDocumento(perfil ? q : "", catalogo);
  const pagina =
    catalogo &&
    paginaCatalogo(
      catalogo,
      { busqueda: q, filtro: filtroActivo, cursor },
      documento.ids,
    );
  useEffect(() => {
    if (!produccion || reintento === 0) return;
    let cancelada = false;
    consultarCatalogoProduccion()
      .then((r) => {
        if (cancelada) return;
        iniciarTransicion(() => {
          if (r.ok) {
            actualizarCatalogo(r.catalogo);
            guardarCursores([undefined]);
            ultimaConsulta.current = Date.now();
          } else indicarErrorConsulta(r.mensaje);
          consultar(false);
        });
      })
      .catch(() => {
        if (!cancelada) {
          indicarErrorConsulta(
            "No se pudo consultar el directorio. Inténtalo de nuevo.",
          );
          consultar(false);
        }
      });
    return () => {
      cancelada = true;
    };
  }, [produccion, reintento]);
  useEffect(() => {
    if (!produccion) return;
    ultimaConsulta.current = Date.now();
    function alVolver() {
      if (
        document.visibilityState !== "visible" ||
        Date.now() - ultimaConsulta.current < 30000
      )
        return;
      ultimaConsulta.current = Date.now();
      consultar(true);
      indicarErrorConsulta("");
      reintentar((n) => n + 1);
    }
    window.addEventListener("focus", alVolver);
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      window.removeEventListener("focus", alVolver);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [produccion]);
  async function abrirTitular(id: string) {
    if (!produccion) {
      const titular = datos.find((t) => t.id === id);
      if (titular) ir(vista, titular);
      return;
    }
    const intento = ++fichaIntento.current;
    cargarFicha(id);
    indicarErrorFicha("");
    try {
      const r = await consultarFichaProduccion(id);
      if (intento !== fichaIntento.current) return;
      if (r.ok) ir(vista, r.titular);
      else indicarErrorFicha(r.mensaje);
    } catch {
      if (intento === fichaIntento.current)
        indicarErrorFicha("No se pudo abrir la ficha. Inténtalo de nuevo.");
    } finally {
      if (intento === fichaIntento.current) cargarFicha(undefined);
    }
  }
  function cambiarPagina(siguiente: boolean) {
    if (siguiente && !pagina?.siguiente) return;
    cancelarFicha();
    guardarCursores((prev) =>
      siguiente ? [...prev, pagina?.siguiente] : prev.slice(0, -1),
    );
    requestAnimationFrame(() =>
      directorioRef.current?.scrollIntoView({ block: "start" }),
    );
  }
  const cobrar = vista === "Cobrar";
  const conDeuda = datos.filter((t) => pendiente(t.registros) > 0);
  const totales = pagina?.totales ?? {
    titulares: datos.length,
    pendientes: conDeuda.length,
    puntos: datos.reduce((n, t) => n + t.puntos, 0),
    saldo: pendiente(datos.flatMap((t) => t.registros)),
  };
  const conteos = {
    Todos: totales.titulares,
    Pendientes: totales.pendientes,
    "Al día": totales.titulares - totales.pendientes,
  };
  const lista: ResumenTitular[] = produccion
    ? (pagina?.titulares ?? [])
    : datos
        .filter((t) => {
          const debe = pendiente(t.registros) > 0;
          return (
            (coincide(t, q) || documento.ids.includes(t.id)) &&
            (!(cobrar || vista === "Cartera") || debe) &&
            (!permiteFiltros ||
              filtro === "Todos" ||
              (filtro === "Pendientes" ? debe : !debe))
          );
        })
        .map((t) => ({
          id: t.id,
          nombre: t.nombre,
          puntos: t.puntos,
          saldo: pendiente(t.registros),
        }));
  const total = totales.saldo;
  const tarifaMostrada = pagina?.tarifa ?? tarifaVigente;
  const cantidadResultados = produccion
    ? (pagina?.resultados ?? 0)
    : lista.length;
  return (
    <>
      <a className="salto-contenido" href="#contenido">
        Saltar al contenido
      </a>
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
            {!produccion && (perfil ? "Práctica · " : "Demo · ")}
            {roles[rol]}
          </span>
        </div>
        <nav aria-label="Principal">
          {secciones.map((v, i) => {
            if (v === "Cobrar" && !puedeCobrar) return null;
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
      <main id="contenido" tabIndex={-1} className="columna-principal">
        <h1
          tabIndex={-1}
          ref={titulo}
          className={vista === "Más" ? "sr-only" : undefined}
        >
          {vista === "Inicio" ? "Resumen del acueducto" : vista}
        </h1>
        {produccion && !cajaProduccion && vista !== "Más" && (
          <p className="pista produccion-aviso">
            Solo consulta. Los cobros están desactivados.
          </p>
        )}
        {vista === "Más" ? (
          <Mas
            perfil={perfil}
            rol={rol}
            recibos={recibos}
            egresosSimulados={egresosSimulados}
            guardarEgresosSimulados={guardarEgresosSimulados}
            aperturaDemo={aperturaDemo}
            guardarAperturaDemo={guardarAperturaDemo}
            cierresDemo={cierresDemo}
            guardarCierresDemo={guardarCierresDemo}
            titulares={datos}
            produccion={!!produccion}
            cajaProduccion={cajaProduccion}
            persistente={persistente}
            tarifaVigente={tarifaMostrada}
            administracionTarifas={administracionTarifas}
            asignar={asignar}
            revertir={(r, motivo) =>
              guardar(
                recibos.map((x) =>
                  x === r ? anular(x, rol, motivo, new Date(), recibos) : x,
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
                    {totales.pendientes} de {totales.titulares} titulares con
                    saldo pendiente
                  </p>
                </div>
                {puedeCobrar && (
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
                  <p className="concepto">Total por cobrar</p>
                  <strong>{cop(total)}</strong>
                  <p>
                    {totales.pendientes} de {totales.titulares} titulares con
                    saldo pendiente
                  </p>
                  {tarifaMostrada !== undefined && (
                    <p>
                      Anualidad vigente <b>{cop(tarifaMostrada)}</b>
                    </p>
                  )}
                </div>
              </div>
            ) : null}
            <section className="directorio" ref={directorioRef}>
              <div>
                <div className="titulo-lista">
                  <h2>
                    {cobrar
                      ? "Elige a quién cobrar"
                      : vista === "Cartera"
                        ? "Titulares con cuotas pendientes"
                        : vista === "Inicio"
                          ? "Titulares"
                          : "Lista de titulares"}
                  </h2>
                  {permiteFiltros && <span>{totales.puntos} puntos</span>}
                </div>
                {vista === "Titulares" && gestionarPadron && (
                  <Button
                    className="mb-3 w-full"
                    onClick={() => editarTitular({})}
                  >
                    Nuevo titular
                  </Button>
                )}
                <label htmlFor="busqueda" className="sr-only">
                  Buscar titular por nombre o cédula
                </label>
                <div className="busqueda">
                  <Search aria-hidden />
                  <input
                    type="search"
                    autoComplete="off"
                    spellCheck={false}
                    ref={busquedaRef}
                    id="busqueda"
                    placeholder="Buscar por nombre o cédula"
                    value={q}
                    maxLength={160}
                    onChange={(e) => cambiarBusqueda(e.target.value)}
                  />
                  {q && (
                    <button
                      type="button"
                      className="limpiar-busqueda"
                      aria-label="Limpiar búsqueda"
                      onClick={() => {
                        cambiarBusqueda("");
                        busquedaRef.current?.focus();
                      }}
                    >
                      <X size={20} aria-hidden />
                    </button>
                  )}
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
                        onClick={() => cambiarFiltro(opcion)}
                      >
                        {opcion} <span>({conteos[opcion]})</span>
                      </button>
                    ))}
                  </div>
                )}
                <p
                  className={
                    produccion || q || lista.length === 0
                      ? "resultados-directorio"
                      : "sr-only"
                  }
                  role="status"
                >
                  {documento.mensaje ||
                    (cantidadResultados === 0
                      ? "0 resultados. Sin coincidencias. Revisa el nombre o escribe la cédula completa."
                      : cantidadResultados === 1
                        ? "1 resultado"
                        : `${cantidadResultados} resultados`)}
                  {actualizando && " · Actualizando…"}
                </p>
                {errorConsulta && (
                  <div className="aviso" role="alert">
                    {errorConsulta}{" "}
                    <Button
                      variant="outline"
                      onClick={() => {
                        refrescarCatalogo();
                      }}
                    >
                      Reintentar
                    </Button>
                  </div>
                )}
                {errorFicha && (
                  <p className="aviso" role="alert">
                    {errorFicha}
                  </p>
                )}
                {cargandoFicha && (
                  <p className="pista" role="status">
                    Consultando ficha…
                  </p>
                )}
              </div>
              {lista.length > 0 && (
                <ul
                  aria-busy={actualizando}
                  className={
                    actualizando ? "resultados-en-actualizacion" : undefined
                  }
                >
                  {lista.map((t) => {
                    const deuda = t.saldo;
                    return (
                      <li key={t.id}>
                        <button
                          className="titular"
                          onClick={() => abrirTitular(t.id)}
                          disabled={!!cargandoFicha}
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
              {produccion && pagina && pagina.resultados > 0 && (
                <div
                  className="paginacion-directorio"
                  role="group"
                  aria-label="Página de titulares"
                >
                  <Button
                    variant="outline"
                    disabled={cursores.length === 1}
                    onClick={() => cambiarPagina(false)}
                  >
                    Anterior
                  </Button>
                  <span>
                    {pagina.titulares.length
                      ? `${pagina.desde}–${pagina.desde + pagina.titulares.length - 1} de ${pagina.resultados}`
                      : "Sin titulares en esta página"}
                  </span>
                  <Button
                    variant="outline"
                    disabled={!pagina.siguiente}
                    onClick={() => cambiarPagina(true)}
                  >
                    Siguiente
                  </Button>
                </div>
              )}
            </section>
          </>
        )}
      </main>
      {detalle && (
        <Detalle
          titular={detalle}
          gestionarPuntos={
            gestionarPadron
              ? () => {
                  editarPunto(detalle);
                  mostrarDetalle(undefined);
                }
              : undefined
          }
          editarTitular={
            gestionarPadron
              ? () => {
                  editarTitular({ titular: detalle });
                  mostrarDetalle(undefined);
                }
              : undefined
          }
          nuevoCargo={
            persistente && !produccion && puedeCobrar
              ? () => {
                  editarCargo({ titular: detalle });
                  mostrarDetalle(undefined);
                }
              : undefined
          }
          anularCargo={
            persistente && !produccion && anula(rol)
              ? (actual) => {
                  editarCargo({ titular: detalle, actual });
                  mostrarDetalle(undefined);
                }
              : undefined
          }
          persistente={persistente}
          cerrar={() => mostrarDetalle(undefined)}
          iniciarCobro={
            puedeCobrar && pendiente(detalle.registros) > 0
              ? () => {
                  mostrarDetalle(undefined);
                  cobrarA(detalle);
                }
              : undefined
          }
        />
      )}
      {editorPunto && catalogo && (
        <AsistentePunto
          titular={editorPunto}
          catalogo={catalogo}
          cerrar={() => editarPunto(undefined)}
          confirmado={() => {
            editarPunto(undefined);
            refrescarCatalogo();
            guardarCursores([undefined]);
          }}
        />
      )}
      {editorTitular && (
        <AsistenteTitular
          titular={editorTitular.titular}
          cerrar={() => editarTitular(undefined)}
          confirmado={() => {
            editarTitular(undefined);
            refrescarCatalogo();
            guardarCursores([undefined]);
          }}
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
          produccion={!!produccion}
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
