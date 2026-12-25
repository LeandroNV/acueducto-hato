import { test, expect } from "@playwright/test";
test("saldo a favor en móvil, uso parcial, mixto y restitución", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  const boton = (name: string | RegExp) => page.getByRole("button", { name });
  const siguiente = () => boton("Siguiente").click();
  async function seleccionar() {
    await boton("Cobrar").click();
    await boton(/Amalia/).click();
    await page.getByRole("checkbox").first().check();
    await siguiente();
  }
  async function guardar() {
    await siguiente();
    await siguiente();
    await boton("Confirmar simulación").click();
    await expect(
      page.getByRole("heading", { name: "Historial de recibos" }),
    ).toBeVisible();
  }
  await seleccionar();
  await page.getByLabel("Dinero recibido").fill("85000");
  await page.getByLabel("Destino del excedente").selectOption("Saldo a favor");
  await guardar();
  await seleccionar();
  const saldo = page.getByLabel("Saldo a favor a usar");
  await saldo.fill("20001");
  await expect(boton("Siguiente")).toBeDisabled();
  await saldo.fill("5000");
  await guardar();
  await seleccionar();
  await boton("Usar máximo").click();
  await expect(saldo).toHaveValue("15000");
  await page.getByLabel("Dinero recibido").fill("50000");
  await siguiente();
  await siguiente();
  await expect(page.locator(".balance")).toContainText("15.000");
  await expect(page.locator(".balance")).toContainText("5.000");
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 360);
  await boton("Confirmar simulación").click();
  await boton("Cuenta").click();
  await page.getByLabel("Rol de prueba").selectOption("contador");
  await boton("Recibos").click();
  async function anular(numero: string) {
    await page.locator(".recibo-fila").filter({ hasText: numero }).click();
    await boton("Anular recibo").click();
    await page.getByLabel("Motivo obligatorio").fill("Prueba ficticia");
    await siguiente();
    await boton("Confirmar anulación").click();
  }
  await anular("000003");
  await anular("000001");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Anula primero",
  );
});
