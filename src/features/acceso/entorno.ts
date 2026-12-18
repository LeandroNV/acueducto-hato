export const proyectoDev = "6b243d14000182a6e3a0";
export const proyectoProduccion = "6b22e61c00061def4a46";

export function cookieProyecto(proyecto: string) {
  if (proyecto === proyectoDev) return "__Host-hato";
  if (proyecto === proyectoProduccion) return "__Host-hato-produccion";
  return null;
}
