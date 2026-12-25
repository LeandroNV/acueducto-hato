import { test, expect } from "@playwright/test";

test("protege páginas, actividad y reportes sin sesión", async ({
  request,
}) => {
  for (const [ruta, metodo, estado] of [
    ["/", "GET", 200],
    ["/acceso", "GET", 200],
    ["/acceso/actividad", "POST", 401],
    ["/reportes/cartera", "POST", 403],
    ["/reportes/recaudos", "GET", 403],
    ["/reportes/balance", "GET", 403],
    ["/reportes/cierre", "GET", 403],
  ] as const) {
    const respuesta = await request.fetch(ruta, { method: metodo });
    expect(respuesta.status(), ruta).toBe(estado);
    const cabeceras = respuesta.headers();
    expect(cabeceras["x-powered-by"]).toBeUndefined();
    expect(cabeceras["x-frame-options"]).toBe("DENY");
    expect(cabeceras["x-content-type-options"]).toBe("nosniff");
    expect(cabeceras["referrer-policy"]).toBe("no-referrer");
    expect(cabeceras["permissions-policy"]).toContain("camera=()");
    expect(cabeceras["strict-transport-security"]).toBe("max-age=31536000");
    const politica = cabeceras["content-security-policy"];
    expect(politica).toContain("frame-ancestors 'none'");
    expect(politica).toContain("form-action 'self'");
    expect(politica).not.toContain("unsafe-eval");
    if (estado === 403)
      expect(cabeceras["cache-control"]).toContain("no-store");
  }
});

test("el navegador carga la demo y el acceso sin infringir la política", async ({
  page,
}) => {
  const bloqueos: string[] = [];
  page.on("console", (mensaje) => {
    if (/content security policy/i.test(mensaje.text()))
      bloqueos.push(mensaje.type());
  });
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/");
  await page.getByRole("searchbox").fill("Amalia");
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
  await page.goto("/acceso");
  await expect(
    page.getByRole("heading", { name: "Acceso del personal" }),
  ).toBeVisible();
  expect(bloqueos).toEqual([]);
});
