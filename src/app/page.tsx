import Panel from "./panel";
import { muestra } from "@/features/titulares/demo";
import { perfil } from "@/features/acceso/sesion";
import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function Page() {
  const modo = process.env.HATO_MODO ?? "demo";
  if (modo === "demo") return <Panel datos={muestra} />;
  const rol = await perfil();
  if (!rol || rol === "denegado") redirect("/acceso");
  return <Panel datos={muestra} perfil={rol} />;
}
