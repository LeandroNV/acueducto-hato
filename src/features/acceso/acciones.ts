"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { config, cuenta } from "./sesion";
import { proyectoProduccion } from "./entorno";
import { correoTecnico } from "./usuario";
export async function entrar(_: string, datos: FormData) {
  const cfg = config();
  if (!cfg) return "El acceso todavía no está configurado.";
  const produccion = cfg.project === proyectoProduccion;
  const email = produccion
    ? correoTecnico(datos.get("usuario"))
    : datos.get("email");
  const entrada = z
    .object({ email: z.email().max(254), password: z.string().min(1).max(256) })
    .safeParse({ email, password: datos.get("password") });
  if (!entrada.success)
    return produccion
      ? "Revisa el nombre de usuario y escribe tu contraseña."
      : "Revisa el correo y escribe tu contraseña.";
  try {
    const session = await cuenta().createEmailPasswordSession(entrada.data);
    if (!session.secret) return "No se pudo abrir la sesión.";
    (await cookies()).set(cfg.cookie, session.secret, {
      secure: true,
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      expires: new Date(session.expire),
    });
  } catch {
    return "No se pudo iniciar sesión. Revisa los datos y la conexión.";
  }
  redirect("/");
}
export async function salir() {
  const cfg = config();
  if (!cfg) redirect("/acceso");
  const jar = await cookies();
  const secret = jar.get(cfg.cookie)?.value;
  let fallo = false;
  if (secret) {
    try {
      await cuenta(secret).deleteSession({ sessionId: "current" });
    } catch {
      fallo = true;
    }
  }
  jar.set(cfg.cookie, "", {
    path: "/",
    secure: true,
    httpOnly: true,
    sameSite: "lax",
    maxAge: 0,
  });
  redirect(fallo ? "/acceso?revocacion=pendiente" : "/acceso");
}
