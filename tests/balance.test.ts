import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { anular, registrar } from "../src/features/pagos/dominio";
import {
  proyectarBalance,
  paginaBalance,
  tipoAperturaCaja,
  solicitudAperturaCaja,
  type AperturaCaja,
} from "../src/features/pagos/balance-financiero";
import { conciliarAperturaCaja } from "../src/infraestructura/appwrite/apertura-caja";
import { crearExcelBalance } from "../src/features/pagos/excel-balance";
import type { Egreso } from "../src/features/pagos/egresos";
import type { Titular } from "../src/features/titulares/dominio";

const titular: Titular = {
  id: "ficticio",
  nombre: "Persona de prueba",
  puntos: 1,
  registros: [{ punto: 1, anio: 2026, estado: "Pendiente", valor: 65000 }],
};
const linea = { punto: 1, anio: 2026, valor: 65000, abono: 65000 };
const enero = registrar(
  [],
  "tesorero",
  titular,
  [linea],
  "Efectivo",
  70000,
  65000,
  "Vueltas",
  new Date("2026-02-01T04:59:00Z"),
);
const reverso = anular(
  enero,
  "contador",
  "Prueba",
  new Date("2026-02-01T05:01:00Z"),
);
const febrero = registrar(
  [enero],
  "admin",
  titular,
  [linea],
  "Nequi",
  100000,
  65000,
  "Saldo a favor",
  new Date("2026-02-01T12:00:00Z"),
);
const gasto: Egreso = {
  tipo: "registrar_egreso",
  intento: "9fc6f0d3-e6b0-4a07-8e0f-997119e9eef1",
  fechaPago: "2026-01-31",
  categoria: "Mantenimiento",
  concepto: "Reparación ficticia",
  beneficiario: "Proveedor ficticio",
  valor: 40000,
  metodo: "Efectivo",
  soporte: "",
  registrado: "2026-02-01T04:59:00Z",
  actor: "tesorero-ficticio",
  rol: "tesorero",
  anulacion: {
    fecha: "2026-02-02T11:00:00Z",
    actor: "contador-ficticio",
    rol: "contador",
    motivo: "Prueba",
  },
};
const apertura: AperturaCaja = {
  intento: "9fc6f0d3-e6b0-4a07-8e0f-997119e9eef2",
  corte: "2026-01-31",
  saldo: 500000,
  referencia: "Arqueo ficticio",
  actor: "admin-ficticio",
  registrada: "2026-02-02T12:00:00Z",
};
const filtros = { desde: "2026-02-01", hasta: "2026-02-28" };

test("balance aplica vueltas y crédito, las anulaciones en su propio día y el corte sin duplicar cobros", () => {
  const b = proyectarBalance(
    [reverso, febrero],
    [gasto],
    filtros,
    {},
    apertura,
  );
  assert.deepEqual(b.totales, {
    recaudos: 100000,
    anulacionesRecaudo: 65000,
    egresos: 0,
    anulacionesEgreso: 40000,
    neto: 75000,
  });
  assert.equal(b.saldoInicialPeriodo, 500000);
  assert.equal(b.saldoFinal, 575000);
  assert.equal(
    b.porMetodo.reduce((s, m) => s + m.neto, 0),
    b.totales.neto,
  );
  assert.equal(b.porCategoria[0].neto, 40000);
  const anterior = proyectarBalance(
    [reverso, febrero],
    [gasto],
    { desde: "2026-01-01", hasta: "2026-01-30" },
    {},
    apertura,
  );
  assert.equal(anterior.saldoFinal, null);
  assert.equal(
    proyectarBalance(
      [reverso],
      [gasto],
      { desde: "2026-01-31", hasta: "2026-01-31" },
      {},
      apertura,
    ).saldoFinal,
    500000,
  );
  assert.equal(
    proyectarBalance([reverso, febrero], [gasto], filtros).saldoFinal,
    null,
  );
  assert.equal(
    proyectarBalance(
      [reverso, febrero],
      [gasto],
      { desde: "2026-02-02", hasta: "2026-02-02" },
      {},
      apertura,
    ).saldoInicialPeriodo,
    535000,
  );
});

test("la apertura se concilia una sola vez con huella, actor y revisión", () => {
  const solicitud = solicitudAperturaCaja.parse(apertura);
  const huella = createHash("sha256")
    .update(JSON.stringify({ tipo: tipoAperturaCaja, solicitud }))
    .digest("hex");
  const operacion = {
    $id: solicitud.intento,
    revision: 5,
    tipo: tipoAperturaCaja,
    actor_id: apertura.actor,
    huella,
  };
  const fila = {
    ...operacion,
    corte: solicitud.corte,
    saldo: solicitud.saldo,
    referencia: solicitud.referencia,
    fecha: apertura.registrada,
  };
  assert.equal(conciliarAperturaCaja([fila], [operacion])?.saldo, 500000);
  assert.throws(() =>
    conciliarAperturaCaja([{ ...fila, saldo: 0 }], [operacion]),
  );
  assert.throws(() =>
    conciliarAperturaCaja([fila, fila], [operacion, operacion]),
  );
  assert.throws(() => conciliarAperturaCaja([], [operacion]));
});

test("el balance pagina y exporta las cuatro hojas conservando los totales", async () => {
  const b = proyectarBalance(
    Array.from({ length: 23 }, (_, i) => ({
      ...febrero,
      numero: `2026-${i + 1}`,
    })),
    [gasto],
    filtros,
    {},
    apertura,
  );
  assert.equal(paginaBalance(b, 1).movimientos.length, 20);
  assert.equal(paginaBalance(b, 2).movimientos.length, 4);
  assert.deepEqual(paginaBalance(b, 2).totales, b.totales);
  const xlsx = await crearExcelBalance(b, filtros, "Prueba");
  assert.equal(xlsx.subarray(0, 2).toString(), "PK");
  for (const sheet of [1, 2, 3, 4])
    assert.ok(xlsx.includes(Buffer.from(`xl/worksheets/sheet${sheet}.xml`)));
});
