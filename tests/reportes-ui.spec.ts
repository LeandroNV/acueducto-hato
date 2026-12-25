import { test, expect } from "@playwright/test";

test("acceso directo al contenido y regreso desde un enlace incorrecto", async ({
  page,
}) => {
  await page.goto("/");
  const salto = page.getByRole("link", { name: "Saltar al contenido" });
  await expect(salto).toBeAttached();
  await page.keyboard.press("Tab");
  await expect(salto).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.goto("/ruta-inexistente");
  await expect(
    page.getByRole("heading", { name: "Página no encontrada" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Volver al inicio" }).click();
  await expect(
    page.getByRole("heading", { name: "Resumen del acueducto" }),
  ).toBeVisible();
});

for (const width of [320, 390, 1280]) {
  test(
    "total visible y filtros de recaudos a " + width + " px",
    async ({ page }) => {
      await page.setViewportSize({ width, height: 640 });
      await page.goto("/");
      const boton = (name: string) =>
        page.getByRole("button", { name, exact: true });
      await boton("Más").click();
      await boton("Reportes").click();
      const total = page.locator(".reporte-neto");
      await expect(total).toBeInViewport({ ratio: 1 });
      if (width < 600) {
        const caja = await total.boundingBox();
        expect(caja!.y + caja!.height).toBeLessThanOrEqual(
          (await page.locator("nav").boundingBox())!.y,
        );
      }
      await expect(page.locator(".criterios-reporte")).toContainText(
        /\d{2}\/\d{2}\/\d{4}/,
      );
      await boton("Filtros").click();
      for (const campo of await page
        .locator('.reporte-filtros input[type="date"]')
        .all()) {
        expect((await campo.boundingBox())!.width).toBeGreaterThan(190);
      }
      await page
        .getByRole("combobox", { name: "Movimiento", exact: true })
        .selectOption("Anulaciones");
      await expect(page.locator(".criterios-reporte")).toContainText(
        "sin aplicar",
      );
      await boton("Aplicar filtros").click();
      await expect(boton("Filtros")).toBeFocused();
      await expect(page.locator(".criterios-reporte")).toContainText(
        "Anulaciones",
      );
      await expect(page.locator(".reporte-filtros")).toBeHidden();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    },
  );
}
