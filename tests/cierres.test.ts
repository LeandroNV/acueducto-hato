import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import {
  proyectarBalance,
  type AperturaCaja,
} from "../src/features/pagos/balance-financiero";
import {
  aplicarEventoCierre,
  eventoCierre,
  periodoCerrado,
  periodoCierre,
  puedeCerrar,
  puedeReabrir,
  rangoCierre,
  resumirCierre,
  tipoCierre,
  tipoReapertura,
  validarCierre,
  validarReapertura,
  type EventoCierre,
} from "../src/features/pagos/cierres";
import { conciliarCierres } from "../src/infraestructura/appwrite/cierres";
import type { Egreso } from "../src/features/pagos/egresos";
import { crearExcelBalance } from "../src/features/pagos/excel-balance";

const apertura: AperturaCaja = {
  intento: "9fc6f0d3-e6b0-4a07-8e0f-997119e9eef1",
  corte: "2024-12-31",
  saldo: 500000,
  referencia: "Arqueo ficticio",
  actor: "admin-prueba",
  registrada: "2025-01-02T12:00:00Z",
};
const periodo = { periodo: "2025" };
const rango = rangoCierre(periodo, apertura);
const egreso: Egreso = {
  tipo: "registrar_egreso",
  intento: "9fc6f0d3-e6b0-4a07-8e0f-997119e9eef2",
  fechaPago: "2025-12-15",
  categoria: "Mantenimiento",
  concepto: "Prueba reparación",
  beneficiario: "Proveedor ficticio",
  valor: 150000,
  metodo: "Efectivo",
  soporte: "",
  registrado: "2025-12-15T12:00:00Z",
  actor: "tesorero-prueba",
  rol: "tesorero",
};
const resumen = resumirCierre(
  proyectarBalance([], [egreso], rango, {}, apertura),
  rango,
);
const cierre: EventoCierre = {
  tipo: tipoCierre,
  solicitud: {
    intento: "9fc6f0d3-e6b0-4a07-8e0f-997119e9eef3",
    periodo,
    revision: 3,
    referencia: "Acta ficticia",
    resumen,
  },
  fecha: "2026-01-01T05:01:00.000Z",
  rol: "contador",
  resumen,
};
const reapertura: EventoCierre = {
  tipo: tipoReapertura,
  solicitud: {
    intento: "9fc6f0d3-e6b0-4a07-8e0f-997119e9eef4",
    cierre: cierre.solicitud.intento,
    revision: 4,
    motivo: "Corregir registro",
  },
  fecha: "2026-01-02T12:00:00.000Z",
  rol: "admin",
};

test("el cierre es anual, exige apertura y ejercicio finalizado en Bogotá", () => {
  assert.equal(periodoCierre.safeParse({ periodo: "2025-12" }).success, false);
  assert.ok(validarCierre(periodo, undefined, [], "2026-01-01"));
  assert.ok(validarCierre(periodo, apertura, [], "2025-12-31"));
  assert.ok(validarCierre({ periodo: "2026" }, apertura, [], "2027-01-01"));
  assert.equal(validarCierre(periodo, apertura, [], "2026-01-01"), null);
  assert.equal(puedeCerrar("contador"), true);
  assert.equal(puedeCerrar("tesorero"), false);
  assert.equal(puedeReabrir("contador"), false);
  assert.equal(puedeReabrir("admin"), true);
  assert.equal(resumen.saldoFinal, 350000);
  const parcial = rangoCierre(
    { periodo: "2025" },
    { ...apertura, corte: "2025-05-20" },
  );
  assert.deepEqual(parcial, { desde: "2025-05-21", hasta: "2025-12-31" });
});

test("reapertura preserva la instantánea anterior, permite correcciones y obliga a cerrar de nuevo", () => {
  const cerrados = aplicarEventoCierre(
    [],
    cierre,
    "contador-prueba",
    4,
    apertura,
  );
  assert.equal(periodoCerrado(cerrados, "2025-01-01"), true);
  assert.equal(periodoCerrado(cerrados, "2026-01-01"), false);
  assert.ok(validarCierre(periodo, apertura, cerrados, "2026-01-01"));
  const actualizados = aplicarEventoCierre(
    cerrados,
    reapertura,
    "admin-prueba",
    5,
    apertura,
  );
  assert.equal(periodoCerrado(actualizados, "2025-12-15"), false);
  assert.equal(actualizados[0].resumen.saldoFinal, 350000);
  assert.equal(actualizados[0].reapertura?.motivo, "Corregir registro");
  assert.equal(
    validarCierre(periodo, apertura, actualizados, "2026-01-02"),
    null,
  );
  assert.ok(validarReapertura(actualizados, cierre.solicitud.intento));
});

test("conciliación rechaza movimientos tardíos durante el cierre y conserva auditoría al reabrir", async () => {
  const eventos = [cierre, reapertura].map((e) => eventoCierre.parse(e));
  const operaciones = eventos.map((e, i) => ({
    $id: e.solicitud.intento,
    revision: i + 4,
    actor_id: `actor-${i}`,
    tipo: e.tipo,
    huella: createHash("sha256")
      .update(JSON.stringify({ tipo: e.tipo, solicitud: e.solicitud }))
      .digest("hex"),
  }));
  const filas = eventos.map((e, i) => ({
    ...operaciones[i],
    evento: JSON.stringify(e),
  }));
  const activa = conciliarCierres(
    filas.slice(0, 1),
    operaciones.slice(0, 1),
    apertura,
    [],
    [egreso],
    {},
  );
  assert.equal(activa[0].resumen.saldoFinal, 350000);
  assert.throws(() =>
    conciliarCierres(
      filas.slice(0, 1),
      operaciones.slice(0, 1),
      apertura,
      [],
      [{ ...egreso, valor: 200000 }],
      {},
    ),
  );
  assert.equal(
    conciliarCierres(
      filas,
      operaciones,
      apertura,
      [],
      [{ ...egreso, valor: 200000 }],
      {},
    )[0].resumen.saldoFinal,
    350000,
  );
  assert.throws(() =>
    conciliarCierres([filas[0]], operaciones, apertura, [], [egreso], {}),
  );
  const archivo = await crearExcelBalance(
    proyectarBalance([], [egreso], rango, {}, apertura),
    rango,
    "Prueba",
    activa[0],
  );
  assert.equal(archivo.subarray(0, 2).toString(), "PK");
});
