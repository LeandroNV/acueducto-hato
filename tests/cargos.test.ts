import test from "node:test";
import assert from "node:assert/strict";
import {
  adjuntarCargos,
  tieneAbonos,
  type Cargo,
} from "../src/features/pagos/cargos";
import { aplicar, anular, registrar } from "../src/features/pagos/dominio";
import { pendiente } from "../src/features/titulares/dominio";
import { asientosDe } from "../src/features/pagos/libro";
import { proyectarLibro } from "../src/infraestructura/appwrite/proyeccion-libro";
import { muestra } from "../src/features/titulares/demo";

test("matrícula y dos otros cargos del mismo año tienen identidades independientes", () => {
  const fecha = new Date("2026-12-17T20:00:00Z");
  const t = { ...muestra[0], idsPuntos: ["p1", "p2"] };
  const base = {
    titular_id: t.id,
    anio: 2026,
    fecha: fecha.toISOString(),
    actor_id: "admin",
  };
  const cargos: Cargo[] = [
    {
      ...base,
      $id: "matricula-1",
      punto_id: "p1",
      tipo: "matricula",
      concepto: "Matrícula",
      valor: 1000000,
    },
    { ...base, $id: "otro-1", tipo: "otro", concepto: "Multa 1", valor: 20000 },
    { ...base, $id: "otro-2", tipo: "otro", concepto: "Multa 2", valor: 30000 },
  ];
  const datos = adjuntarCargos(t, { cargos, anulados: [] });
  const lineas = datos.registros.flatMap((r) =>
    r.estado === "Pendiente" && r.cargoId ? [{ ...r, abono: r.valor }] : [],
  );
  const recibo = registrar(
    [],
    "tesorero",
    datos,
    lineas,
    "Efectivo",
    1050000,
    1050000,
    "Vueltas",
    fecha,
  );
  assert.equal(pendiente(aplicar(datos, [recibo]).registros), 130000);
  assert.ok(tieneAbonos("otro-1", [recibo]));
  const reverso = anular(recibo, "contador", "Prueba", fecha);
  assert.equal(tieneAbonos("otro-1", [reverso]), false);
  const eventos = [
    { $id: "cobro", actor_id: "tesorero", tipo: "cobro" as const, recibo },
    {
      $id: "anular",
      actor_id: "contador",
      tipo: "anulacion" as const,
      recibo: reverso,
    },
  ];
  const asientos = [
    ...asientosDe("cobro", "cobro", "tesorero", recibo, t.idsPuntos),
    ...asientosDe("anulacion", "anular", "contador", reverso, []),
  ];
  const tablas = Object.fromEntries(
    [
      "recibos",
      "aplicaciones_pago",
      "aplicaciones_cargo",
      "anulaciones",
      "movimientos_saldo",
    ].map((n) => [
      n,
      asientos
        .filter((a) => a.tableId === n)
        .map((a) => ({ $id: a.rowId, ...a.data })),
    ]),
  );
  assert.equal(tablas.aplicaciones_cargo.length, 3);
  assert.deepEqual(
    proyectarLibro(eventos, tablas as Parameters<typeof proyectarLibro>[1]),
    [reverso],
  );
  const cancelado = adjuntarCargos(t, {
    cargos,
    anulados: [
      {
        $id: "otro-1",
        intento_id: "x",
        motivo: "Error",
        fecha: fecha.toISOString(),
        actor_id: "contador",
      },
    ],
  });
  assert.equal(pendiente(cancelado.registros), 1160000);
});
