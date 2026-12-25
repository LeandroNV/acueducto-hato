import test from "node:test";
import assert from "node:assert/strict";
import { AppwriteException, type TablesDB } from "node-appwrite";
import {
  confirmarOperacion,
  ConflictoCaja,
  guardarAsientos,
} from "../src/infraestructura/appwrite/libro-remoto";
import {
  anular,
  aplicar,
  registrar,
  type Recibo,
} from "../src/features/pagos/dominio";
import { muestra } from "../src/features/titulares/demo";
import { periodoCerrado, type Cierre } from "../src/features/pagos/cierres";

const fecha = new Date("2026-12-01T15:00:00Z");
const operacion = {
  tableId: "operaciones",
  intento: "a",
  tipo: "cobro",
  actor: "tesorero",
  huella: "original",
};
const choque = () => new AppwriteException("Revisión ocupada", 409);

// Cada lectura captura una versión independiente. El índice único se decide al guardar.
function caja() {
  const operaciones: {
    $id: string;
    actor_id: string;
    tipo: string;
    huella: string;
  }[] = [];
  const recibos: Recibo[] = [];
  let escrituras = 0;
  function ejecutar(op = operacion, punto = 1, perderRespuesta = false) {
    return confirmarOperacion(
      op,
      async () => ({
        operaciones: [...operaciones],
        movimientos: [],
        recibos: [...recibos],
      }),
      async (estado) => {
        const anteriores = estado.recibos;
        const recibo =
          op.tipo === "anulacion"
            ? anular(anteriores[0], "contador", "Corrección", fecha)
            : registrar(
                anteriores,
                "tesorero",
                aplicar(muestra[0], anteriores),
                [{ punto, anio: 2026, valor: 65000, abono: 15000 }],
                "Efectivo",
                15000,
                15000,
                "Vueltas",
                fecha,
              );
        return [
          {
            tableId: "movimientos",
            rowId: op.intento,
            data: { recibo: JSON.stringify(recibo) },
          },
        ];
      },
      async ([registro, movimiento]) => {
        escrituras++;
        if (registro.data.revision !== operaciones.length + 1) throw choque();
        const r: Recibo = JSON.parse(String(movimiento.data.recibo));
        operaciones.push({
          $id: registro.rowId,
          actor_id: String(registro.data.actor_id),
          huella: String(registro.data.huella),
          tipo: String(registro.data.tipo),
        });
        if (r.reverso) recibos[0] = r;
        else recibos.push(r);
        if (perderRespuesta) throw Error("Respuesta perdida");
      },
    );
  }
  return { ejecutar, recibos, operaciones, escrituras: () => escrituras };
}

test("dos envíos simultáneos del mismo intento solo aplican un abono", async () => {
  const c = caja();
  await Promise.all([c.ejecutar(), c.ejecutar()]);
  assert.equal(c.escrituras(), 2);
  assert.equal(c.operaciones.length, 1);
  assert.equal(c.recibos.length, 1);
  for (const cambio of [
    { actor: "otro" },
    { huella: "distinta" },
    { tipo: "anulacion" },
  ])
    await assert.rejects(
      c.ejecutar({ ...operacion, ...cambio }),
      ConflictoCaja,
    );
  assert.equal(c.escrituras(), 2);
});

test("dos abonos con saldo desactualizado y dos anulaciones compiten sin duplicarse", async () => {
  const c = caja();
  await Promise.all([
    c.ejecutar(),
    assert.rejects(c.ejecutar({ ...operacion, intento: "b" }), /saldo cambió/),
  ]);
  assert.equal(c.recibos.length, 1);
  const reverso = { ...operacion, tipo: "anulacion", actor: "contador" };
  await Promise.all([
    c.ejecutar({ ...reverso, intento: "c" }),
    assert.rejects(
      c.ejecutar({ ...reverso, intento: "d" }),
      /Anulación no permitida/,
    ),
  ]);
  assert.equal(c.operaciones.length, 2);
  assert.ok(c.recibos[0].reverso);
});

test("pagos distintos en paralelo recalculan el consecutivo", async () => {
  const c = caja();
  await Promise.all([
    c.ejecutar(),
    c.ejecutar({ ...operacion, intento: "b" }, 2),
  ]);
  assert.deepEqual(
    c.recibos.map((r) => r.numero),
    ["2026-000001", "2026-000002"],
  );
  assert.equal(c.escrituras(), 3);
});

test("una respuesta perdida se confirma solo con el registro conciliado", async () => {
  const c = caja();
  await c.ejecutar(operacion, 1, true);
  await c.ejecutar();
  assert.equal(c.escrituras(), 1);
  const leer = async () => ({ operaciones: [], movimientos: [] });
  let veces = 0;
  await assert.rejects(
    confirmarOperacion(
      operacion,
      leer,
      async () => [],
      async () => {
        veces++;
        throw Error("Sin red");
      },
    ),
    /Sin red/,
  );
  assert.equal(veces, 1);
  veces = 0;
  await assert.rejects(
    confirmarOperacion(
      operacion,
      leer,
      async () => [],
      async () => {
        veces++;
        throw choque();
      },
    ),
    ConflictoCaja,
  );
  assert.equal(veces, 4);
});

test("si el cierre anual gana la revisión, el reintento vuelve a verificar el período", async () => {
  let guardados = 0;
  const cierre = { solicitud: { periodo: { periodo: "2026" } } } as Cierre;
  await assert.rejects(
    confirmarOperacion(
      operacion,
      async () => ({
        operaciones: guardados
          ? [
              {
                $id: "cierre",
                actor_id: "contador",
                tipo: "cerrar_periodo",
                huella: "cierre",
              },
            ]
          : [],
        movimientos: [],
        cierres: guardados ? [cierre] : [],
      }),
      async (estado) => {
        if (periodoCerrado(estado.cierres, "2026-12-01"))
          throw new ConflictoCaja("Ejercicio cerrado");
        return [];
      },
      async () => {
        guardados++;
        throw choque();
      },
    ),
    /Ejercicio cerrado/,
  );
  assert.equal(guardados, 1);
});

test("un fallo en los asientos solicita rollback sin confirmar la transacción", async () => {
  const pasos: unknown[] = [];
  const db = {
    createTransaction: async () => ({ $id: "tx" }),
    createOperations: async () => {
      throw Error("Escritura incompleta");
    },
    updateTransaction: async (peticion: unknown) => {
      pasos.push(peticion);
    },
  } as unknown as TablesDB;
  await assert.rejects(
    guardarAsientos(db, "ficticia", [
      { tableId: "prueba", rowId: "a", data: { valor: 1 } },
    ]),
    /incompleta/,
  );
  assert.deepEqual(pasos, [{ transactionId: "tx", rollback: true }]);
});
