import { AppwriteException } from "node-appwrite";
import { confirmarOperacion } from "../src/infraestructura/appwrite/libro-remoto";
import test from "node:test";
import assert from "node:assert/strict";
import { muestra } from "../src/features/titulares/demo";
import {
  anular,
  aplicar,
  registrar,
  consumirSaldo,
  calcular,
  type Recibo,
} from "../src/features/pagos/dominio";
import { aplicarProduccion } from "../src/features/titulares/proyeccion-puntos";
import { asientosDe } from "../src/features/pagos/libro";
import { proyectarLibro } from "../src/infraestructura/appwrite/proyeccion-libro";
import { proyectarBalance } from "../src/features/pagos/balance-financiero";
import { proyectarRecaudos } from "../src/features/pagos/reporte-recaudos";

const t = muestra[0];
const fecha = new Date("2026-12-15T15:00:00Z");
const rango = { desde: "2026-12-01", hasta: "2026-12-31" };
const linea = (punto: number, abono = 65000) => ({
  punto,
  anio: 2026,
  valor: 65000,
  abono,
});
const origen = registrar(
  [],
  "tesorero",
  t,
  [linea(1)],
  "Efectivo",
  85000,
  65000,
  "Saldo a favor",
  fecha,
);
const cobrar = (
  usado: number,
  efectivo: number,
  abono: number,
  historial = [origen],
) =>
  registrar(
    historial,
    "tesorero",
    aplicar(t, historial),
    [linea(2, abono)],
    "Efectivo",
    efectivo,
    abono,
    "Vueltas",
    fecha,
    usado,
  );
const mixto = cobrar(20000, 50000, 65000);
const parcial = cobrar(12000, 0, 12000);
const reverso = anular(mixto, "contador", "Corrección", fecha, [origen, mixto]);
test("el pago mixto reduce la deuda pero solo ingresa el dinero nuevo", () => {
  assert.equal(mixto.vueltas, 5000);
  assert.equal(aplicar(t, [mixto, origen]).credito, 0);
  const r = proyectarRecaudos([origen, mixto], {
    ...rango,
    tipo: "Todos",
    metodo: "Todos",
  });
  assert.equal(r.totales.credito, 0);
  assert.equal(r.totales.aplicado, 130000);
  assert.equal(r.totales.neto, 130000);
  assert.equal(
    proyectarBalance([origen, mixto], [], rango).totales.neto,
    130000,
  );
  assert.equal(
    proyectarBalance([origen, reverso], [], rango).totales.neto,
    85000,
  );
  assert.equal(aplicar(t, [origen, reverso]).credito, 20000);
});
test("abono parcial sin ingreso ni vueltas, saldo del titular independiente del punto", () => {
  assert.equal(parcial.metodo, "Saldo a favor");
  assert.equal(parcial.vueltas, 0);
  assert.equal(aplicar(t, [origen, parcial]).credito, 8000);
  assert.equal(
    proyectarBalance([origen, parcial], [], rango).totales.neto,
    85000,
  );
  const receptor = aplicarProduccion(
    { ...t, id: "nuevo", idsPuntos: ["p1", "p2"] },
    [origen, parcial],
    { cargos: [], anulados: [] },
    { [parcial.numero]: { 2: "p2" } },
  );
  assert.equal(receptor.credito, 0);
});
test("impide gasto doble, crédito ajeno, vueltas con saldo y anulación de un origen usado", () => {
  assert.throws(() => consumirSaldo([origen, mixto], t.id, 1));
  assert.throws(() => consumirSaldo([origen], "otro", 1));
  assert.throws(() => cobrar(21000, 44000, 65000));
  assert.throws(() => calcular([linea(2, 100)], 100, 100, "Vueltas", 101));
  assert.throws(() => calcular([linea(2, 100)], 100, 100, "Vueltas", 100));
  assert.throws(() => calcular([linea(2)], 65000, 65000, "Saldo a favor", 100));
  assert.throws(
    () => anular(origen, "contador", "Error", fecha, [parcial, origen]),
    /Anula primero/,
  );
  assert.ok(anular(origen, "admin", "Error", fecha, [origen, reverso]).reverso);
  const otro = { ...origen, numero: "2026-000003" };
  assert.deepEqual(consumirSaldo([otro, parcial, origen], t.id, 9000), [
    { numero: origen.numero, importe: 8000 },
    { numero: otro.numero, importe: 1000 },
  ]);
});
test("el libro reconstruye los consumos, verifica el origen y rechaza asientos manipulados", () => {
  function libro(lista: Recibo[]) {
    const eventos = lista.map((recibo, i) => ({
      $id: String(i),
      actor_id: "demo",
      tipo: recibo.reverso ? ("anulacion" as const) : ("cobro" as const),
      recibo,
    }));
    const filas = eventos.flatMap((e) =>
      asientosDe(e.tipo, e.$id, e.actor_id, e.recibo, ["p1", "p2"]),
    );
    const tablas = Object.fromEntries(
      ["recibos", "anulaciones", "aplicaciones_pago", "movimientos_saldo"].map(
        (id) => [
          id,
          filas
            .filter((f) => f.tableId === id)
            .map((f) => ({ $id: f.rowId, ...f.data })),
        ],
      ),
    ) as Parameters<typeof proyectarLibro>[1];
    return { eventos, tablas };
  }
  for (const pago of [mixto, parcial]) {
    const { eventos, tablas } = libro([origen, pago]);
    assert.deepEqual(proyectarLibro(eventos, tablas), [origen, pago]);
    tablas.movimientos_saldo[1].importe++;
    assert.throws(() => proyectarLibro(eventos, tablas));
  }
  const { eventos, tablas } = libro([origen, mixto, reverso]);
  assert.deepEqual(proyectarLibro(eventos, tablas), [origen, reverso]);
  eventos[1].recibo = {
    ...mixto,
    consumos: [{ numero: "2026-000003", importe: 20000 }],
  };
  assert.throws(() => proyectarLibro(eventos, tablas));
});

