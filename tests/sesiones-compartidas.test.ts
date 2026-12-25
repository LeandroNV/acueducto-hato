import test from "node:test";
import assert from "node:assert/strict";
import { accesoCompartido } from "../src/infraestructura/appwrite/sesiones-compartidas";
import type { AlmacenAcceso } from "../src/infraestructura/appwrite/control-acceso";

function entorno() {
  const filas = new Map<string, { version: string; estado: string }>();
  const revocadas: string[] = [];
  let version = 0;
  const db: AlmacenAcceso = {
    async leer(id) {
      return filas.get(id) ?? null;
    },
    async guardar(id, previa, estado) {
      if (filas.get(id)?.version !== previa) return false;
      filas.set(id, { version: String(++version), estado });
      return true;
    },
  };
  const instancia = () =>
    accesoCompartido(db, "prueba", async (s) => {
      revocadas.push(s);
    });
  return { filas, db, instancia, revocadas };
}

test("varias instancias respetan la misma cookie, referencia y vencimiento", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 0 });
  const { filas, instancia } = entorno();
  const token = await instancia().sesiones.abrir("secreto-ficticio", 2500000);
  const estado = filas.get("sesiones")!.estado;
  assert.ok(!estado.includes(token) && !estado.includes("secreto-ficticio"));
  const segunda = instancia().sesiones;
  const abierta = await segunda.consultar(token);
  assert.equal(abierta?.secreto, "secreto-ficticio");
  assert.equal(await segunda.consultar("0".repeat(64)), undefined);
  t.mock.timers.tick(900000);
  assert.equal(await segunda.consultar(token, true, "otra"), undefined);
  assert.equal((await segunda.consultar(token))?.vence, 1800000);
  assert.equal(
    (await segunda.consultar(token, true, abierta?.referencia))?.vence,
    2500000,
  );
  t.mock.timers.tick(1600000);
  assert.equal(await instancia().sesiones.consultar(token, true), undefined);
});

test("la renovación concurrente no revive una sesión cerrada ni cierra otra cuenta", async () => {
  const { instancia, revocadas } = entorno();
  const fin = Date.now() + 3600000;
  const [a, b] = await Promise.all(
    ["uno", "dos"].map((s) => instancia().sesiones.abrir(s, fin)),
  );
  await Promise.all([
    instancia().sesiones.cerrar(a),
    instancia().sesiones.consultar(a, true),
  ]);
  assert.equal(await instancia().sesiones.consultar(a), undefined);
  assert.deepEqual(revocadas, ["uno"]);
  assert.equal((await instancia().sesiones.consultar(b))?.secreto, "dos");
});

test("los límites se comparten, no persisten correos y un éxito tardío no borra fallos nuevos", async () => {
  const { instancia, filas } = entorno();
  const cuenta = "prueba@example.com";
  const exito = await instancia().intentos.reservar(cuenta);
  assert.ok(exito);
  const reservas = await Promise.all(
    Array.from({ length: 5 }, () =>
      instancia().intentos.reservar(cuenta.toUpperCase()),
    ),
  );
  assert.equal(reservas.filter(Boolean).length, 4);
  await exito();
  assert.equal(await instancia().intentos.reservar(cuenta), null);
  assert.ok(!filas.get("intentos")!.estado.includes(cuenta));
});

test("sin almacén compartido no se acepta una sesión ni se omite el límite", async () => {
  const { instancia, db } = entorno();
  const token = await instancia().sesiones.abrir(
    "ficticio",
    Date.now() + 3600000,
  );
  db.leer = async () => {
    throw Error("sin red");
  };
  await assert.rejects(instancia().sesiones.consultar(token), /sin red/);
  await assert.rejects(instancia().intentos.reservar("ficticia"), /sin red/);
});
