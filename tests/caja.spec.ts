import { test, expect } from "@playwright/test";
test("abono, vueltas, cambio de rol y reversión", async ({ page: p }) => {
  await p.setViewportSize({ width: 320, height: 780 });
  await p.goto("/");
  const boton = (name: string | RegExp) => p.getByRole("button", { name });
  await boton("Cobrar").click();
  await boton(/Elena/).click();
  for (const c of await p.getByRole("checkbox").all()) await c.check();
  await boton("Siguiente").click();
  await p.getByLabel("Dinero recibido").fill("120000");
  await p.getByLabel("Valor a abonar").fill("100000");
  await boton("Siguiente").click();
  await expect(p.getByLabel(/Punto 1 · 2024/)).toHaveValue("65000");
  await expect(p.getByLabel(/Punto 1 · 2025/)).toHaveValue("35000");
  await boton("Siguiente").click();
  await expect(p.locator(".balance")).toContainText("20.000");
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);

  await boton("Confirmar simulación").click();
  await expect(
    p.getByRole("heading", { name: "Historial de recibos" }),
  ).toBeVisible();
  await p.getByRole("searchbox", { name: "Buscar recibo" }).fill("Elena");
  await expect(p.locator(".recibo-fila")).toHaveCount(1);
  await p.locator(".recibo-fila").click();
  await expect(boton("Anular recibo")).toHaveCount(0);
  await boton("Cuenta").click();
  await p.getByLabel("Rol de prueba").selectOption("contador");
  await expect(boton("Cobrar")).toHaveCount(0);
  await boton("Recibos").click();
  await p.locator(".recibo-fila").click();
  await boton("Anular recibo").click();
  await expect(boton("Siguiente")).toBeDisabled();
  await p.getByLabel("Motivo obligatorio").fill("Duplicado");
  await boton("Siguiente").click();
  await boton("Anterior").click();
  await expect(p.getByLabel("Motivo obligatorio")).toHaveValue("Duplicado");
  await boton("Siguiente").click();
  await boton("Confirmar anulación").click();
  await expect(p.locator("article")).toContainText("Duplicado");
  await boton("Anulados 1").click();
  await expect(p.locator("article")).toHaveCount(1);
  await boton("Simulados 0").click();
  await expect(p.getByText("Sin resultados")).toBeVisible();
  await boton("Limpiar filtros").click();
  await expect(p.locator("article")).toHaveCount(1);
  await boton("Cartera").click();
  await expect(boton(/Elena/)).toContainText("195.000");
});
