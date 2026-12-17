import Panel from "./panel";
import { muestra } from "@/features/titulares/demo";
import { perfil } from "@/features/acceso/sesion";
import { leerPadronDev } from "@/infraestructura/appwrite/padron";
import { leerRecibosDev } from "@/infraestructura/appwrite/caja";
import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function Page() {
  const modo = process.env.HATO_MODO ?? "demo";
  if (modo === "demo") return <Panel datos={muestra} />;
  const rol = await perfil();
  if (!rol || rol === "denegado") redirect("/acceso");
  const lectura = await Promise.all([leerPadronDev(), leerRecibosDev()]).catch(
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
  const [padron, recibos] = lectura;
  const datos = padron.titulares.map(
    ({ id, nombre, documento, puntos, registros }) => ({
      id,
      nombre,
      documento,
      puntos,
      registros,
    }),
  );
  return (
    <Panel
      datos={datos}
      perfil={rol}
      recibosPersistentes={recibos}
      tarifaVigente={padron.tarifa.valor}
    />
  );
}
