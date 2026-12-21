import { test, expect } from "@playwright/test";

test("registra y anula egresos en la demo con permisos y asistente móvil", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  const boton = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await boton("Más").click();
  await boton("Egresos").click();
  await boton("Nuevo egreso").click();
  await page
    .getByLabel("Concepto", { exact: true })
    .fill("Reparación ficticia");
  await page.getByLabel("Beneficiario o proveedor").fill("Proveedor de prueba");
  await boton("Siguiente").click();
  await page.getByLabel("Importe pagado (COP)").fill("150000");
  await boton("Siguiente").click();
  await page
    .getByLabel("Número o referencia (opcional)")
    .fill("Factura de prueba");
  await boton("Siguiente").click();
  await expect(
    page.getByRole("dialog").getByText("150.000", { exact: false }).first(),
  ).toBeVisible();
  await boton("Registrar egreso").click();
  await expect(page.locator(".reporte-neto")).toContainText("150.000");
  await page.locator(".reporte-movimiento summary").click();
  await expect(page.getByText("Factura de prueba")).toBeVisible();
  await expect(boton("Anular egreso")).toHaveCount(0);
  await boton("Cuenta").click();
  await page.getByLabel("Rol de prueba").selectOption("contador");
  await boton("Egresos").click();
  await expect(boton("Nuevo egreso")).toHaveCount(0);
  await page.locator(".reporte-movimiento summary").click();
  await boton("Anular egreso").click();
  await page.getByLabel("Motivo obligatorio").fill("Prueba de reversión");
  await boton("Siguiente").click();
  await boton("Confirmar anulación").click();
  await expect(page.locator(".reporte-neto")).toContainText("$ 0");
  await expect(page.locator(".reporte-movimiento summary")).toContainText(
    "Anulado",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await boton("Cuenta").click();
  await page.getByLabel("Rol de prueba").selectOption("consulta");
  await expect(boton("Egresos")).toHaveCount(0);
});
