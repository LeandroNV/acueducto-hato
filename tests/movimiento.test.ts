import test from "node:test";
import assert from "node:assert/strict";
import { anular, aplicar, registrar } from "../src/features/pagos/dominio";
import {
  proyectarRecibos,
  reciboGuardado,
} from "../src/features/pagos/movimiento";
import { muestra } from "../src/features/titulares/demo";

test("el reverso conserva el recibo original, restaura la deuda y libera el crédito", () => {
  const t = muestra[0];
  const fecha = new Date("2026-12-17T14:00:00Z");
  const primer = registrar(
    [],
    "tesorero",
    t,
    [{ punto: 1, anio: 2026, valor: 65000, abono: 65000 }],
    "Efectivo",
    70000,
    65000,
    "Saldo a favor",
    fecha,
  );
  const reverso = anular(primer, "contador", "Prueba", fecha);
  const historial = proyectarRecibos([
    { tipo: "cobro", recibo: reciboGuardado.parse(primer) },
    { tipo: "anulacion", recibo: reciboGuardado.parse(reverso) },
  ]);
  assert.equal(historial[0].credito, 5000);
  assert.equal(historial[0].rol, "tesorero");
  assert.equal(historial[0].reverso?.rol, "contador");
  assert.deepEqual(historial[0].lineas, primer.lineas);
  assert.equal(aplicar(t, historial).credito, 0);
  const cuota = aplicar(t, historial).registros.find(
    (r) => r.punto === 1 && r.anio === 2026,
  );
  assert.equal(cuota?.estado, "Pendiente");
  const siguiente = registrar(
    historial,
    "tesorero",
    aplicar(t, historial),
    primer.lineas,
    "Efectivo",
    65000,
    65000,
    "Vueltas",
    fecha,
  );
  assert.equal(siguiente.numero, "2026-000002");
  assert.throws(
    () => proyectarRecibos([{ tipo: "anulacion", recibo: reverso }]),
    /inconsistente/,
  );
});
