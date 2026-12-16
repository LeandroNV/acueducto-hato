import { test } from "node:test";
import assert from "node:assert/strict";
import { rolAceptado } from "../src/features/acceso/permisos";
test("Solo acepta miembros confirmados del equipo previsto con un rol definido", () => {
  const m = { teamId: "personal", confirm: true, roles: ["tesorero"] };
  assert.equal(rolAceptado("personal", [m]), "tesorero");
  assert.equal(rolAceptado("otro", [m]), null);
  assert.equal(rolAceptado("personal", [{ ...m, confirm: false }]), null);
  for (const roles of [[], ["owner"], ["admin", "contador"]])
    assert.equal(rolAceptado("personal", [{ ...m, roles }]), null);
});
