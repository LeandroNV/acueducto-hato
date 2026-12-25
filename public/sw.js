// Solo recursos públicos. Cada nueva versión espera a que se cierren las pestañas.
const cacheHato = "hato-publico-v1";
const publicos = [
  "/sin-conexion.html",
  "/reconexion.js",
  "/hato-192.png",
  "/hato-512.png",
  "/hato-180.png",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheHato)
      .then((cache) =>
        cache.addAll(
          publicos.map(
            (path) =>
              new Request(path, {
                cache: "reload",
                credentials: "omit",
                redirect: "error",
              }),
          ),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const nombre of await caches.keys())
        if (nombre.startsWith("hato-publico-") && nombre !== cacheHato)
          await caches.delete(nombre);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.method === "GET" && request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(cacheHato);
        return (await cache.match("/sin-conexion.html")) || Response.error();
      }),
    );
  } else if (
    request.method === "GET" &&
    !url.search &&
    publicos.includes(url.pathname)
  ) {
    event.respondWith(
      caches
        .open(cacheHato)
        .then(
          async (cache) => (await cache.match(url.pathname)) || fetch(request),
        ),
    );
  }
});
