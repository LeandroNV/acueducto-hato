import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  conciliarTarifasProduccion,
  tarifasApertura,
} from "../src/infraestructura/appwrite/tarifas-produccion";
import { tarifaAlDia } from "../src/features/pagos/tarifas";

test("la tarifa operativa se audita sin alterar la conciliación de apertura", () => {
  const intento = "a05fe914-096c-44d8-8263-6cc2ed25e4cc";
  const solicitud = {
    intento,
    desde: "2026-12-18",
    valor: 70000,
    anterior: { desde: "2023-01-01", valor: 65000 },
  };
  const originales = tarifasApertura.map((t) => ({
    ...t,
    $createdAt: "2026-12-16T00:00:00.000Z",
  }));
  const fila = {
    $id: intento,
    desde: solicitud.desde,
    valor: solicitud.valor,
    $createdAt: "2026-12-18T15:00:00.000Z",
  };
  const operacion = {
    $id: intento,
    revision: 1,
    tipo: "registrar_tarifa",
    actor_id: "admin-prueba",
    huella: createHash("sha256")
      .update(JSON.stringify({ tipo: "registrar_tarifa", solicitud }))
      .digest("hex"),
  };
  const historial = conciliarTarifasProduccion(
    [...originales, fila],
    [operacion],
  );
  assert.equal(historial.at(-1)?.actor, operacion.actor_id);
  assert.equal(tarifaAlDia(historial, "2026-12-17").valor, 65000);
  assert.equal(tarifaAlDia(historial, "2026-12-18").valor, 70000);
  assert.equal(tarifaAlDia(tarifasApertura, "2026-12-31").valor, 65000);
  assert.throws(() => conciliarTarifasProduccion([...originales, fila], []));
  assert.throws(() => conciliarTarifasProduccion(originales, [operacion]));
  assert.throws(() =>
    conciliarTarifasProduccion(
      [...originales, { ...fila, valor: 75000 }],
      [operacion],
    ),
  );
  assert.throws(() =>
    conciliarTarifasProduccion(
      [{ ...originales[0], valor: 70000 }, originales[1], fila],
      [operacion],
    ),
  );
});