test("dos cajas que intentan usar el mismo saldo en deudas distintas vuelven a consultar después del conflicto", async () => {
  const base = muestra[4];
  const cuota = (anio: number, abono: number) => ({
    punto: 1,
    anio,
    valor: 65000,
    abono,
  });
  const inicial = registrar(
    [],
    "admin",
    base,
    [cuota(2024, 65000)],
    "Efectivo",
    85000,
    65000,
    "Saldo a favor",
    fecha,
  );
  const recibos = [inicial];
  const operaciones: {
    $id: string;
    actor_id: string;
    huella: string;
    tipo: string;
  }[] = [];
  const gastar = (anio: number) =>
    confirmarOperacion(
      {
        intento: String(anio),
        actor: "tesorero",
        huella: String(anio),
        tipo: "cobro",
        tableId: "operaciones",
      },
      async () => ({
        operaciones: [...operaciones],
        movimientos: [],
        prev: [...recibos],
      }),
      async ({ prev }) => {
        const recibo = registrar(
          prev,
          "tesorero",
          aplicar(base, prev),
          [cuota(anio, 20000)],
          "Efectivo",
          0,
          20000,
          "Vueltas",
          fecha,
          20000,
        );
        return [
          {
            tableId: "movimientos",
            rowId: String(anio),
            data: { recibo: JSON.stringify(recibo) },
          },
        ];
      },
      async ([op, mov]) => {
        if (op.data.revision !== operaciones.length + 1)
          throw new AppwriteException("Conflicto", 409);
        operaciones.push({
          $id: op.rowId,
          actor_id: "tesorero",
          huella: op.rowId,
          tipo: "cobro",
        });
        recibos.push(JSON.parse(String(mov.data.recibo)));
      },
    );
  const resultados = await Promise.allSettled([gastar(2025), gastar(2026)]);
  assert.equal(resultados.filter((r) => r.status === "fulfilled").length, 1);
  assert.match(
    String(resultados.find((r) => r.status === "rejected")?.reason),
    /saldo cambió/,
  );
  assert.equal(aplicar(base, recibos).credito, 0);
  assert.equal(recibos.length, 2);
});
