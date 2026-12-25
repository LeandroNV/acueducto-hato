const boton = document.querySelector("button");
const estado = document.getElementById("estado");
async function comprobar(manual = false) {
  if (boton.disabled || document.hidden) return;
  boton.disabled = true;
  if (manual) estado.textContent = "Comprobando la conexión…";
  const control = new AbortController();
  const limite = setTimeout(() => control.abort(), 10000);
  try {
    const respuesta = await fetch("/red", {
      cache: "no-store",
      signal: control.signal,
    });
    if (
      respuesta.status === 204 &&
      respuesta.headers.get("x-hato-red") === "ok"
    ) {
      location.replace("/");
      return;
    }
  } catch {
    // Se reintenta solo la comprobación de red.
  } finally {
    clearTimeout(limite);
    boton.disabled = false;
  }
  if (manual)
    estado.textContent = "Aún no hay conexión. Seguiremos intentando.";
}
boton.addEventListener("click", () => comprobar(true));
window.addEventListener("online", () => comprobar());
document.addEventListener("visibilitychange", () => comprobar());
setInterval(() => comprobar(), 15000);
