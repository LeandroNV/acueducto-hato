import assert from "node:assert/strict";
import test from "node:test";
import { muestra } from "../src/features/titulares/demo";
import { pendiente, type Titular } from "../src/features/titulares/dominio";
import {
  filtrosInicialesCartera,
  paginaCartera,
  proyectarCartera,
} from "../src/features/pagos/reporte-cartera";
import { crearExcelCartera } from "../src/features/pagos/excel-cartera";

test("cartera separa anualidades vencidas, vigentes y cargos sin vencimiento", () => {
  const titular: Titular = {
    id: "ficticio",
    nombre: "Ágata Prueba",
    documento: "001.234",
    puntos: 1,
    registros: [
      {
        punto: 1,
        anio: 2025,
        estado: "Pendiente",
        valor: 30000,
        abonado: 40000,
      },
      { punto: 1, anio: 2026, estado: "Pendiente", valor: 65000 },
      {
        punto: 1,
        anio: 2026,
        estado: "Pendiente",
        valor: 1000000,
        cargoId: "ficticio-cargo",
        concepto: "Matrícula",
      },
      { punto: 1, anio: 2024, estado: "Pagado", valor: 65000 },
      { punto: 1, anio: 2023, estado: "No aplica" },
      {
        punto: 0,
        anio: 2026,
        estado: "Anulado",
        valor: 1000,
        cargoId: "ficticio-anulado",
      },
    ],
  };
  const r = proyectarCartera([titular], filtrosInicialesCartera, "2026-12-31");
  assert.equal(r.saldoGlobal, 1095000);
  assert.deepEqual(r.total, {
    saldo: 1095000,
    obligaciones: 3,
    vencido: 30000,
    noVencido: 65000,
    sinFecha: 1000000,
    titulares: 1,
    titularesVencidos: 1,
  });
  assert.equal(
    proyectarCartera([titular], filtrosInicialesCartera, "2027-01-01").total
      .vencido,
    95000,
  );
  const filtro = {
    ...filtrosInicialesCartera,
    busqueda: "001-234",
    anio: "2025",
    concepto: "Anualidades" as const,
    vencimiento: "Vencidos" as const,
  };
  const filtrado = proyectarCartera([titular], filtro, "2026-12-31");
  assert.equal(filtrado.total.saldo, 30000);
  assert.equal(filtrado.detalle[0].abonado, 40000);
  assert.equal(filtrado.saldoGlobal, r.saldoGlobal);
  assert.equal(
    proyectarCartera(
      [titular],
      {
        ...filtrosInicialesCartera,
        vencimiento: "Vencidos",
        concepto: "Cargos",
      },
      "2026-12-31",
    ).total.saldo,
    0,
  );
});

test("el reporte concilia con el saldo del padrón y genera tres hojas XLSX", async () => {
  const r = proyectarCartera(muestra, filtrosInicialesCartera, "2026-12-18");
  assert.equal(r.total.saldo, pendiente(muestra.flatMap((t) => t.registros)));
  assert.equal(r.total.titulares, 3);
  const pagina = paginaCartera(r, 1);
  assert.equal(pagina.total.saldo, 390000);
  assert.equal(pagina.titulares.length, 3);
  const archivo = await crearExcelCartera(
    r,
    filtrosInicialesCartera,
    "Simulación",
  );
  assert.equal(archivo.subarray(0, 4).toString("hex"), "504b0304");
  for (let i = 1; i <= 3; i++)
    assert.ok(archivo.includes(Buffer.from(`xl/worksheets/sheet${i}.xml`)));
});
