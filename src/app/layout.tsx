import "@fontsource-variable/nunito-sans/index.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Conexion } from "./conexion";
export const metadata: Metadata = {
  title: "Acueducto Hato",
  description: "Gestión de titulares, pagos y cuentas del Acueducto Hato.",
  robots: { index: false },
  appleWebApp: {
    capable: true,
    title: "Acueducto Hato",
    statusBarStyle: "default",
  },
  icons: { apple: "/hato-180.png", icon: "/hato-192.png" },
};
export const viewport: Viewport = {
  themeColor: "#073c40",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CO">
      <body>
        {children}
        <Conexion />
      </body>
    </html>
  );
}
