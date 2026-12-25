import { Paisaje } from "@/components/paisaje";
import { Waves } from "lucide-react";
import { proyectoProduccion } from "@/features/acceso/entorno";
import { config, perfil } from "@/features/acceso/sesion";
import { salir } from "@/features/acceso/acciones";
import { Formulario } from "@/features/acceso/formulario";
import { Button } from "@/components/ui/button";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
export { metadatosEntorno as generateMetadata } from "../metadatos";
export default function Acceso(props: {
  searchParams: Promise<{ revocacion?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="acceso">
          <p aria-hidden="true" className="titulo-carga">Acueducto Hato</p>
          <p role="status">Comprobando sesión…</p>
        </main>
      }
    >
      <ContenidoAcceso {...props} />
    </Suspense>
  );
}
async function ContenidoAcceso({
  searchParams,
}: {
  searchParams: Promise<{ revocacion?: string }>;
}) {
  await connection();
  const [rol, params] = await Promise.all([perfil(), searchParams]);
  if (rol && rol !== "denegado") redirect("/");
  const cfg = config();
  const aviso = params.revocacion === "pendiente";
  return (
    <main className="acceso">
      <div className="resumen">
        <Paisaje />
        <div>
          <Waves size={36} aria-hidden />
          <h1>Acueducto Hato</h1>
          <p>Ramo · San Joaquín</p>
        </div>
      </div>
      <section>
        <h2>Acceso del personal</h2>
        {cfg && cfg.project !== proyectoProduccion && (
          <p className="pista">Práctica con datos ficticios</p>
        )}
        {aviso && (
          <p role="alert">
            Cerraste sesión en este dispositivo. No se pudo confirmar el cierre
            en el servidor.
          </p>
        )}
        {rol === "denegado" ? (
          <form action={salir} className="caja">
            <p>
              Esta cuenta no tiene un rol habilitado. Solicita acceso al
              administrador.
            </p>
            <Button type="submit">Cerrar sesión</Button>
          </form>
        ) : cfg ? (
          <Formulario porUsuario={cfg.project === proyectoProduccion} />
        ) : (
          <>
            <p>El acceso no está disponible. Inténtalo de nuevo más tarde.</p>
            {!process.env.HATO_MODO || process.env.HATO_MODO === "demo" ? (
              <Link href="/">Volver a la demostración</Link>
            ) : null}
          </>
        )}
      </section>
    </main>
  );
}
