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
          <h1>Acueducto Hato</h1>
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
        {config()?.project === proyectoProduccion && (
          <p className="pista">Producción · Consulta privada</p>
        )}
        {aviso && (
          <p role="alert">
            Sesión local cerrada. No se pudo confirmar el cierre en Appwrite.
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
        ) : config() ? (
          <Formulario porUsuario={config()?.project === proyectoProduccion} />
        ) : (
          <>
            <p>El acceso del personal está pendiente de configuración.</p>
            {!process.env.HATO_MODO || process.env.HATO_MODO === "demo" ? (
              <Link href="/">Volver a la demostración</Link>
            ) : null}
          </>
        )}
      </section>
    </main>
  );
}
