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
  await boton("Reportes").click();
  await expect(
    p.getByRole("heading", { name: "Recaudos y movimientos" }),
  ).toBeVisible();
  await expect(p.locator(".reporte-neto")).toContainText("$ 0");
  await expect(p.locator(".reporte-neto")).toContainText(
    "1 cobro · 1 anulación",
  );
  await expect(p.locator(".reporte-movimiento")).toHaveCount(2);
  await boton(/^Filtros$/).click();
  await p
    .getByRole("combobox", { name: "Movimiento", exact: true })
    .selectOption("Anulaciones");
  await boton("Aplicar filtros").click();
  await expect(p.locator(".reporte-movimiento")).toHaveCount(1);
  await expect(p.locator(".reporte-neto")).toContainText("100.000");
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  const exportacion = await p.request.get(
    "/reportes/recaudos?desde=2026-01-01&hasta=2026-12-31&metodo=Todos&tipo=Todos",
  );
  expect(exportacion.status()).toBe(403);
  await p
    .getByRole("combobox", { name: "Tipo de reporte" })
    .selectOption("Cartera");
  await expect(
    p.getByRole("heading", { name: "Cartera y morosidad" }),
  ).toBeVisible();
  await expect(p.locator(".reporte-neto")).toContainText("390.000");
  await boton(/^Filtros$/).click();
  await p.getByRole("searchbox", { name: "Buscar titular" }).fill("Elena");
  await boton("Aplicar filtros").click();
  await expect(p.locator(".reporte-neto")).toContainText("195.000");
  await expect(p.locator(".reporte-movimiento")).toHaveCount(1);
  await boton(/^Filtros$/).click();
  await p
    .getByRole("combobox", { name: "Vencimiento" })
    .selectOption("Vencidos");
  await boton("Aplicar filtros").click();
  await expect(p.locator(".reporte-neto")).toContainText("130.000");
  const detalleCartera = p.locator(".reporte-movimiento summary");
  await detalleCartera.focus();
  await detalleCartera.press("Enter");
  await expect(p.getByRole("heading", { name: "Obligaciones pendientes" })).toBeVisible();
  await expect(p.locator(".cartera-vencimiento").first()).toHaveText("Vencida");
  await detalleCartera.press("Enter");
  await expect(p.getByRole("heading", { name: "Obligaciones pendientes" })).toBeHidden();
  const carteraExcel = await p.request.post("/reportes/cartera", {
    data: {
      busqueda: "",
      anio: "Todos",
      concepto: "Todos",
      vencimiento: "Todos",
    },
  });
  expect(carteraExcel.status()).toBe(403);
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await p.getByRole("button", { name: "Cartera", exact: true }).click();
  await expect(boton(/Elena/)).toContainText("195.000");
});
