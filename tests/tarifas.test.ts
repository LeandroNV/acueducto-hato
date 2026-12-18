import test from "node:test";
import assert from "node:assert/strict";
import { aplicar, anular, registrar } from "../src/features/pagos/dominio";
import {
  fechaBogota,
  proyectarCuotas,
  tarifaAlDia,
} from "../src/features/pagos/tarifas";
import type { Titular } from "../src/features/titulares/dominio";

const historico = [
  { anio: 2025, estado: "Sin información" as const },
  { anio: 2026, estado: "Pendiente" as const, valor: 65000 },
];
test("la tarifa cambia a medianoche de Bogotá y los históricos pagados conservan su importe", () => {
  const tarifas = [
    { desde: "2023-01-01", valor: 65000 },
    { desde: "2027-01-01", valor: 70000 },
  ];
  assert.equal(
    tarifaAlDia(tarifas, fechaBogota(new Date("2027-01-01T04:59:59Z"))).valor,
    65000,
  );
  const dia = fechaBogota(new Date("2027-01-01T05:00:00Z"));
  assert.equal(tarifaAlDia(tarifas, dia).valor, 70000);
  assert.deepEqual(
    proyectarCuotas(
      1,
      [...historico, { anio: 2024, estado: "Pagado", valor: 60000 }],
      2025,
      dia,
      70000,
    ),
    [
      { punto: 1, anio: 2027, estado: "Pendiente", valor: 70000 },
      { punto: 1, anio: 2026, estado: "Pendiente", valor: 70000 },
      { punto: 1, anio: 2025, estado: "Sin información" },
      { punto: 1, anio: 2024, estado: "Pagado", valor: 60000 },
    ],
  );
  assert.deepEqual(proyectarCuotas(1, [], 2028, dia, 70000), []);
  assert.deepEqual(proyectarCuotas(1, [], undefined, dia, 70000), []);
  assert.throws(
    () => tarifaAlDia([{ desde: "2027-02-29", valor: 70000 }], dia),
    /inválidos/,
  );
});
test("retasa lo abierto, conserva el cierre histórico y reabre al anular su abono", () => {
  const fecha = new Date("2026-12-17T20:00:00Z");
  const t: Titular = {
    id: "uno",
    nombre: "Prueba",
    puntos: 1,
    registros: [{ punto: 1, anio: 2026, estado: "Pendiente", valor: 65000 }],
  };
  const registrarAbono = (
    valor: number,
    abono: number,
    prev: ReturnType<typeof registrar>[],
  ) =>
    registrar(
      prev,
      "tesorero",
      aplicar(t, prev),
      [{ punto: 1, anio: 2026, valor, abono }],
      "Efectivo",
      abono,
      abono,
      "Vueltas",
      fecha,
    );
  const parcial = registrarAbono(65000, 40000, []);
  const final = registrarAbono(25000, 25000, [parcial]);
  const nuevo: Titular = {
    ...t,
    registros: [{ punto: 1, anio: 2026, estado: "Pendiente", valor: 70000 }],
  };
  assert.deepEqual(aplicar(nuevo, [parcial]).registros[0], {
    punto: 1,
    anio: 2026,
    estado: "Pendiente",
    valor: 30000,
    abonado: 40000,
  });
  assert.equal(aplicar(nuevo, [parcial, final]).registros[0].estado, "Pagado");
  const anulado = anular(
    parcial,
    "contador",
    "Abono errado",
    new Date("2026-12-17T20:01:00Z"),
  );
  assert.deepEqual(aplicar(nuevo, [anulado, final]).registros[0], {
    punto: 1,
    anio: 2026,
    estado: "Pendiente",
    valor: 45000,
    abonado: 25000,
  });
});

test("solo admin registra una subida futura o vigente, con historial intacto", async () => {
  const { administraTarifas, validarNuevaTarifa } =
    await import("../src/features/pagos/administracion-tarifas");
  const anterior = { desde: "2023-01-01", valor: 65000 };
  const historial = [anterior];
  const nueva = { anterior, desde: "2026-12-17", valor: 70000 };
  assert.equal(administraTarifas("admin"), true);
  for (const rol of ["tesorero", "contador", "consulta"] as const)
    assert.equal(administraTarifas(rol), false);
  assert.equal(validarNuevaTarifa(historial, nueva, "2026-12-17"), null);
  assert.match(
    validarNuevaTarifa(
      historial,
      { ...nueva, desde: "2026-12-16" },
      "2026-12-17",
    )!,
    /vigencia/,
  );
  assert.match(
    validarNuevaTarifa(historial, { ...nueva, valor: 65000 }, "2026-12-17")!,
    /superior/,
  );
  assert.match(
    validarNuevaTarifa(
      [...historial, { desde: "2027-01-01", valor: 68000 }],
      nueva,
      "2026-12-17",
    )!,
    /historial cambió/,
  );
  assert.deepEqual(historial, [anterior]);
});

test("el abono de apertura se descuenta y sobrevive a la anulación de un recibo nuevo", () => {
  const base: Titular = {
    id: "ficticio",
    nombre: "Prueba",
    puntos: 1,
    registros: proyectarCuotas(
      1,
      [{ anio: 2025, estado: "Pendiente", abonoHistorico: 40000 }],
      2025,
      "2026-12-31",
      65000,
      2025,
    ),
  };
  assert.equal(base.registros.length, 1);
  const saldoInicial = aplicar(base, []);
  assert.deepEqual(saldoInicial.registros[0], {
    punto: 1,
    anio: 2025,
    estado: "Pendiente",
    valor: 25000,
    abonado: 40000,
    abonoHistorico: 40000,
  });
  const recibo = registrar(
    [],
    "tesorero",
    saldoInicial,
    [{ punto: 1, anio: 2025, valor: 25000, abono: 25000 }],
    "Efectivo",
    25000,
    25000,
    "Vueltas",
    new Date("2026-12-17T20:00:00Z"),
  );
  const incremento: Titular = {
    ...base,
    registros: proyectarCuotas(
      1,
      [{ anio: 2025, estado: "Pendiente", abonoHistorico: 40000 }],
      2025,
      "2027-01-01",
      70000,
      2025,
    ),
  };
  assert.equal(aplicar(incremento, [recibo]).registros[0].estado, "Pagado");
  const reverso = anular(
    recibo,
    "contador",
    "Error de prueba",
    new Date("2026-12-17T20:01:00Z"),
  );
  assert.deepEqual(aplicar(incremento, [reverso]).registros[0], {
    punto: 1,
    anio: 2025,
    estado: "Pendiente",
    valor: 30000,
    abonado: 40000,
    abonoHistorico: 40000,
  });
});
