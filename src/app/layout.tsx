import "@fontsource-variable/nunito-sans/index.css";
import "./globals.css";
export const metadata = { title: "Acueducto Hato", robots: { index: false } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CO">
      <body>{children}</body>
    </html>
  );
}
