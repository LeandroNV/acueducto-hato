import { test, expect } from "@playwright/test";
import { fechaBogota } from "../src/features/pagos/tarifas";

test("cierra y reabre un ejercicio anual con auditoría y permisos", async ({
  page,
}) => {
  const anio = Number(fechaBogota(new Date()).slice(0, 4)) - 1;
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  const boton = (name: string) =>
    page.getByRole("button", { name, exact: true });
  async function registrarGastoAnterior() {
    await boton("Egresos").click();
    await boton("Nuevo egreso").click();
    await page
      .getByLabel("Concepto", { exact: true })
      .fill("Reparación ficticia");
    await page
      .getByLabel("Beneficiario o proveedor")
      .fill("Proveedor ficticio");
    await boton("Siguiente").click();
    await page.getByLabel("Fecha del pago").fill(`${anio}-12-15`);
    await page.getByLabel("Importe pagado (COP)").fill("150000");
    await boton("Siguiente").click();
    await boton("Siguiente").click();
    await boton("Registrar egreso").click();
  }
  await boton("Más").click();
  await boton("Cuenta").click();
  await page.getByLabel("Rol de prueba").selectOption("admin");
  await boton("Reportes").click();
  const selector = page.getByRole("combobox", { name: "Tipo de reporte" });
  await selector.selectOption("Balance");
  await boton("Registrar saldo inicial").click();
  await page.getByLabel("Fecha de corte").fill(`${anio - 1}-12-31`);
  await page.getByLabel("Saldo total (COP)").fill("500000");
  await page.getByLabel("Referencia de conciliación").fill("Arqueo ficticio");
  await boton("Siguiente").click();
  await boton("Registrar apertura").click();
  await boton("Cuenta").click();
  await page.getByLabel("Rol de prueba").selectOption("contador");
  await boton("Reportes").click();
  await selector.selectOption("Cierres");
  await page.getByLabel("Ejercicio anual").fill(String(anio));
  await boton("Consultar ejercicio").click();
  await boton("Cerrar ejercicio").click();
  await page.getByLabel("Referencia obligatoria").fill("Acta anual de prueba");
  await boton("Siguiente").click();
  await boton("Confirmar cierre").click();
  await expect(page.locator(".cierre-estado")).toContainText("Cerrado");
  await expect(boton("Reabrir ejercicio")).toHaveCount(0);
  await boton("Cuenta").click();
  await page.getByLabel("Rol de prueba").selectOption("admin");
  await registrarGastoAnterior();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "El ejercicio está cerrado",
  );
  await boton("Cerrar asistente").click();
  await boton("Reportes").click();
  await page.getByLabel("Ejercicio anual").fill(String(anio));
  await boton("Consultar ejercicio").click();
  await boton("Reabrir ejercicio").click();
  await page.getByLabel("Motivo obligatorio").fill("Corrección de prueba");
  await boton("Siguiente").click();
  await boton("Confirmar reapertura").click();
  await expect(page.locator(".cierre-estado")).toContainText("Abierto");
  await page.locator(".reporte-movimiento summary").click();
  await expect(page.getByText("Corrección de prueba")).toBeVisible();
  await registrarGastoAnterior();
  await expect(
    page.getByText("Egreso registrado.", { exact: true }),
  ).toBeVisible();
  await boton("Reportes").click();
  await page.getByLabel("Ejercicio anual").fill(String(anio));
  await boton("Consultar ejercicio").click();
  await expect(page.locator(".cierre-estado")).toContainText("350.000");
  await boton("Cerrar ejercicio").click();
  await page.getByLabel("Referencia obligatoria").fill("Acta corregida");
  await boton("Siguiente").click();
  await boton("Confirmar cierre").click();
  await expect(page.locator(".reporte-movimiento")).toHaveCount(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (await page.request.get(`/reportes/cierre?periodo=${anio}`)).status(),
  ).toBe(403);
});
