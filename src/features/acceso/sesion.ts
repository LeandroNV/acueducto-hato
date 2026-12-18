import "server-only";
import { cache } from "react";
import { Account, Client, Query } from "node-appwrite";
import { cookies } from "next/headers";
import { rolAceptado } from "./permisos";

import { cookieProyecto } from "./entorno";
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
  return { endpoint, project, team, key, cookie };
}
export function cuenta(secret?: string) {
  const cfg = config();
  if (!cfg) throw Error("Acceso sin configurar");
  const client = new Client().setEndpoint(cfg.endpoint).setProject(cfg.project);
  if (secret) client.setSession(secret);
  else client.setKey(cfg.key);
  return new Account(client);
}
export const identidad = cache(async () => {
  const cfg = config();
  if (!cfg) return null;
  const secret = (await cookies()).get(cfg.cookie)?.value;
  if (!secret) return null;
  try {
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

export async function perfil() {
  const actor = await identidad();
  return actor === "denegado" ? actor : (actor?.rol ?? null);
}
