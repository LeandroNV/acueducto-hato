import "@fontsource-variable/nunito-sans/index.css";
import "./globals.css";
import { proyectoProduccion, proyectoDev } from "@/features/acceso/entorno";
export function generateMetadata() {
  const proyecto = process.env.APPWRITE_PROJECT_ID;
  const entorno =
    process.env.HATO_MODO !== "appwrite"
      ? "Demostración"
      : proyecto === proyectoProduccion
        ? "Producción"
        : proyecto === proyectoDev
          ? "Desarrollo"
          : "Acceso";
  return { title: `Acueducto Hato · ${entorno}`, robots: { index: false } };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CO">
      <body>{children}</body>
    </html>
  );
}
