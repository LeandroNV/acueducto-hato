import { test } from "node:test";
import assert from "node:assert/strict";
import {
  proyectarPadron,
  type EventoPadron,
} from "../src/features/titulares/gestion";
import { baseTitularHistorico } from "../src/features/titulares/directorio-produccion";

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
  assert.deepEqual(actual.periodos, periodos);
  assert.equal(
    baseTitularHistorico(actual.titulares[1], [], [], "2026-12-18", 65000, 2026)
      .puntos,
    0,
  );
  assert.throws(() => proyectarPadron(titulares, periodos, [alta, alta]));
  assert.throws(() =>
    proyectarPadron(titulares, periodos, [
      { ...alta, solicitud: { ...alta.solicitud, documento: "123" } },
    ]),
  );
});
