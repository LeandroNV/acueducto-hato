"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { acceso, config, cuenta } from "./sesion";
import { proyectoProduccion } from "./entorno";
import { correoTecnico } from "./usuario";
export async function entrar(_: string, datos: FormData) {
  const cfg = config();
  if (!cfg)
    return "El acceso no está disponible. Inténtalo de nuevo más tarde.";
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
    const { sesiones, intentos } = acceso(cfg);
    const exito = await intentos.reservar(entrada.data.email.toLowerCase());
    if (!exito)
      return "Demasiados intentos. Espera unos minutos antes de volver a ingresar.";
    const session = await cuenta().createEmailPasswordSession(entrada.data);
    if (!session.secret) return "No se pudo abrir la sesión.";
    const jar = await cookies();
    const anterior = jar.get(cfg.cookie)?.value;
    let token: string;
    try {
      await exito();
      token = await sesiones.abrir(session.secret, Date.parse(session.expire));
    } catch {
      await cuenta(session.secret)
        .deleteSession({ sessionId: "current" })
        .catch(() => undefined);
      return "No se pudo guardar la sesión. Vuelve a intentarlo.";
    }
    if (anterior) await sesiones.cerrar(anterior).catch(() => undefined);
    jar.set(cfg.cookie, token, {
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
  const token = jar.get(cfg.cookie)?.value;
  let fallo = false;
  if (token) {
    try {
      await acceso(cfg).sesiones.cerrar(token);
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
