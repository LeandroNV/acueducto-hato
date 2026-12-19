import assert from "node:assert/strict";
import test from "node:test";
import { anular, registrar } from "../src/features/pagos/dominio";
import {
  consultaRecaudos,
  filtrosRecaudos,
  paginaRecaudos,
  proyectarRecaudos,
  type FiltrosRecaudos,
} from "../src/features/pagos/reporte-recaudos";
import { crearExcelRecaudos } from "../src/features/pagos/excel-recaudos";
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
  "Prueba ficticia",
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
const filtros: FiltrosRecaudos = {
  desde: "2026-01-01",
  hasta: "2026-02-28",
  metodo: "Todos",
  tipo: "Todos",
};

test("el reporte contabiliza cada reversión en su fecha y separa vueltas, abonos y crédito", () => {
  const r = proyectarRecaudos([reverso, febrero], filtros, {
    [enero.numero]: {
      cobro: "operador-ficticio",
      anulacion: "contador-ficticio",
    },
  });
  assert.deepEqual(r.totales, {
    cobros: 2,
    anulaciones: 1,
    recaudado: 165000,
    revertido: 65000,
    neto: 100000,
    aplicado: 65000,
    credito: 35000,
  });
  assert.equal(
    r.movimientos.find((m) => m.tipo === "Anulación")?.operador,
    "contador-ficticio",
  );
  assert.equal(
    r.movimientos.find((m) => m.tipo === "Anulación")?.motivo,
    "Prueba ficticia",
  );
  assert.equal(
    proyectarRecaudos([reverso, febrero], { ...filtros, hasta: "2026-01-31" })
      .totales.neto,
    65000,
  );
  assert.equal(
    proyectarRecaudos([reverso, febrero], { ...filtros, desde: "2026-02-01" })
      .totales.neto,
    35000,
  );
  assert.equal(
    proyectarRecaudos([reverso, febrero], { ...filtros, tipo: "Anulaciones" })
      .totales.neto,
    -65000,
  );
  assert.equal(
    proyectarRecaudos([reverso, febrero], { ...filtros, metodo: "Nequi" })
      .totales.neto,
    100000,
  );
  assert.equal(r.porMetodo.find((m) => m.metodo === "Efectivo")?.neto, 0);
});

test("los filtros validan fechas, los permisos y la paginación conservan los totales", () => {
  assert.equal(
    filtrosRecaudos.safeParse({ ...filtros, desde: "2026-03-01" }).success,
    false,
  );
  assert.equal(consultaRecaudos("consulta"), false);
  for (const rol of ["admin", "contador", "tesorero"] as const)
    assert.equal(consultaRecaudos(rol), true);
  const recibos = Array.from({ length: 44 }, (_, i) => ({
    ...enero,
    numero: `2026-${String(i + 1).padStart(6, "0")}`,
  }));
  const reporte = proyectarRecaudos(recibos, filtros);
  const primera = paginaRecaudos(reporte, 1),
    ultima = paginaRecaudos(reporte, 3);
  assert.equal(primera.movimientos.length, 20);
  assert.equal(ultima.movimientos.length, 4);
  assert.deepEqual(primera.totales, ultima.totales);
  assert.equal(ultima.resultados, 44);
});

test("el archivo de exportación es un libro XLSX con datos del período", async () => {
  const r = proyectarRecaudos([reverso, febrero], filtros);
  const archivo = await crearExcelRecaudos(r, filtros, "Desarrollo");
  assert.equal(archivo.subarray(0, 4).toString("hex"), "504b0304");
  assert.ok(archivo.includes(Buffer.from("xl/worksheets/sheet1.xml")));
  assert.ok(archivo.includes(Buffer.from("xl/worksheets/sheet2.xml")));
});
