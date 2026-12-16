import { test, expect } from "@playwright/test";
for (const [width, height] of [
  [320, 568],
  [360, 640],
  [390, 844],
  [768, 1024],
  [1280, 800],
]) {
  test("Asistente " + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height });
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.goto("/");
    const boton = (name: string | RegExp) => p.getByRole("button", { name });
    await boton("Cobrar").click();
    await boton(/Elena/).click();
    for (const c of await p.getByRole("checkbox").all()) await c.check();
    for (let paso = 1; paso <= 4; paso++) {
      if (paso === 2) {
        await p.getByLabel("Dinero recibido").fill("200000");
        await p
          .getByLabel("Destino del excedente")
          .selectOption("Saldo a favor");
      }

      const info = await p
        .locator(".contenido")
        .evaluate((e) => [
          e.scrollHeight - e.clientHeight,
          e.scrollWidth - e.clientWidth,
        ]);
      const pie = await p.locator("dialog footer").boundingBox();
      expect(pie!.y + pie!.height).toBeLessThanOrEqual(height + 1);
      expect.soft(info).toEqual([0, 0]);
      if (paso < 4) await boton("Siguiente").click();
    }
    await boton("Anterior").click();
    await boton("Anterior").click();
    await expect(p.getByLabel("Dinero recibido")).toHaveValue("200000");
    await expect(p.getByLabel("Destino del excedente")).toHaveValue(
      "Saldo a favor",
    );
    await boton("Cerrar asistente").click();
    await expect(p.getByRole("dialog")).toHaveCount(0);
  });
}
