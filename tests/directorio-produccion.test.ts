import test from "node:test";
import assert from "node:assert/strict";
import {
  paginaDirectorio,
  catalogoDirectorio,
  idsPorDocumento,
  paginaCatalogo,
  proyectarTitularHistorico,
  type CuotaHistorica,
  type PeriodoPunto,
} from "../src/features/titulares/directorio-produccion";
import { pendiente, type Titular } from "../src/features/titulares/dominio";

const perfilFicticio = {
  id: "ficticio-01",
  nombre: "Titular de prueba",
  documento: "0001",
};
const periodos: PeriodoPunto[] = [
  {
    id: "p1",
    titular_id: perfilFicticio.id,
    primer_anio: 2025,
    ultimo_anio: null,
  },
  {
    id: "p2",
    titular_id: perfilFicticio.id,
    primer_anio: 2025,
    ultimo_anio: 2025,
  },
  {
    id: "p3",
    titular_id: perfilFicticio.id,
    primer_anio: 2027,
    ultimo_anio: null,
  },
];
const historico: CuotaHistorica[] = [
  {
    punto_id: "p1",
    anio: 2025,
    estado: "Pagado",
    abono_historico: 60000,
    valor_liquidado: 60000,
  },
  {
    punto_id: "p1",
    anio: 2026,
    estado: "Pendiente",
    abono_historico: 40000,
    valor_liquidado: null,
  },
  {
    punto_id: "p2",
    anio: 2025,
    estado: "Pagado",
    abono_historico: 65000,
    valor_liquidado: 65000,
  },
];

test("la consulta preserva puntos retirados, anualidad futura y abonos de apertura", () => {
  const actual = proyectarTitularHistorico(
    perfilFicticio,
    periodos,
    historico,
    "2026-12-31",
    65000,
    2026,
  );
  assert.equal(actual.puntos, 2);
  assert.equal(pendiente(actual.registros), 25000);
  assert.equal(actual.registros.find((r) => r.punto === 2)?.estado, "Pagado");
  assert.equal(
    actual.registros.some((r) => r.punto === 3),
    false,
  );
  const futuro = proyectarTitularHistorico(
    perfilFicticio,
    periodos,
    historico,
    "2027-01-01",
    70000,
    2026,
  );
  assert.equal(pendiente(futuro.registros), 170000);
  assert.equal(
    futuro.registros.some((r) => r.punto === 2 && r.anio === 2027),
    false,
  );
  assert.equal(futuro.registros.filter((r) => r.punto === 3).length, 1);
  assert.throws(
    () =>
      proyectarTitularHistorico(
        perfilFicticio,
        periodos,
        historico.slice(0, 2),
        "2026-12-31",
        65000,
        2026,
      ),
    /incompleto/,
  );
});

test("el catálogo completo permite buscar y paginar sin alterar los totales", () => {
  const titulares: Titular[] = Array.from({ length: 122 }, (_, i) => ({
    id: String(i + 1).padStart(3, "0"),
    nombre: i === 121 ? "Ádrían Ficticio" : `Prueba ${i + 1}`,
    documento: i === 121 ? "1.234-567, 89" : undefined,
    puntos: 1,
    registros: [
      {
        punto: 1,
        anio: 2026,
        estado: i < 44 ? "Pendiente" : "Pagado",
        valor: 65000,
      },
    ],
  }));
  const catalogo = catalogoDirectorio(titulares, 65000);
  assert.ok(catalogo.titulares.every((t) => !("documento" in t)));
  const ids = idsPorDocumento(titulares, "1234.567-89");
  assert.deepEqual(ids, ["122"]);
  assert.deepEqual(idsPorDocumento(titulares, "1234"), []);
  assert.equal(catalogo.titulares.length, 122);
  assert.equal(catalogo.totales.pendientes, 44);
  const porNombre = paginaCatalogo(catalogo, {
    busqueda: "adrian",
    filtro: "Al día",
  });
  assert.equal(porNombre.resultados, 1);
  assert.equal(porNombre.titulares[0].id, "122");
  assert.equal(
    paginaCatalogo(catalogo, { busqueda: "1234.567-89", filtro: "Todos" }, ids)
      .resultados,
    1,
  );
  assert.equal(
    paginaCatalogo(
      catalogo,
      { busqueda: "123456789", filtro: "Pendientes" },
      ids,
    ).resultados,
    0,
  );
  assert.deepEqual(porNombre.totales, catalogo.totales);
  assert.equal(
    paginaCatalogo(catalogo, { busqueda: "", filtro: "Todos", cursor: "120" })
      .titulares.length,
    2,
  );
});

test("la paginación filtra en servidor y expone solo el resumen necesario", () => {
  const titulares: Titular[] = Array.from({ length: 45 }, (_, i): Titular => ({
    id: String(i + 1).padStart(3, "0"),
    nombre: i === 30 ? "Ágata Ficticia" : `Prueba ${i + 1}`,
    documento: `DOC-${i + 1}`,
    puntos: 1,
    registros: [
      {
        punto: 1,
        anio: 2026,
        estado: i % 2 === 0 ? "Pendiente" : "Pagado",
        valor: 65000,
      },
    ],
  })).reverse();
  const primero = paginaDirectorio(
    titulares,
    { busqueda: "", filtro: "Todos" },
    65000,
  );
  const segundo = paginaDirectorio(
    titulares,
    { busqueda: "", filtro: "Todos", cursor: primero.siguiente },
    65000,
  );
  const ultimo = paginaDirectorio(
    titulares,
    { busqueda: "", filtro: "Todos", cursor: segundo.siguiente },
    65000,
  );
  assert.deepEqual(
    [
      primero.titulares.length,
      segundo.titulares.length,
      ultimo.titulares.length,
    ],
    [20, 20, 5],
  );
  assert.deepEqual([primero.desde, segundo.desde, ultimo.desde], [1, 21, 41]);
  assert.equal(ultimo.siguiente, undefined);
  assert.equal(
    new Set(
      [...primero.titulares, ...segundo.titulares, ...ultimo.titulares].map(
        (t) => t.id,
      ),
    ).size,
    45,
  );
  assert.deepEqual(Object.keys(primero.titulares[0]).sort(), [
    "id",
    "nombre",
    "puntos",
    "saldo",
  ]);
  assert.equal(primero.totales.pendientes, 23);
  assert.equal(primero.totales.saldo, 23 * 65000);
  assert.equal(
    paginaDirectorio(
      titulares,
      { busqueda: "agata", filtro: "Pendientes" },
      65000,
    ).resultados,
    1,
  );
  assert.equal(
    paginaDirectorio(titulares, { busqueda: "DOC-31", filtro: "Al día" }, 65000)
      .resultados,
    0,
  );
  assert.equal(
    paginaDirectorio(titulares, { busqueda: "DOC-31", filtro: "Todos" }, 65000)
      .titulares[0].nombre,
    "Ágata Ficticia",
  );
});
