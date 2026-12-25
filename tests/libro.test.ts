import test from "node:test";
import assert from "node:assert/strict";
import { anular, registrar } from "../src/features/pagos/dominio";
import { asientosDe } from "../src/features/pagos/libro";
import { proyectarLibro } from "../src/infraestructura/appwrite/proyeccion-libro";
import { muestra } from "../src/features/titulares/demo";

test("un cobro y su anulación concilian con sus asientos sin modificar el recibo original", () => {
  const ahora = new Date("2026-12-17T14:00:00Z");
  const recibo = registrar(
    [],
    "tesorero",
    muestra[0],
    [{ punto: 2, anio: 2026, valor: 65000, abono: 65000 }],
    "Efectivo",
    70000,
    65000,
    "Saldo a favor",
    ahora,
  );
  const reverso = anular(recibo, "contador", "Validación", ahora);
  assert.throws(() =>
    anular(recibo, "admin", "Corrección", new Date(ahora.getTime() - 1)),
  );
  const eventos = [
    { $id: "pago", actor_id: "tesorero", tipo: "cobro" as const, recibo },
    {
      $id: "reverso",
      actor_id: "contador",
      tipo: "anulacion" as const,
      recibo: reverso,
    },
  ];
  const a = asientosDe("cobro", "pago", "tesorero", recibo, [
    "punto-1",
    "punto-2",
  ]);
  const b = asientosDe("anulacion", "reverso", "contador", reverso, []);
  assert.equal(
    a.find((x) => x.tableId === "aplicaciones_pago")?.data.punto_id,
    "punto-2",
  );
  const tablas = Object.fromEntries(
    ["recibos", "aplicaciones_pago", "anulaciones", "movimientos_saldo"].map(
      (t) => [
        t,
        [...a, ...b]
          .filter((f) => f.tableId === t)
          .map((f) => ({ $id: f.rowId, ...f.data })),
      ],
    ),
  );
  assert.deepEqual(
    proyectarLibro(eventos, tablas as Parameters<typeof proyectarLibro>[1]),
    [reverso],
  );
  const filas = tablas as Parameters<typeof proyectarLibro>[1];
  assert.throws(
    () =>
      proyectarLibro(eventos, {
        ...filas,
        recibos: [{ ...filas.recibos[0], rol: "consulta" }],
      }),
    /Rol de cobro/,
  );
  assert.throws(
    () =>
      proyectarLibro(eventos, {
        ...filas,
        recibos: [{ ...filas.recibos[0], fecha: "2027-01-02T14:00:00Z" }],
      }),
    /Consecutivo anual/,
  );
  for (const cambio of [
    { motivo: "   " },
    { rol: "tesorero" },
    { fecha: "2026-12-16T14:00:00Z" },
  ])
    assert.throws(
      () =>
        proyectarLibro(eventos, {
          ...filas,
          anulaciones: [{ ...filas.anulaciones[0], ...cambio }],
        }),
      /Reverso sin/,
    );
  assert.equal(
    tablas.movimientos_saldo.reduce(
      (s, r) => s + Number("importe" in r ? r.importe : 0),
      0,
    ),
    0,
  );
  tablas.recibos.push({ ...tablas.recibos[0], $id: "recibo-sin-auditoria" });
  assert.throws(
    () =>
      proyectarLibro(eventos, tablas as Parameters<typeof proyectarLibro>[1]),
    /sin movimiento auditado/,
  );
  tablas.recibos.pop();
  tablas.movimientos_saldo.pop();
  assert.throws(
    () =>
      proyectarLibro(eventos, tablas as Parameters<typeof proyectarLibro>[1]),
    /incompleto/,
  );
});
