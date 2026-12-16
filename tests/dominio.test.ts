import test from "node:test";
import assert from "node:assert/strict";
import { coincide, pendiente, fecha } from "../src/features/titulares/dominio";
import { muestra } from "../src/features/titulares/demo";
test("búsqueda sin tildes y con documento opcional", () => {
  assert.ok(coincide(muestra[0], "DEL  rio "));
  assert.ok(coincide(muestra[0], "000001"));
  assert.equal(coincide(muestra[1], "000001"), false);
});
test("excluye pagados, no aplicables y desconocidos", () => {
  assert.equal(pendiente(muestra.flatMap((t) => t.registros)), 260000);
  assert.equal(pendiente(muestra[0].registros), 130000);
  assert.equal(pendiente(muestra[2].registros), 65000);
});
test("rechaza montos no válidos", () => {
  for (const valor of [0, -1, 1.25, Infinity, 2 ** 54])
    assert.throws(() =>
      pendiente([{ estado: "Pendiente", valor, punto: 1, anio: 2026 }]),
    );
});
test("respeta el año local en Bogotá", () =>
  assert.match(fecha(new Date("2026-01-01T04:59:59Z")), /2025/));
