import Panel from "./panel";
import { muestra } from "@/features/titulares/demo";
import { salir } from "@/features/acceso/acciones";
import { Button } from "@/components/ui/button";
import { config, perfil } from "@/features/acceso/sesion";
import { leerDirectorioProduccion } from "@/infraestructura/appwrite/padron-produccion";
import { proyectoProduccion } from "@/features/acceso/entorno";
import { leerPadronDev } from "@/infraestructura/appwrite/padron";
import {
  leerCaja,
  cajaProduccionHabilitada,
} from "@/infraestructura/appwrite/caja";
import { adjuntarCargos } from "@/features/pagos/cargos";
import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function Page() {
  const modo = process.env.HATO_MODO ?? "demo";
  if (modo === "demo") return <Panel datos={muestra} />;
  const rol = await perfil();
  if (!rol || rol === "denegado") redirect("/acceso");
  if (config()?.project === proyectoProduccion) {
    const directorio = await leerDirectorioProduccion({
      busqueda: "",
      filtro: "Todos",
    }).catch(() => null);
    if (!directorio)
      return (
        <main>
          <h1>Consulta no disponible</h1>
          <p role="alert">
            No se pudo consultar el padrón de producción. Vuelve a iniciar
            sesión o reintenta.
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
      />
    );
  }
  const lectura = await Promise.all([leerPadronDev(), leerCaja()]).catch(
    () => null,
  );
  if (!lectura) {
    return (
      <main>
        <h1>Padrón no disponible</h1>
        <p role="alert">
          No se pudo consultar Appwrite Dev. Vuelve a cargar la página para
          reintentar.
        </p>
      </main>
    );
  }
  const [padron, caja] = lectura;
  const recibos = caja.recibos;
  const datos = padron.titulares
    .map((t) => adjuntarCargos(t, caja.cargos))
    .map(({ id, nombre, documento, puntos, registros }) => ({
      id,
      nombre,
      documento,
      puntos,
      registros,
    }));
  return (
    <Panel
      datos={datos}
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
