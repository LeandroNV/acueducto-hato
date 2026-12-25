import { test, expect } from "@playwright/test";

test("solo el estado se restaura y la demo busca sin enviar datos", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?q=del%20rio&estado=pendientes");
  const main = page.getByRole("main");
  const input = main.getByRole("searchbox");
  await expect(input).toHaveValue("");
  await expect(page).toHaveURL(/\?estado=pendientes$/);
  await input.fill("del rio");
  await expect(page).toHaveURL(/\?estado=pendientes$/);
  await expect(main.getByRole("listitem")).toHaveCount(1);
  const entradas = await page.evaluate(() => history.length);
  let peticiones = 0;
  page.on("request", (r) => {
    if (
      r.method() === "POST" ||
      r.resourceType() === "fetch" ||
      r.resourceType() === "xhr"
    )
      peticiones++;
  });
  await input.fill("000.001");
  await expect(main.getByRole("listitem")).toHaveCount(1);
  await expect(page).toHaveURL(/\?estado=pendientes$/);
  await main.getByRole("button", { name: "Al día (2)" }).click();
  await expect(main.getByRole("status")).toContainText("0 resultados");
  await expect(input).toHaveValue("000.001");
  await main.getByRole("button", { name: "Limpiar búsqueda" }).click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await expect(main.getByRole("listitem")).toHaveCount(2);
  await expect(page).toHaveURL(/estado=al-dia/);
  expect(await page.evaluate(() => history.length)).toBe(entradas);
  expect(peticiones).toBe(0);
  await page.reload();
  await expect(
    main.getByRole("button", { name: "Al día (2)" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(main.getByRole("listitem")).toHaveCount(2);
});
for (const width of [320, 1440]) {
  test("Resumen, filtros y detalle a " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const main = page.getByRole("main");
    const banner = await main.locator(".resumen-inicio").boundingBox();
    const lista = await main.locator("ul").boundingBox();
    expect(banner!.width).toBeLessThanOrEqual(760);
    expect(banner!.x).toBeCloseTo(lista!.x, 0);
    expect(banner!.width).toBeCloseTo(lista!.width, 0);
    const boton = (name: string | RegExp) => page.getByRole("button", { name });
    await expect(
      main.getByText("3 de 5 titulares con saldo pendiente"),
    ).toBeVisible();
    await expect(main.getByText(/390.000/)).toBeVisible();
    await boton("Pendientes (3)").click();
    await expect(main.getByRole("listitem")).toHaveCount(3);
    await boton("Al día (2)").click();
    await expect(main.getByRole("listitem")).toHaveCount(2);
    const buscar = page.getByRole("searchbox", {
      name: "Buscar titular por nombre o cédula",
    });
    await buscar.fill("000001");
    await expect(main.getByRole("listitem")).toHaveCount(0);
    await boton("Todos (5)").click();
    await expect(main.getByRole("listitem")).toHaveCount(1);
    await boton(/Amalia/).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Estado de cuenta")).toBeVisible();
    await dialog.getByRole("button", { name: "Siguiente" }).click();
    await expect(
      dialog.getByRole("heading", { name: "Punto 2" }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Simular cobro" }).click();
    await expect(dialog.getByRole("checkbox")).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(buscar).toHaveValue("000001");
    await buscar.clear();
    await boton(/Bruno/).click();
    await dialog.getByRole("button", { name: "Siguiente" }).click();
    await dialog.getByRole("button", { name: "Cerrar ficha" }).click();
    await expect(dialog).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
