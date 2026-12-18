const dominioTecnico = "acueducto-hato.example.com";

// El nombre de usuario se traduce a una identidad interna de Appwrite.
// Crear esa cuenta y concederle un rol son operaciones administrativas separadas.
export function correoTecnico(usuario: unknown): string | null {
  if (typeof usuario !== "string") return null;
  const normalizado = usuario.trim().toLowerCase();
  if (!/^[a-z][a-z0-9-]{2,31}$/.test(normalizado)) return null;
  return `${normalizado}@${dominioTecnico}`;
}
