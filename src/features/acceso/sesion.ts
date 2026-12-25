import "server-only";
import { cache } from "react";
import { Account, Client, Query, TablesDB } from "node-appwrite";
import { accesoCompartido } from "@/infraestructura/appwrite/sesiones-compartidas";
import { almacenAcceso } from "@/infraestructura/appwrite/control-acceso";
import { cookies } from "next/headers";
import { rolAceptado } from "./permisos";

import { cookieProyecto, proyectoProduccion } from "./entorno";
import { LimiteAcceso, Sesiones } from "./control";

// Compartido por los distintos paquetes de rutas de una instancia Node.
const proceso = globalThis as typeof globalThis & {
  hatoAcceso?: { sesiones: Sesiones; intentos: LimiteAcceso };
};
async function revocar(secreto: string) {
  await cuenta(secreto).deleteSession({ sessionId: "current" });
}
const local = (proceso.hatoAcceso ??= {
  intentos: new LimiteAcceso(),
  sesiones: new Sesiones(revocar),
});
const distribuido = () =>
  process.env.VERCEL === "1" || process.env.HATO_SESIONES === "compartidas";
export function config() {
  const {
    APPWRITE_ENDPOINT: endpoint,
    APPWRITE_PROJECT_ID: project,
    APPWRITE_TEAM_ID: team,
    APPWRITE_SESSION_KEY: key,
  } = process.env;
  if (
    process.env.HATO_MODO !== "appwrite" ||
    !endpoint ||
    !/^https:\/\/[a-z0-9-]+\.cloud\.appwrite\.io\/v1$/.test(endpoint) ||
    !project ||
    !team ||
    !key
  )
    return null;
  const cookie = cookieProyecto(project);
  if (!cookie) return null;
  if (
    distribuido() &&
    (!process.env.APPWRITE_ROWS_READ_KEY ||
      !process.env.APPWRITE_ROWS_WRITE_KEY ||
      process.env.APPWRITE_DATABASE_ID !== "acueducto" ||
      team !== "personal" ||
      endpoint !== "https://nyc.cloud.appwrite.io/v1")
  )
    return null;
  return { endpoint, project, team, key, cookie };
}
export function acceso(cfg: NonNullable<ReturnType<typeof config>>) {
  if (!distribuido()) return local;
  const db = (key: string) =>
    new TablesDB(
      new Client()
        .setEndpoint(cfg.endpoint)
        .setProject(cfg.project)
        .setKey(key),
    );
  return accesoCompartido(
    almacenAcceso(
      db(process.env.APPWRITE_ROWS_READ_KEY!),
      db(process.env.APPWRITE_ROWS_WRITE_KEY!),
      cfg.project === proyectoProduccion
        ? "control_acceso"
        : "control_acceso_dev",
    ),
    cfg.key,
    revocar,
  );
}
export function cuenta(secret?: string) {
  const cfg = config();
  if (!cfg) throw Error("Acceso sin configurar");
  const client = new Client().setEndpoint(cfg.endpoint).setProject(cfg.project);
  if (secret) client.setSession(secret);
  else client.setKey(cfg.key);
  return new Account(client);
}
const sesionActual = cache(async () => {
  const cfg = config();
  if (!cfg) return;
  return acceso(cfg).sesiones.consultar(
    (await cookies()).get(cfg.cookie)?.value,
  );
});
export const identidad = cache(async () => {
  const cfg = config();
  if (!cfg) return null;
  try {
    const secret = (await sesionActual())?.secreto;
    if (!secret) return null;
    const user = cuenta(secret);
    const [cuentaActual, { memberships }] = await Promise.all([
      user.get(),
      user.listMemberships({ queries: [Query.equal("teamId", cfg.team)] }),
    ]);
    const rol = rolAceptado(cfg.team, memberships);
    return rol ? { id: cuentaActual.$id, rol } : "denegado";
  } catch {
    return null;
  }
});

export async function relojSesion() {
  const sesion = await sesionActual();
  if (!sesion) return null;
  return { referencia: sesion.referencia, restante: sesion.vence - Date.now() };
}

export async function perfil() {
  const actor = await identidad();
  return actor === "denegado" ? actor : (actor?.rol ?? null);
}
