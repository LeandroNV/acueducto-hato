import assert from "node:assert/strict";
import test from "node:test";
import {
  filtrosDesdeURL,
  urlConFiltros,
} from "../src/features/titulares/filtros-url";

test("los filtros se conservan juntos y la URL se puede restaurar", () => {
  const url = new URL("https://ejemplo.test/?otro=1#lista");
  const resultado = urlConFiltros(url, "adrian", "Pendientes");
  assert.equal(resultado, "/?otro=1&q=adrian&estado=pendientes#lista");
  const params = new URL(resultado, url.origin).searchParams;
  assert.deepEqual(
    filtrosDesdeURL({ q: params.get("q")!, estado: params.get("estado")! }),
    { busqueda: "adrian", filtro: "Pendientes" },
  );
  assert.equal(
    urlConFiltros(url, "", "Al día"),
    "/?otro=1&estado=al-dia#lista",
  );
  assert.deepEqual(filtrosDesdeURL({ q: ["uno", "dos"], estado: "invalido" }), {
    busqueda: "",
    filtro: "Todos",
  });
});
