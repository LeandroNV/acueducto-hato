import { test, expect } from "@playwright/test";
for (const width of [320, 768, 1024, 1440]) {
  test("Secciones sin desbordamiento " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto("/");
    for (const name of ["Titulares", "Cartera", "Más", "Inicio"]) {
      await page.getByRole("button", { name, exact: true }).click();
      await expect(page.locator("nav [aria-current]")).toHaveText(name);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await page.getByRole("button", { name: "Titulares", exact: true }).click();
    await page.getByRole("button", { name: /Amalia/ }).click();
    await expect(page.getByRole("heading", { name: "Punto 2" })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
