import "server-only";
import { connection } from "next/server";
import { proyectoProduccion, proyectoDev } from "@/features/acceso/entorno";

export async function metadatosEntorno() {
  await connection();
  const proyecto = process.env.APPWRITE_PROJECT_ID;
  const entorno =
    process.env.HATO_MODO !== "appwrite"
      ? "Demostración"
      : proyecto === proyectoProduccion
        ? ""
        : proyecto === proyectoDev
          ? "Práctica"
          : "Acceso";
  return {
    title: entorno ? `Acueducto Hato · ${entorno}` : "Acueducto Hato",
    robots: { index: false },
  };
}
