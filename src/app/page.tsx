import Panel from "./panel";
import { muestra } from "@/features/titulares/demo";
import { perfil } from "@/features/acceso/sesion";
import { leerPadronDev } from "@/infraestructura/appwrite/padron";
import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function Page() {
  const modo = process.env.HATO_MODO ?? "demo";
  if (modo === "demo") return <Panel datos={muestra} />;
  const rol = await perfil();
  if (!rol || rol === "denegado") redirect("/acceso");
  const datos = await leerPadronDev().catch(() => null);
  if (!datos) {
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
  return <Panel datos={datos} perfil={rol} />;
}
