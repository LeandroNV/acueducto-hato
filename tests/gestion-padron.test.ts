import { test } from "node:test";
import assert from "node:assert/strict";
import {
  proyectarPadron,
  type EventoPadron,
} from "../src/features/titulares/gestion";
import { baseTitularHistorico } from "../src/features/titulares/directorio-produccion";

import { aplicarProduccion } from "../src/features/titulares/proyeccion-puntos";
import { registrar, anular } from "../src/features/pagos/dominio";
import { pendiente } from "../src/features/titulares/dominio";
import { matricula, type OtrosCargos } from "../src/features/pagos/cargos";
import type { CuotaHistorica } from "../src/features/titulares/directorio-produccion";

test("un alta y una actualización conservan el padrón histórico y permiten buscar por documento", () => {
  const titulares = [
    { id: "original", nombre: "Persona inicial", documento: "123" },
  ];
  const periodos = [
    { id: "p1", titular_id: "original", primer_anio: 2025, ultimo_anio: null },
  ];
  const alta: EventoPadron = {
    fecha: "2026-12-18T20:00:00.000Z",
    solicitud: {
      tipo: "alta",
      intento: "d08fe914-096c-44d8-8263-6cc2ed25e4cc",
      nombre: "Persona nueva",
      documento: "456",
    },
  };
  const actualizacion: EventoPadron = {
    fecha: "2026-12-18T20:01:00.000Z",
    solicitud: {
      tipo: "actualizar",
      intento: "a05fe914-096c-44d8-8263-6cc2ed25e4cc",
      titular: "original",
      nombre: "Nombre corregido",
    },
  };
  const actual = proyectarPadron(titulares, periodos, [alta, actualizacion]);
  assert.equal(actual.titulares[0].nombre, "Nombre corregido");
  assert.equal(actual.titulares[0].documento, "123");
  assert.equal(actual.titulares[1].id, alta.solicitud.intento);
  assert.equal(titulares[0].nombre, "Persona inicial");
  assert.deepEqual(
    actual.periodos,
    periodos.map((p) => ({ ...p, orden: 1 })),
  );
  assert.equal(
    baseTitularHistorico(actual.titulares[1], [], [], "2026-12-18", 65000, 2026)
      .puntos,
    0,
  );
  assert.throws(() => proyectarPadron(titulares, periodos, [alta, alta]));
  assert.throws(() =>
    proyectarPadron(titulares, periodos, [
      {
        ...alta,
        solicitud: {
          tipo: "alta",
          intento: alta.solicitud.intento,
          nombre: "Otra persona",
          documento: "123",
        },
      },
    ]),
  );
});

test("traspaso conserva los recibos previos, traslada la deuda y mantiene la numeración de los puntos", () => {
  const titulares = [
    { id: "a", nombre: "Titular anterior" },
    { id: "b", nombre: "Titular nuevo" },
  ];
  const periodos = [
    { id: "a-p1", titular_id: "a", primer_anio: 2026, ultimo_anio: null },
    { id: "a-p2", titular_id: "a", primer_anio: 2026, ultimo_anio: null },
    { id: "b-p1", titular_id: "b", primer_anio: 2026, ultimo_anio: null },
  ];
  const cuotas: CuotaHistorica[] = periodos.map((p) => ({
    punto_id: p.id,
    anio: 2026,
    estado: "Pendiente",
    abono_historico: 0,
    valor_liquidado: null,
  }));
  const anterior = baseTitularHistorico(
    titulares[0],
    periodos.slice(0, 2),
    cuotas.slice(0, 2),
    "2026-12-18",
    65000,
    2026,
  );
  const recibo = registrar(
    [],
    "admin",
    anterior,
    [{ punto: 1, anio: 2026, valor: 65000, abono: 20000 }],
    "Efectivo",
    20000,
    20000,
    "Vueltas",
    new Date("2026-12-18T15:00:00Z"),
  );
  const evento: EventoPadron = {
    fecha: "2026-12-18T16:00:00Z",
    solicitud: {
      tipo: "traspasar_punto",
      intento: "a05fe914-096c-44d8-8263-6cc2ed25e4cc",
      titular: "a",
      punto: "a-p1",
      destino: "b",
      motivo: "Traspaso familiar",
    },
  };
  const actual = proyectarPadron(titulares, periodos, [evento]);
  const crearBase = (id: string) => {
    const ps = actual.periodos.filter((p) => p.titular_id === id);
    return baseTitularHistorico(
      actual.titulares.find((t) => t.id === id)!,
      ps,
      cuotas.filter((c) =>
        ps.some((p) => p.id === c.punto_id && !p.traspasado),
      ),
      "2026-12-18",
      65000,
      2026,
    );
  };
  const mapa = { [recibo.numero]: { 1: "a-p1" } };
  const cargos = { cargos: [], anulados: [] };
  const a = aplicarProduccion(crearBase("a"), [recibo], cargos, mapa);
  const b = aplicarProduccion(crearBase("b"), [recibo], cargos, mapa);
  assert.equal(a.puntos, 1);
  assert.equal(a.registros[0].punto, 2);
  assert.equal(pendiente(a.registros), 65000);
  assert.equal(b.puntos, 2);
  assert.equal(pendiente(b.registros), 110000);
  assert.equal(recibo.id, "a");
  const anulado = anular(recibo, "admin", "Reversión", new Date("2026-12-19"));
  assert.equal(
    pendiente(
      aplicarProduccion(crearBase("b"), [anulado], cargos, mapa).registros,
    ),
    130000,
  );
});

test("un punto nuevo genera matrícula y primera anualidad siguiente; retirarlo el mismo año conserva su matrícula", () => {
  const titular = { id: "a", nombre: "Persona de prueba" };
  const id = "a05fe914-096c-44d8-8263-6cc2ed25e4cc";
  const alta: EventoPadron = {
    fecha: "2026-12-18T20:00:00Z",
    solicitud: { tipo: "agregar_punto", intento: id, titular: "a" },
  };
  const cargos: OtrosCargos = {
    cargos: [
      {
        $id: id,
        titular_id: "a",
        punto_id: id,
        tipo: "matricula",
        concepto: "Matrícula",
        anio: 2026,
        valor: matricula,
        fecha: alta.fecha,
        actor_id: "operador",
      },
    ],
    anulados: [],
  };
  const actual = proyectarPadron([titular], [], [alta]);
  const antes = baseTitularHistorico(
    titular,
    actual.periodos,
    [],
    "2026-12-19",
    65000,
    2026,
  );
  assert.equal(
    pendiente(aplicarProduccion(antes, [], cargos, {}).registros),
    matricula,
  );
  const siguiente = baseTitularHistorico(
    titular,
    actual.periodos,
    [],
    "2027-01-01",
    65000,
    2026,
  );
  assert.equal(
    pendiente(aplicarProduccion(siguiente, [], cargos, {}).registros),
    matricula + 65000,
  );
  const retiro: EventoPadron = {
    fecha: "2026-12-20T20:00:00Z",
    solicitud: {
      tipo: "retirar_punto",
      intento: "a05fe914-096c-44d8-8263-6cc2ed25e4cd",
      titular: "a",
      punto: id,
      motivo: "Retiro",
    },
  };
  const retirado = proyectarPadron([titular], [], [alta, retiro]);
  const final = baseTitularHistorico(
    titular,
    retirado.periodos,
    [],
    "2027-01-01",
    65000,
    2026,
  );
  assert.equal(final.puntos, 0);
  assert.equal(
    pendiente(aplicarProduccion(final, [], cargos, {}).registros),
    matricula,
  );
});
