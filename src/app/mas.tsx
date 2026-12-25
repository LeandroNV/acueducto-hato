"use client";

import {
  CircleUserRound,
  LogOut,
  Search,
  ReceiptText,
  Settings2,
  ChevronDown,
  ChartNoAxesCombined,
  WalletCards,
} from "lucide-react";
import { useEffect, useState, useRef, useTransition } from "react";
import { consultarRecibosProduccion } from "@/features/pagos/acciones-recibos-produccion";
import type { PaginaRecibos } from "@/features/pagos/recibos-produccion";
import { Button } from "@/components/ui/button";
import { salir } from "@/features/acceso/acciones";
import { buscar, cop, type Titular } from "@/features/titulares/dominio";
import { Comprobante } from "@/features/pagos/caja";
import {
  AdministracionTarifas,
  TarifasProduccion,
} from "@/features/pagos/administracion-tarifas-ui";
import type { Recibo, Rol } from "@/features/pagos/dominio";
import type { TarifaRegistrada } from "@/features/pagos/administracion-tarifas";
import { consultaRecaudos } from "@/features/pagos/reporte-recaudos";
import { ReporteRecaudos } from "@/features/pagos/reporte-recaudos-ui";
import { ReporteCartera } from "@/features/pagos/reporte-cartera-ui";
import { consultaEgresos, type Egreso } from "@/features/pagos/egresos";
import { GestionEgresos } from "@/features/pagos/egresos-ui";
import { BalanceFinanciero } from "@/features/pagos/balance-ui";
import type { AperturaCaja } from "@/features/pagos/balance-financiero";
import type { Cierre } from "@/features/pagos/cierres";
import { CierresAnuales } from "@/features/pagos/cierres-ui";

const estados = ["Todos", "Registrados", "Anulados"] as const;
export const roles: Record<Rol, string> = {
  admin: "Administrador",
  tesorero: "Tesorero",
  contador: "Contador",
  consulta: "Consulta",
};
type Seccion = "Recibos" | "Tarifas" | "Egresos" | "Reportes" | "Cuenta";

