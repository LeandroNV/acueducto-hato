import "server-only";
import { Account, Client, Query } from "node-appwrite";
import { cookies } from "next/headers";
import { rolAceptado } from "./permisos";

export const cookie = "__Host-hato";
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
  return { endpoint, project, team, key };
}
export function cuenta(secret?: string) {
  const cfg = config();
  if (!cfg) throw Error("Acceso sin configurar");
  const client = new Client().setEndpoint(cfg.endpoint).setProject(cfg.project);
  if (secret) client.setSession(secret);
  else client.setKey(cfg.key);
  return new Account(client);
}
export async function perfil() {
  const cfg = config();
  const secret = (await cookies()).get(cookie)?.value;
  if (!cfg || !secret) return null;
  try {
    const user = cuenta(secret);
    await user.get();
    const { memberships } = await user.listMemberships({
      queries: [Query.equal("teamId", cfg.team)],
    });
    return rolAceptado(cfg.team, memberships) ?? "denegado";
  } catch {
    return null;
  }
}
