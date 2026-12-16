import test from "node:test";
import assert from "node:assert/strict";
import {
  aplicar,
  anular,
  registrar,
  calcular,
  primerPeriodo,
  saldo,
  distribuir,
  cobra,
  anula,
} from "../src/features/pagos/dominio";
import { muestra } from "../src/features/titulares/demo";
import { pendiente } from "../src/features/titulares/dominio";
const t = muestra[4];
const cuotas = t.registros.flatMap((r) =>
  r.estado === "Pendiente" ? [r] : [],
);
const hoy = new Date("2027-01-01T04:59:59Z");
test("alta y actualización de cuotas abiertas", () => {
  assert.equal(primerPeriodo(2024), 2025);
  assert.equal(primerPeriodo(2026), 2027);
  assert.equal(saldo(70000, 40000), 30000);
  assert.equal(saldo(70000, 65000, true), 0);
});
test("primero las antiguas y ajuste manual", () => {
  const l = distribuir(cuotas, 100000);
  assert.deepEqual(
    l.map((c) => [c.anio, c.abono]),
    [
      [2024, 65000],
      [2025, 35000],
      [2026, 0],
    ],
  );
  l[0].abono = 50000;
  l[1].abono = 50000;
  assert.equal(calcular(l, 120000, 100000, "Vueltas").vueltas, 20000);
  assert.throws(() => calcular(l, 99000, 100000, "Vueltas"));
  assert.throws(() => calcular([l[0], l[0]], 100000, 100000, "Vueltas"));
});
test("roles, crédito, anulación y consecutivo anual en Bogotá", () => {
  assert.ok(
    !cobra("contador") &&
      !anula("tesorero") &&
      anula("admin") &&
      cobra("admin"),
  );
  assert.ok(!cobra("consulta") && !anula("consulta"));
  const l = distribuir(cuotas, 65000).slice(0, 1);
  const r = registrar(
    [],
    "tesorero",
    t,
    l,
    "Efectivo",
    100000,
    65000,
    "Saldo a favor",
    hoy,
  );
  assert.equal(r.numero, "2026-000001");
  assert.equal(aplicar(t, [r]).credito, 35000);
  assert.equal(pendiente(aplicar(t, [r]).registros), 130000);
  assert.throws(() => anular(r, "tesorero", "prueba", hoy));
  assert.throws(() => anular(r, "contador", " ", hoy));
  const a = anular(r, "contador", "duplicado", hoy);
  assert.throws(() => anular(a, "admin", "duplicado", hoy));
  assert.equal(aplicar(t, [a]).credito, 0);
  assert.equal(pendiente(aplicar(t, [a]).registros), 195000);
  assert.equal(
    registrar([a], "admin", t, l, "Efectivo", 65000, 65000, "Vueltas", hoy)
      .numero,
    "2026-000002",
  );
  assert.equal(
    registrar(
      [a],
      "admin",
      t,
      l,
      "Efectivo",
      65000,
      65000,
      "Vueltas",
      new Date("2027-01-01T05:00:00Z"),
    ).numero,
    "2027-000001",
  );
});
test("anular un abono conserva el otro", () => {
  const cobrar = (monto: number, prev: Parameters<typeof aplicar>[1]) => {
    const actual = aplicar(t, prev);
    return registrar(
      prev,
      "tesorero",
      actual,
      distribuir(
        actual.registros.flatMap((r) => (r.estado === "Pendiente" ? [r] : [])),
        monto,
      ),
      "Nequi",
      monto,
      monto,
      "Vueltas",
      hoy,
    );
  };
  const a = cobrar(40000, []),
    b = cobrar(25000, [a]);
  assert.equal(
    pendiente(aplicar(t, [anular(a, "contador", "error", hoy), b]).registros),
    170000,
  );
});
import { generarCuotas } from "../src/features/pagos/dominio";
test("altas 2024 y primera obligación histórica confirmada", () => {
  assert.deepEqual(
    generarCuotas(1, 2024, 2026, 65000).map((c) => c.anio),
    [2025, 2026],
  );
  assert.deepEqual(generarCuotas(1, 2026, 2026, 65000), []);
  assert.equal(generarCuotas(1, 2020, 2026, 65000, 2021).length, 6);
});
