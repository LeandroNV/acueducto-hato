import test from "node:test";
import assert from "node:assert/strict";
import {
  baseTitularHistorico,
  paginaDirectorio,
} from "../src/features/titulares/directorio-produccion";
import {
  aplicar,
  anular,
  registrar,
  type Recibo,
} from "../src/features/pagos/dominio";
import { asientosDe } from "../src/features/pagos/libro";
import { paginaRecibos } from "../src/features/pagos/recibos-produccion";
import { pendiente } from "../src/features/titulares/dominio";

const fecha = new Date("2026-12-18T20:00:00Z");
const base = baseTitularHistorico(
  { id: "ficticio", nombre: "Titular de prueba" },
  [{ id: "p-1", titular_id: "ficticio", primer_anio: 2026, ultimo_anio: null }],
  [
    {
      punto_id: "p-1",
      anio: 2026,
      estado: "Pendiente",
      abono_historico: 40000,
      valor_liquidado: null,
    },
  ],
  "2026-12-18",
  65000,
  2026,
);

function cobro(
  recibos: Recibo[],
  abono: number,
  saldo: number,
  rol: "admin" | "tesorero" = "admin",
) {
  return registrar(
    recibos,
    rol,
    aplicar(base, recibos),
    [{ punto: 1, anio: 2026, valor: saldo, abono }],
    "Efectivo",
    abono,
    abono,
    "Vueltas",
    fecha,
  );
}

test("el libro real aplica cobros sobre la apertura y la anulación recompone el saldo", () => {
  assert.equal(pendiente(aplicar(base, []).registros), 25000);
  const parcial = cobro([], 10000, 25000);
  assert.equal(parcial.numero, "2026-000001");
  assert.equal(pendiente(aplicar(base, [parcial]).registros), 15000);
  const final = cobro([parcial], 15000, 15000, "tesorero");
  assert.equal(final.numero, "2026-000002");
  assert.equal(pendiente(aplicar(base, [parcial, final]).registros), 0);
  const reverso = anular(
    parcial,
    "contador",
    "Corrección",
    new Date("2026-12-18T21:00:00Z"),
  );
  assert.equal(pendiente(aplicar(base, [reverso, final]).registros), 10000);
  assert.equal(
    pendiente(
      aplicar(base, [
        reverso,
        anular(final, "admin", "Corrección", new Date("2026-12-18T21:00:00Z")),
      ]).registros,
    ),
    25000,
  );
  const nuevo = cobro([reverso, final], 10000, 10000);
  assert.equal(nuevo.numero, "2026-000003");
  assert.equal(
    paginaDirectorio(
      [aplicar(base, [reverso, final])],
      { busqueda: "", filtro: "Pendientes" },
      65000,
    ).totales.saldo,
    10000,
  );
  const asientos = asientosDe(
    "cobro",
    "intento-ficticio",
    "actor-ficticio",
    parcial,
    base.idsPuntos,
  );
  assert.equal(
    asientos.find((a) => a.tableId === "aplicaciones_pago")?.data.punto_id,
    "p-1",
  );
  assert.equal(
    asientos.find((a) => a.tableId === "recibos")?.data.actor_id,
    "actor-ficticio",
  );
  assert.equal(
    asientosDe(
      "anulacion",
      "reverso-ficticio",
      "contador-ficticio",
      reverso,
      [],
    )[0].tableId,
    "anulaciones",
  );
  assert.throws(() => cobro([parcial], 10000, 25000), /saldo cambió/);
});

test("los recibos se filtran y se paginan por consecutivo sin duplicados", () => {
  const recibo = cobro([], 1000, 25000);
  const recibos = Array.from({ length: 45 }, (_, i) => ({
    ...recibo,
    numero: `2026-${String(i + 1).padStart(6, "0")}`,
    ...(i === 44
      ? {
          reverso: {
            motivo: "Prueba",
            rol: "admin" as const,
            fecha: fecha.toISOString(),
          },
        }
      : {}),
  }));
  const primera = paginaRecibos(recibos, { estado: "Todos", busqueda: "" });
  const segunda = paginaRecibos(recibos, {
    estado: "Todos",
    busqueda: "",
    cursor: primera.siguiente,
  });
  const tercera = paginaRecibos(recibos, {
    estado: "Todos",
    busqueda: "",
    cursor: segunda.siguiente,
  });
  assert.deepEqual(
    [primera.recibos.length, segunda.recibos.length, tercera.recibos.length],
    [20, 20, 5],
  );
  assert.equal(primera.recibos[0].numero, "2026-000045");
  assert.equal(tercera.siguiente, undefined);
  assert.equal(
    new Set(
      [...primera.recibos, ...segunda.recibos, ...tercera.recibos].map(
        (r) => r.numero,
      ),
    ).size,
    45,
  );
  assert.equal(
    paginaRecibos(recibos, { estado: "Anulados", busqueda: "prueba" })
      .resultados,
    1,
  );
  assert.equal(
    paginaRecibos(recibos, { estado: "Registrados", busqueda: "2026-000045" })
      .resultados,
    0,
  );
});
