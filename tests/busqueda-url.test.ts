import assert from "node:assert/strict";
import test from "node:test";
import {
  filtrosDesdeURL,
  urlConFiltros,
} from "../src/features/titulares/filtros-url";

test("la URL conserva el estado y descarta búsquedas antiguas", () => {
  const url = new URL("https://ejemplo.test/?otro=1&q=adrian#lista");
  const resultado = urlConFiltros(url, "Pendientes");
  assert.equal(resultado, "/?otro=1&estado=pendientes#lista");
  const params = new URL(resultado, url.origin).searchParams;
  assert.deepEqual(
    filtrosDesdeURL({ q: "000001", estado: params.get("estado")! }),
    { busqueda: "", filtro: "Pendientes" },
  );
  assert.equal(urlConFiltros(url, "Al día"), "/?otro=1&estado=al-dia#lista");
  assert.deepEqual(filtrosDesdeURL({ q: ["uno", "dos"], estado: "invalido" }), {
    busqueda: "",
    filtro: "Todos",
  });
});
