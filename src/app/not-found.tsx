import Link from "next/link";
import { Paisaje } from "@/components/paisaje";
export default function NoEncontrada() {
  return (
    <main className="acceso">
      <div className="resumen">
        <Paisaje />
        <div>
          <p>Acueducto Hato</p>
          <h1>Página no encontrada</h1>
        </div>
      </div>
      <section>
        <p>El enlace puede estar incompleto o haber cambiado.</p>
        <Link href="/">Volver al inicio</Link>
      </section>
    </main>
  );
}
