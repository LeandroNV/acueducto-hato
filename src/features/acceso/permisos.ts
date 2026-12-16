import type { Rol } from "../pagos/dominio";
type Miembro = { teamId: string; confirm: boolean; roles: string[] };
export function rolAceptado(equipo: string, miembros: Miembro[]): Rol | null {
  const roles =
    miembros.find((m) => m.confirm && m.teamId === equipo)?.roles ?? [];
  const validos = (
    ["admin", "tesorero", "contador", "consulta"] as const
  ).filter((r) => roles.includes(r));
  return validos.length === 1 ? validos[0] : null;
}
