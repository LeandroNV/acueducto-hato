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

test("las sesiones de producción y Dev usan cookies independientes", async () => {
  const { cookieProyecto, proyectoDev, proyectoProduccion } =
    await import("../src/features/acceso/entorno");
  assert.equal(cookieProyecto(proyectoDev), "__Host-hato");
  assert.equal(cookieProyecto(proyectoProduccion), "__Host-hato-produccion");
  assert.equal(cookieProyecto("desconocido"), null);
});

test("la autenticación de producción traduce solo nombres de usuario válidos", async () => {
  const { correoTecnico } = await import("../src/features/acceso/usuario");
  assert.equal(
    correoTecnico(" Administrador "),
    "administrador@acueducto-hato.example.com",
  );
  assert.equal(
    correoTecnico("tesorero"),
    "tesorero@acueducto-hato.example.com",
  );
  assert.equal(
    correoTecnico("contador"),
    "contador@acueducto-hato.example.com",
  );
  assert.equal(
    correoTecnico("consulta"),
    "consulta@acueducto-hato.example.com",
  );
  for (const valor of [
    "admin@example.com",
    "../admin",
    "",
    "a",
    "admin usuario",
    null,
  ])
    assert.equal(correoTecnico(valor), null);
});
