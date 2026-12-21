import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createHash } from "node:crypto";
import {
  aplicarEgreso,
  autorizaEgreso,
  consultaEgresos,
  filtrarEgresos,
  solicitudEgreso,
  type EventoEgreso,
} from "../src/features/pagos/egresos";
import { conciliarEgresos } from "../src/infraestructura/appwrite/egresos";

const registro = {
  tipo: "registrar_egreso",
  intento: "9fc6f0d3-e6b0-4a07-8e0f-997119e9eef1",
  fechaPago: "2026-12-01",
  categoria: "Mantenimiento",
  concepto: "Reparar tubería",
  beneficiario: "Proveedor ficticio",
  valor: 150000,
  metodo: "Efectivo",
  soporte: "Factura de prueba",
} as const;
const anular = {
  tipo: "anular_egreso",
  intento: "9fc6f0d3-e6b0-4a07-8e0f-997119e9eef2",
  egreso: registro.intento,
  motivo: "Registro duplicado",
} as const;
const alta: EventoEgreso = {
  solicitud: registro,
  fecha: "2026-12-02T15:00:00.000Z",
  rol: "tesorero",
};
const baja: EventoEgreso = {
  solicitud: anular,
  fecha: "2026-12-03T15:00:00.000Z",
  rol: "contador",
};
const filtros = {
  desde: "2026-12-01",
  hasta: "2026-12-31",
  categoria: "Todas",
  estado: "Todos",
} as const;

test("valida pesos, permisos, fecha de pago y anulación de egresos", () => {
  assert.equal(
    solicitudEgreso.safeParse({ ...registro, valor: 1.5 }).success,
    false,
  );
  assert.equal(
    solicitudEgreso.safeParse({ ...registro, valor: 0 }).success,
    false,
  );
  assert.equal(
    solicitudEgreso.safeParse({ ...anular, motivo: "  " }).success,
    false,
  );
  assert.equal(autorizaEgreso("tesorero", registro), true);
  assert.equal(autorizaEgreso("tesorero", anular), false);
  assert.equal(autorizaEgreso("contador", registro), false);
  assert.equal(autorizaEgreso("contador", anular), true);
  assert.equal(consultaEgresos("consulta"), false);
  assert.throws(() =>
    aplicarEgreso(
      [],
      { ...alta, solicitud: { ...registro, fechaPago: "2026-12-03" } },
      "operador",
    ),
  );
  const creados = aplicarEgreso([], alta, "tesorero-ficticio");
  assert.equal(filtrarEgresos(creados, filtros).total, 150000);
  assert.throws(() => aplicarEgreso(creados, alta, "tesorero-ficticio"));
  assert.throws(() =>
    aplicarEgreso(creados, { ...baja, rol: "tesorero" }, "operador"),
  );
  const anulados = aplicarEgreso(creados, baja, "contador-ficticio");
  assert.equal(anulados[0].valor, 150000);
  assert.equal(anulados[0].anulacion?.actor, "contador-ficticio");
  assert.equal(filtrarEgresos(anulados, filtros).total, 0);
  assert.equal(
    filtrarEgresos(anulados, { ...filtros, estado: "Registrados" }).cantidad,
    0,
  );
  assert.equal(
    filtrarEgresos(anulados, { ...filtros, estado: "Anulados" }).cantidad,
    1,
  );
  assert.throws(() => aplicarEgreso(anulados, baja, "contador-ficticio"));
});

test("concilia los eventos con las operaciones de la revisión común", () => {
  const eventos = [alta, baja];
  const operaciones = eventos.map((e, i) => ({
    $id: e.solicitud.intento,
    revision: i + 4,
    tipo: e.solicitud.tipo,
    actor_id: `actor-${i}`,
    huella: createHash("sha256")
      .update(
        JSON.stringify({ tipo: e.solicitud.tipo, solicitud: e.solicitud }),
      )
      .digest("hex"),
  }));
  const filas = eventos.map((e, i) => ({
    ...operaciones[i],
    evento: JSON.stringify(e),
  }));
  assert.equal(
    conciliarEgresos(filas, operaciones)[0].anulacion?.motivo,
    anular.motivo,
  );
  assert.throws(() => conciliarEgresos(filas.slice(0, 1), operaciones));
  assert.throws(() =>
    conciliarEgresos(
      [
        {
          ...filas[0],
          evento: JSON.stringify({
            ...alta,
            solicitud: { ...registro, valor: 1 },
          }),
        },
        filas[1],
      ],
      operaciones,
    ),
  );
  assert.throws(() =>
    conciliarEgresos(
      [{ ...filas[0], actor_id: "otro" }, filas[1]],
      operaciones,
    ),
  );
});
