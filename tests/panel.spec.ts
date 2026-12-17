import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
for (const width of [320, 360, 1280]) {
  test("Consulta y simulación " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    async function verificar() {
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
      ).toEqual([]);
    }
    await verificar();
    await page.getByRole("button", { name: "Titulares", exact: true }).click();
    await page.getByRole("searchbox").fill("rio");
    await page.getByRole("button", { name: /Amalia/ }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Siguiente" })
      .click();
    await expect(page.getByText("No aplica")).toBeVisible();
    await verificar();
    await page.getByRole("button", { name: "Simular cobro" }).click();
    await page.getByRole("checkbox").first().check();
    await expect(page.getByRole("dialog").getByRole("status")).toContainText(
      "65.000",
    );
    await page.getByRole("checkbox").last().check();
    await expect(page.getByRole("dialog").getByRole("status")).toContainText(
      "130.000",
    );
    await verificar();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Cartera" }).click();
    await expect(page.getByRole("status")).toContainText("3 resultados");
  });
}
