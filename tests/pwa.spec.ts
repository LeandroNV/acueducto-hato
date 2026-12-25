import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

test("instalación y arranque sin señal usan solo recursos públicos", async ({
  page,
  context,
}) => {
  await page.goto("/");
  const manifest = await page
    .locator('link[rel="manifest"]')
    .first()
    .getAttribute("href");
  expect(manifest).toBeTruthy();
  const datos = await (await page.request.get(manifest!)).json();
  expect(datos.display).toBe("standalone");
  expect(datos.start_url).toBe("/");
  for (const icono of datos.icons) {
    const png = await page.request.get(icono.src);
    expect(png.headers()["content-type"]).toBe("image/png");
    const buffer = await png.body();
    expect(buffer.readUInt32BE(16)).toBe(parseInt(icono.sizes));
  }
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.getByRole("button", { name: "Más" }).click();
  await page.getByRole("button", { name: "Cuenta" }).click();
  await page.getByText("Instalar en el teléfono").click();
  await expect(page.getByText("En iPhone")).toBeVisible();
  await page.goto("/acceso");
  await page.evaluate(async () => {
    await fetch("/reportes/cartera", { method: "POST" });
    await fetch("/reportes/balance");
  });
  const recursos = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const nombre of await caches.keys()) {
      const cache = await caches.open(nombre);
      for (const r of await cache.keys()) urls.push(new URL(r.url).pathname);
    }
    return urls.sort();
  });
  expect(recursos).toEqual([
    "/hato-180.png",
    "/hato-192.png",
    "/hato-512.png",
    "/reconexion.js",
    "/sin-conexion.html",
  ]);
  await context.setOffline(true);
  try {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Sin conexión" }),
    ).toBeVisible();
    await expect(page.getByText("Amalia", { exact: false })).toHaveCount(0);
    await page.getByRole("button", { name: "Volver a intentar" }).click();
    await expect(page.getByRole("status")).toContainText("Aún no");
  } finally {
    await context.setOffline(false);
  }
  await expect(page.getByRole("searchbox")).toBeVisible({ timeout: 20000 });
});

test("una caída durante el cobro conserva el importe y no reenvía pagos", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const boton = (name: string | RegExp) => page.getByRole("button", { name });
  await boton("Cobrar").click();
  await boton(/Elena/).click();
  for (const c of await page.getByRole("checkbox").all()) await c.check();
  await boton("Siguiente").click();
  const recibido = page.getByLabel("Dinero recibido");
  await recibido.fill("85000");
  const importe = await recibido.inputValue();
  let envios = 0;
  page.on("request", (r) => {
    if (r.method() === "POST") envios++;
  });
  await context.setOffline(true);
  try {
    await expect(boton("Volver a intentar")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(boton("Volver a intentar")).toBeVisible();
    await expect(page.locator("dialog:modal").last()).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
  await expect(boton("Volver a intentar")).toBeHidden();
  await expect(recibido).toHaveValue(importe);
  expect(envios).toBe(0);
});