export function Mas({
  perfil,
  rol,
  recibos,
  egresosSimulados,
  guardarEgresosSimulados,
  aperturaDemo,
  guardarAperturaDemo,
  cierresDemo,
  guardarCierresDemo,
  titulares,
  persistente,
  produccion = false,
  cajaProduccion = false,
  tarifaVigente,
  administracionTarifas,
  asignar,
  revertir,
}: {
  perfil?: Rol;
  rol: Rol;
  recibos: Recibo[];
  egresosSimulados: Egreso[];
  guardarEgresosSimulados: (egresos: Egreso[]) => void;
  aperturaDemo?: AperturaCaja;
  guardarAperturaDemo: (apertura: AperturaCaja) => void;
  cierresDemo: Cierre[];
  guardarCierresDemo: (cierres: Cierre[]) => void;
  titulares: Titular[];
  persistente: boolean;
  produccion?: boolean;
  cajaProduccion?: boolean;
  tarifaVigente?: number;
  administracionTarifas?: { historial: TarifaRegistrada[]; hoy: string };
  asignar: (rol: Rol) => void;
  revertir: (recibo: Recibo, motivo: string) => void;
}) {
  const [seccion, seleccionar] = useState<Seccion>("Recibos");
  const [reporte, seleccionarReporte] = useState<
    "Recaudos" | "Cartera" | "Balance" | "Cierres"
  >("Recaudos");
  const [consulta, escribir] = useState("");
  const [estado, filtrar] = useState<(typeof estados)[number]>("Todos");
  const [pagina, cargarPagina] = useState<PaginaRecibos>();
  const [cursores, guardarCursores] = useState<(string | undefined)[]>([
    undefined,
  ]);
  const [cargando, ocupar] = useState(produccion);
  const [transicion, iniciarTransicion] = useTransition();
  const debounceBusqueda = useRef(false);
  const actualizando = cargando || transicion;
  const [error, indicarError] = useState("");
  const [revision, actualizar] = useState(0);
  const cursor = cursores.at(-1);
  function recargar() {
    debounceBusqueda.current = false;
    ocupar(true);
    indicarError("");
    actualizar((n) => n + 1);
  }
  function cambiarBusqueda(q: string) {
    debounceBusqueda.current = true;
    escribir(q);
    guardarCursores([undefined]);
    if (produccion) {
      ocupar(true);
      indicarError("");
    }
  }
  function cambiarEstado(e: typeof estado) {
    if (estado === e) return;
    debounceBusqueda.current = false;
    filtrar(e);
    guardarCursores([undefined]);
    if (produccion) {
      ocupar(true);
      indicarError("");
    }
  }
  useEffect(() => {
    if (!produccion || seccion !== "Recibos") return;
    let cancelado = false;
    const espera = debounceBusqueda.current ? 250 : 0;
    debounceBusqueda.current = false;
    const demora = setTimeout(async () => {
      try {
        const r = await consultarRecibosProduccion({
          busqueda: consulta,
          estado,
          cursor,
        });
        if (cancelado) return;
        iniciarTransicion(() => {
          if (r.ok) cargarPagina(r.pagina);
          else indicarError(r.mensaje);
          ocupar(false);
        });
      } catch {
        if (!cancelado) {
          indicarError("No se pudo consultar el historial. Reintenta.");
          ocupar(false);
        }
      }
    }, espera);
    return () => {
      cancelado = true;
      clearTimeout(demora);
    };
  }, [produccion, seccion, consulta, estado, cursor, revision]);
  const puedeVerTarifa = tarifaVigente !== undefined;
  const puedeVerReportes = consultaRecaudos(rol);
  const secciones = [
    { nombre: "Recibos" as const, Icon: ReceiptText },
    ...(consultaEgresos(rol)
      ? [{ nombre: "Egresos" as const, Icon: WalletCards }]
      : []),
    ...(puedeVerTarifa
      ? [{ nombre: "Tarifas" as const, Icon: Settings2 }]
      : []),
    ...(puedeVerReportes
      ? [{ nombre: "Reportes" as const, Icon: ChartNoAxesCombined }]
      : []),
    { nombre: "Cuenta" as const, Icon: CircleUserRound },
  ];
  const coincidencias = recibos.filter((r) =>
    buscar(r.nombre + " " + r.numero).includes(buscar(consulta)),
  );
  const cantidades =
    produccion && pagina
      ? pagina.cantidades
      : {
          Todos: coincidencias.length,
          Registrados: coincidencias.filter((r) => !r.reverso).length,
          Anulados: coincidencias.filter((r) => !!r.reverso).length,
        };
  const visiblesLocales = coincidencias.filter(
    (r) =>
      estado === "Todos" || (estado === "Anulados" ? !!r.reverso : !r.reverso),
  );
  const visibles = produccion ? (pagina?.recibos ?? []) : visiblesLocales;
  const resultados = produccion ? (pagina?.resultados ?? 0) : visibles.length;
  const total = produccion ? (pagina?.total ?? 0) : recibos.length;
  return (
    <section className="mas">
      <div
        className={`mas-navegacion${secciones.length >= 4 ? " mas-navegacion-cuatro" : ""}${secciones.length === 5 ? " mas-navegacion-cinco" : ""}`}
        role="group"
        aria-label="Secciones de Más"
      >
        {secciones.map(({ nombre, Icon }) => (
          <button
            key={nombre}
            type="button"
            aria-pressed={seccion === nombre}
            onClick={() => {
              seleccionar(nombre);
              if (produccion && nombre === "Recibos" && nombre !== seccion)
                recargar();
            }}
          >
            <Icon size={19} aria-hidden />
            {nombre}
          </button>
        ))}
      </div>
      {seccion === "Recibos" ? (
        <section className="mas-recibos" aria-labelledby="titulo-recibos">
          <div className="mas-encabezado">
            <h2 id="titulo-recibos">Historial de recibos</h2>
            {!produccion && (
              <small>{persistente ? "Práctica" : "Simulación"}</small>
            )}
          </div>
          <label className="mas-busqueda">
            <span>Buscar recibo</span>
            <div>
              <Search size={20} aria-hidden />
              <input
                type="search"
                placeholder="Nombre o número de recibo"
                value={consulta}
                maxLength={160}
                onChange={(e) => cambiarBusqueda(e.target.value)}
              />
            </div>
          </label>
          <div
            className="mas-filtros"
            role="group"
            aria-label="Estado del recibo"
          >
            {estados.map((e) => (
              <button
                key={e}
                aria-pressed={estado === e}
                onClick={() => cambiarEstado(e)}
              >
                {e === "Registrados" && !persistente ? "Simulados" : e}{" "}
                <span>{cantidades[e]}</span>
              </button>
            ))}
          </div>
          <p className="mas-conteo" role="status">
            {produccion && actualizando
              ? "Consultando recibos…"
              : error
                ? "Consulta no disponible"
                : `${resultados} ${resultados === 1 ? "recibo" : "recibos"}`}
          </p>
          {error && (
            <div className="aviso" role="alert">
              {error}{" "}
              <Button variant="outline" onClick={recargar}>
                Reintentar
              </Button>
            </div>
          )}
          {visibles.length ? (
            <div
              className={
                "mas-lista-recibos" +
                (actualizando ? " resultados-en-actualizacion" : "")
              }
              aria-busy={actualizando}
            >
              {visibles.map((r) => (
                <Comprobante
                  historial={recibos}
                  key={r.numero}
                  r={r}
                  persistente={persistente}
                  rol={
                    produccion && (!cajaProduccion || actualizando || !!error)
                      ? "consulta"
                      : rol
                  }
                  produccion={produccion}
                  alAnular={produccion ? recargar : undefined}
                  revertir={(motivo) => revertir(r, motivo)}
                />
              ))}
            </div>
          ) : !actualizando && !error ? (
            <div className="mas-vacio">
              <ReceiptText size={28} aria-hidden />
              <h3>{total ? "Sin resultados" : "Aún no hay recibos"}</h3>
              <p>
                {total
                  ? "Prueba con otro nombre, número o estado."
                  : produccion
                    ? cajaProduccion
                      ? "Los nuevos cobros aparecerán aquí. Los pagos históricos están en la ficha del titular."
                      : "Los recibos nuevos aparecerán al habilitar la caja. Los pagos históricos se pueden consultar en la ficha del titular."
                    : "Los cobros registrados aparecerán aquí."}
              </p>
              {total > 0 && (
                <Button
                  variant="outline"
                  onClick={() => {
                    cambiarBusqueda("");
                    cambiarEstado("Todos");
                  }}
                >
                  Limpiar filtros
                </Button>
              )}
            </div>
          ) : null}
          {produccion && pagina && pagina.resultados > 0 && (
            <div
              className="paginacion-directorio"
              role="group"
              aria-label="Página de recibos"
            >
              <Button
                variant="outline"
                disabled={actualizando || !!error || cursores.length === 1}
                onClick={() => {
                  ocupar(true);
                  guardarCursores((c) => c.slice(0, -1));
                }}
              >
                Anterior
              </Button>
              <span>
                {pagina.desde}–{pagina.desde + pagina.recibos.length - 1} de{" "}
                {pagina.resultados}
              </span>
              <Button
                variant="outline"
                disabled={actualizando || !!error || !pagina.siguiente}
                onClick={() => {
                  ocupar(true);
                  guardarCursores((c) => [...c, pagina.siguiente]);
                }}
              >
                Siguiente
              </Button>
            </div>
          )}
        </section>
      ) : seccion === "Egresos" && consultaEgresos(rol) ? (
        <GestionEgresos
          rol={rol}
          persistente={persistente}
          simulados={egresosSimulados}
          guardarSimulados={guardarEgresosSimulados}
          cierresDemo={cierresDemo}
        />
      ) : seccion === "Reportes" && puedeVerReportes ? (
        <>
          <div className="reporte-cabecera">
            <h2
              id={
                reporte === "Recaudos"
                  ? "titulo-reporte"
                  : reporte === "Cartera"
                    ? "titulo-cartera-reporte"
                    : reporte === "Balance"
                      ? "titulo-balance"
                      : "titulo-cierres"
              }
            >
              {reporte === "Recaudos"
                ? "Recaudos y movimientos"
                : reporte === "Cartera"
                  ? "Cartera y morosidad"
                  : reporte === "Balance"
                    ? "Balance financiero"
                    : "Cierres anuales"}
            </h2>
            <label className="reporte-selector">
              <span>Tipo de reporte</span>
              <select
                value={reporte}
                onChange={(e) =>
                  seleccionarReporte(e.target.value as typeof reporte)
                }
              >
                <option value="Recaudos">Recaudos</option>
                <option value="Cartera">Cartera y morosidad</option>
                <option value="Balance">Balance financiero</option>
                <option value="Cierres">Cierres anuales</option>
              </select>
            </label>
          </div>
          {reporte === "Recaudos" ? (
            <ReporteRecaudos recibos={recibos} persistente={persistente} />
          ) : reporte === "Cartera" ? (
            <ReporteCartera titulares={titulares} persistente={persistente} />
          ) : reporte === "Balance" ? (
            <BalanceFinanciero
              recibos={recibos}
              egresos={egresosSimulados}
              persistente={persistente}
              rol={rol}
              aperturaDemo={aperturaDemo}
              guardarAperturaDemo={guardarAperturaDemo}
            />
          ) : (
            <CierresAnuales
              rol={rol}
              persistente={persistente}
              recibos={recibos}
              egresos={egresosSimulados}
              aperturaDemo={aperturaDemo}
              cierresDemo={cierresDemo}
              guardarDemo={guardarCierresDemo}
            />
          )}
        </>
      ) : seccion === "Tarifas" ? (
        produccion && rol === "admin" ? (
          <TarifasProduccion />
        ) : !produccion && rol === "admin" && administracionTarifas ? (
          <AdministracionTarifas
            tarifas={administracionTarifas.historial}
            hoy={administracionTarifas.hoy}
          />
        ) : (
          <section
            className="caja tarifas"
            aria-labelledby="titulo-tarifa-consulta"
          >
            <h2 id="titulo-tarifa-consulta">Tarifa de anualidad</h2>
            <div className="tarifas-cabecera">
              <p>Valor vigente por punto</p>
              <strong>{cop(tarifaVigente ?? 0)}</strong>
            </div>
            <p className="pista">
              {produccion
                ? "El administrador puede registrar cambios de tarifa."
                : "El administrador puede registrar cambios de tarifa."}
            </p>
          </section>
        )
      ) : (
        <section className="mas-cuenta" aria-labelledby="titulo-cuenta">
          <h2 id="titulo-cuenta">Mi cuenta</h2>
          <div className="caja mas-perfil">
            <div className="mas-identidad">
              <span className="mas-icono">
                <CircleUserRound size={25} aria-hidden />
              </span>
              <div>
                <b>{roles[rol]}</b>
                <small>{perfil ? "Sesión activa" : "Rol de prueba"}</small>
              </div>
            </div>
            {perfil ? (
              <form action={salir}>
                <Button type="submit" variant="outline" className="w-full">
                  <LogOut size={19} aria-hidden />
                  Cerrar sesión
                </Button>
              </form>
            ) : (
              <label>
                Rol de prueba
                <select
                  value={rol}
                  onChange={(e) => asignar(e.target.value as Rol)}
                >
                  {(Object.keys(roles) as Rol[]).map((r) => (
                    <option value={r} key={r}>
                      {roles[r]}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <details className="ayuda mas-ayuda instalar-hato">
            <summary>
              Instalar en el teléfono <ChevronDown size={20} aria-hidden />
            </summary>
            <div>
              <h3>En Android</h3>
              <p>
                Abre la aplicación en Chrome. Toca los tres puntos, elige
                «Añadir a pantalla de inicio» y pulsa «Instalar».
              </p>
              <h3>En iPhone</h3>
              <p>
                Abre la aplicación en Safari. Toca «Compartir», luego «Agregar a
                inicio» y confirma con «Agregar».
              </p>
              <p>
                Abre el icono por primera vez con internet. Si después pierdes
                la señal, podrás volver a conectarte desde allí. Los cobros
                requieren conexión.
              </p>
              <p className="fallo-cache" role="alert">
                No se pudo preparar la pantalla sin conexión. Abre de nuevo la
                aplicación cuando tengas buena señal.
              </p>
            </div>
          </details>
          <details className="ayuda mas-ayuda">
            <summary>
              Ayuda y funcionamiento <ChevronDown size={20} aria-hidden />
            </summary>
            <div>
              <h3>{produccion ? "Cobros y recibos" : "Modo de práctica"}</h3>
              <p>
                {produccion
                  ? cajaProduccion
                    ? "Cada cobro genera un recibo. Si se anula, puedes consultar el motivo en el historial de recibos."
                    : "Puedes consultar los saldos y recibos. Los cobros están desactivados."
                  : persistente
                    ? "Los datos son ficticios. Los recibos de práctica se conservan después de cerrar sesión."
                    : "Elige un titular ficticio y selecciona cuotas para practicar. La simulación se borra al recargar la página."}{" "}
                {!produccion && "No ingreses datos personales."}
              </p>
              <h3>Cómo leer la ficha</h3>
              <p>
                «Sin información» indica que falta evidencia. «No aplica» indica
                que el punto no tenía obligación ese año. Ninguno se suma al
                total pendiente.
              </p>
            </div>
          </details>
        </section>
      )}
    </section>
  );
}
