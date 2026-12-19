export async function descargarReporte(
  ruta: string,
  filtros: Record<string, string>,
  nombre: string,
  metodo: "GET" | "POST" = "GET",
) {
  const r = await fetch(
    metodo === "GET" ? `${ruta}?${new URLSearchParams(filtros)}` : ruta,
    {
      cache: "no-store",
      method: metodo,
      ...(metodo === "POST"
        ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(filtros),
          }
        : {}),
    },
  );
  if (!r.ok) throw Error("Descarga no disponible");
  const url = URL.createObjectURL(await r.blob());
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
