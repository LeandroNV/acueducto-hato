import { test, expect } from "@playwright/test";
test("balance móvil y apertura exclusiva del administrador", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  const boton = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await boton("Más").click();
  await boton("Reportes").click();
  await page
    .getByRole("combobox", { name: "Tipo de reporte" })
    .selectOption("Balance");
  await expect(
    page.getByRole("heading", { name: "Balance financiero" }),
  ).toBeVisible();
  await expect(boton("Registrar saldo inicial")).toHaveCount(0);
  await expect(page.locator(".reporte-neto")).toContainText(
    "Resultado del período",
  );
  await boton("Cuenta").click();
  await page.getByLabel("Rol de prueba").selectOption("admin");
  await boton("Reportes").click();
  await boton("Registrar saldo inicial").click();
  const corte = page.getByLabel("Fecha de corte");
  await corte.fill((await corte.getAttribute("max"))!);
  await page.getByLabel("Saldo total (COP)").fill("500000");
  await page.getByLabel("Referencia de conciliación").fill("Arqueo ficticio");
  await boton("Siguiente").click();
  await boton("Registrar apertura").click();
  await expect(page.locator(".reporte-neto")).toContainText("500.000");
  await expect(boton("Registrar saldo inicial")).toHaveCount(0);
  await boton("Egresos").click();
  await boton("Nuevo egreso").click();
  await page
    .getByLabel("Concepto", { exact: true })
    .fill("Reparación ficticia");
  await page.getByLabel("Beneficiario o proveedor").fill("Proveedor ficticio");
  await boton("Siguiente").click();
  await page.getByLabel("Importe pagado (COP)").fill("150000");
  await boton("Siguiente").click();
  await boton("Siguiente").click();
  await boton("Registrar egreso").click();
  await boton("Reportes").click();
  await expect(page.locator(".reporte-neto")).toContainText("350.000");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const respuesta = await page.request.get(
    "/reportes/balance?desde=2026-01-01&hasta=2026-12-31",
  );
  expect(respuesta.status()).toBe(403);
  await boton("Cuenta").click();
  await page.getByLabel("Rol de prueba").selectOption("consulta");
  await expect(boton("Reportes")).toHaveCount(0);
});
