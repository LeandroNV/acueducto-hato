import test from "node:test";
import assert from "node:assert/strict";
import { LimiteAcceso, Sesiones } from "../src/features/acceso/control";

test("reserva en paralelo, pausa progresiva por cuenta y reinicio al entrar", () => {
  const limite = new LimiteAcceso();
  for (let i = 0; i < 5; i++) assert.ok(limite.reservar("a", 0));
  assert.equal(limite.reservar("a", 59999), null);
  assert.ok(limite.reservar("b", 59999));
  assert.ok(limite.reservar("a", 60000));
  assert.equal(limite.reservar("a", 179999), null);
  const exito = limite.reservar("a", 180000);
  assert.ok(exito);
  exito();
  assert.ok(limite.reservar("a", 180001));
});

test("el límite global acota intentos con cuentas distintas", () => {
  const limite = new LimiteAcceso();
  for (let i = 0; i < 40; i++) assert.ok(limite.reservar(String(i), 0));
  assert.equal(limite.reservar("otra", 1), null);
  assert.ok(limite.reservar("otra", 60000));
});

test("consultar no renueva, la actividad extiende y el vencimiento es definitivo", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 0 });
  let cierres = 0;
  const sesiones = new Sesiones(async () => {
    cierres++;
  });
  const token = sesiones.abrir("ficticio", 3600000);
  t.mock.timers.tick(600000);
  assert.equal(sesiones.consultar(token)?.vence, 1800000);
  assert.equal(sesiones.consultar(token, true)?.vence, 2400000);
  t.mock.timers.tick(1800000);
  assert.equal(sesiones.consultar(token, true), undefined);
  assert.equal(sesiones.consultar(token), undefined);
  assert.equal(cierres, 1);
});

test("respeta el límite remoto y cierra localmente incluso sin conexión", async () => {
  const sesiones = new Sesiones(async () => {
    throw Error("sin conexión");
  });
  const fin = Date.now() + 60000;
  const token = sesiones.abrir("ficticio", fin);
  assert.equal(sesiones.consultar(token, true)?.vence, fin);
  await assert.rejects(sesiones.cerrar(token));
  assert.equal(sesiones.consultar(token), undefined);
});
