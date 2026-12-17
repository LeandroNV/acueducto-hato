import { test, expect } from "@playwright/test";
for (const width of [320, 768, 1024, 1440]) {
  test("Secciones sin desbordamiento " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto("/");
    for (const name of ["Cobrar", "Titulares", "Cartera", "Más", "Inicio"]) {
      await page.getByRole("button", { name, exact: true }).click();
      await expect(page.locator("nav [aria-current]")).toHaveText(name);
      if (name !== "Más") {
        const buscador = (await page
          .getByRole("searchbox")
          .locator("..")
          .boundingBox())!;
        const lista = (await page
          .locator("main .directorio ul")
          .boundingBox())!;
        expect(lista.width).toBeLessThanOrEqual(760);
        expect(buscador.x).toBeCloseTo(lista.x, 0);
        expect(buscador.width).toBeCloseTo(lista.width, 0);
        expect(lista.y).toBeGreaterThan(buscador.y + buscador.height);
        if (name === "Cartera" || name === "Inicio") {
          const banner = (await page
            .locator("main .resumen-inicio")
            .boundingBox())!;
          const paisaje = (await page
            .locator("main .resumen-inicio .paisaje")
            .boundingBox())!;
          expect(paisaje.width).toBeCloseTo(banner.width, 0);
          expect(paisaje.height).toBeCloseTo(banner.height, 0);
        }
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await page.getByRole("button", { name: "Titulares", exact: true }).click();
    await page.getByRole("button", { name: /Amalia/ }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Siguiente" })
      .click();
    await expect(page.getByRole("heading", { name: "Punto 2" })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
