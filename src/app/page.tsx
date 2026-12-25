import Panel from "./panel";
import { Suspense } from "react";
import { connection } from "next/server";
import { Waves } from "lucide-react";
import { muestra } from "@/features/titulares/demo";
import { salir } from "@/features/acceso/acciones";
import { Button } from "@/components/ui/button";
import { config, perfil, relojSesion } from "@/features/acceso/sesion";
import { AvisoSesion } from "@/features/acceso/aviso-sesion";
import { leerCatalogoProduccion } from "@/infraestructura/appwrite/padron-produccion";
import {
  filtrosDesdeURL,
  type ParametrosBusqueda,
} from "@/features/titulares/filtros-url";
import { proyectoProduccion } from "@/features/acceso/entorno";
import { leerPadronDev } from "@/infraestructura/appwrite/padron";
import {
  leerCaja,
  cajaProduccionHabilitada,
} from "@/infraestructura/appwrite/caja";
import { adjuntarCargos } from "@/features/pagos/cargos";
import { redirect } from "next/navigation";
export { metadatosEntorno as generateMetadata } from "./metadatos";
export default function Page({
  searchParams,
}: {
  searchParams: Promise<ParametrosBusqueda>;
}) {
  return (
    <Suspense fallback={<CargaInicial />}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

function CargaInicial() {
  return (
    <>
      <aside aria-hidden="true">
        <div className="marca">
          <span className="simbolo">
            <Waves size={24} />
          </span>
          <div>
            Acueducto Hato<small>Ramo · San Joaquín</small>
          </div>
        </div>
      </aside>
      <main className="columna-principal" aria-busy="true">
        <p aria-hidden="true" className="titulo-carga">Resumen del acueducto</p>
        <div
          className="resumen resumen-inicio carga-resumen"
          aria-hidden="true"
        />
        <div className="carga-controles" aria-hidden="true">
          <h2>Titulares</h2>
          <div className="carga-busqueda" />
          <div className="carga-filtros">
            <span />
            <span />
            <span />
          </div>
        </div>
        <p role="status" className="resultados-directorio">
          Cargando titulares…
        </p>
        <div className="carga-lista" aria-hidden="true">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} />
          ))}
        </div>
      </main>
    </>
  );
}

async function Contenido({
  searchParams,
}: {
  searchParams: Promise<ParametrosBusqueda>;
}) {
  await connection();
  const filtrosIniciales = filtrosDesdeURL(await searchParams);
  const modo = process.env.HATO_MODO ?? "demo";
  if (modo === "demo")
    return <Panel datos={muestra} filtrosIniciales={filtrosIniciales} />;
  const rol = await perfil();
  if (!rol || rol === "denegado") redirect("/acceso");
  const sesion = await relojSesion();
  if (!sesion) redirect("/acceso");
  return (
    <>
      <AvisoSesion {...sesion} />
      {await contenidoPrivado(rol, filtrosIniciales)}
    </>
  );
}

async function contenidoPrivado(
  rol: Exclude<Awaited<ReturnType<typeof perfil>>, null | "denegado">,
  filtrosIniciales: ReturnType<typeof filtrosDesdeURL>,
) {
  if (config()?.project === proyectoProduccion) {
    const directorio = await leerCatalogoProduccion().catch(() => null);
    if (!directorio)
      return (
        <main>
          <h1>Consulta no disponible</h1>
          <p role="alert">
            No se pudo cargar la lista de titulares. Inténtalo de nuevo o vuelve
            a iniciar sesión.
          </p>
          <form action={salir} className="mt-4">
            <Button type="submit" variant="outline">
              Cerrar sesión
            </Button>
          </form>
        </main>
      );
    return (
      <Panel
        datos={[]}
        perfil={rol}
        recibosPersistentes={[]}
        tarifaVigente={directorio.tarifa}
        produccion={directorio}
        cajaProduccion={cajaProduccionHabilitada()}
        filtrosIniciales={filtrosIniciales}
      />
    );
  }
  const lectura = await Promise.all([leerPadronDev(), leerCaja()]).catch(
    () => null,
  );
  if (!lectura) {
    return (
      <main>
        <h1>Titulares no disponibles</h1>
        <p role="alert">
          No se pudieron cargar los datos de práctica. Vuelve a cargar la página
          para reintentar.
        </p>
      </main>
    );
  }
  const [padron, caja] = lectura;
  const recibos = caja.recibos;
  const datos = padron.titulares
    .map((t) => adjuntarCargos(t, caja.cargos))
    .map(({ id, nombre, puntos, registros }) => ({
      id,
      nombre,
      puntos,
      registros,
    }));
  return (
    <Panel
      datos={datos}
      filtrosIniciales={filtrosIniciales}
      perfil={rol}
      recibosPersistentes={recibos}
      tarifaVigente={padron.tarifa.valor}
      administracionTarifas={
        rol === "admin"
          ? { historial: padron.tarifas, hoy: padron.dia }
          : undefined
      }
    />
  );
}
