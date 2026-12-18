import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { Client, TablesDB } from "node-appwrite";

const conCaja = process.argv.includes("--caja");
const puertoApp = conCaja ? 3469 : 3468;
const puertoFormulario = conCaja ? 3477 : 3476;
const origen = `http://127.0.0.1:${puertoFormulario}`;
const ruta = `/${randomBytes(24).toString("hex")}`;
const proyecto = "6b22e61c00061def4a46";
const endpoint = "https://nyc.cloud.appwrite.io/v1";
let iniciado = false;
let hijo;
let reiniciar = false;
let credenciales;
const entrada = createInterface({ input: process.stdin });

function iniciarApp() {
  const env = {
    ...process.env,
    HATO_MODO: "appwrite",
    APPWRITE_ENDPOINT: endpoint,
    APPWRITE_PROJECT_ID: proyecto,
    APPWRITE_DATABASE_ID: "acueducto",
    APPWRITE_TEAM_ID: "personal",
    APPWRITE_SESSION_KEY: credenciales.sesion,
    APPWRITE_ROWS_READ_KEY: credenciales.lectura,
    NEXT_TELEMETRY_DISABLED: "1",
  };
  delete env.APPWRITE_ROWS_WRITE_KEY;
  delete env.APPWRITE_IMPORT_KEY;
  delete env.HATO_PRODUCCION_COBROS;
  if (conCaja) {
    env.APPWRITE_ROWS_WRITE_KEY = credenciales.escritura;
    env.HATO_PRODUCCION_COBROS = "habilitado";
  }
  hijo = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(puertoApp),
    ],
    { env, windowsHide: true, stdio: ["ignore", "inherit", "inherit"] },
  );
  hijo.once("error", () => {
    console.error("No se inició la consulta de producción.");
    credenciales = undefined;
    entrada.close();
    process.exitCode = 1;
  });
  hijo.once("exit", (code) => {
    if (reiniciar) {
      reiniciar = false;
      iniciarApp();
    } else {
      credenciales = undefined;
      entrada.close();
      process.exitCode = code ?? 0;
    }
  });
}

const servidor = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
  );
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (req.url !== ruta) {
    res.writeHead(404).end();
    return;
  }
  if (req.method === "GET") {
    res.end(
      `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Conexión privada de producción</title><style>body{font:18px system-ui;background:#f6f7f3;color:#142f31;margin:2rem auto;padding:1rem;max-width:36rem}label,input,button{display:block;width:100%;box-sizing:border-box}label{margin:1.25rem 0}input,button{padding:1rem;margin-top:0.6rem;font:inherit;border-radius:0.5rem;border:1px solid #829b93}button{background:#075654;color:white;font-weight:bold}</style><h1>Conexión de producción</h1><p>Acueducto Hato · ${conCaja ? "Caja de producción. Los cobros y anulaciones se registrarán en el libro real." : "Consulta privada. La caja permanece deshabilitada."}</p><form method="post"><label>Clave de sesión (sessions.write)<input name="sesion" type="password" autocomplete="off" required></label><label>Clave de solo lectura (rows.read)<input name="lectura" type="password" autocomplete="off" required></label>${conCaja ? '<label>Clave de escritura (rows.write)<input name="escritura" type="password" autocomplete="off" required></label><label><input name="confirmacion" type="checkbox" value="si" required style="display:inline;width:auto"> Confirmo que habilito los cobros y anulaciones reales.</label>' : ""}<button>${conCaja ? "Habilitar caja de producción" : "Iniciar consulta privada"}</button></form></html>`,
    );
    return;
  }
  if (req.method !== "POST" || req.headers.origin !== origen || iniciado) {
    res.writeHead(403).end();
    return;
  }
  let cuerpo = "";
  req.on("data", (bloque) => {
    cuerpo += bloque;
    if (cuerpo.length > 4096) req.destroy();
  });
  req.on("end", async () => {
    if (iniciado) {
      res.writeHead(409).end("Ya hay una conexión iniciada.");
      return;
    }
    const datos = new URLSearchParams(cuerpo);
    cuerpo = "";
    const sesion = datos.get("sesion")?.trim();
    const lectura = datos.get("lectura")?.trim();
    const escritura = conCaja ? datos.get("escritura")?.trim() : undefined;
    const claves = conCaja ? [sesion, lectura, escritura] : [sesion, lectura];
    if (
      new Set(claves).size !== claves.length ||
      !claves.every((key) => key && /^[A-Za-z0-9_.-]{30,512}$/.test(key)) ||
      (conCaja && datos.get("confirmacion") !== "si")
    ) {
      res
        .writeHead(400)
        .end("Introduce las claves distintas requeridas y confirma el acceso.");
      return;
    }
    iniciado = true;
    try {
      const db = new TablesDB(
        new Client().setEndpoint(endpoint).setProject(proyecto).setKey(lectura),
      );
      await db.getRow({
        databaseId: "acueducto",
        tableId: "apertura",
        rowId: "inicial",
      });
      credenciales = { sesion, lectura, escritura };
      clearTimeout(expiracion);
      iniciarApp();
      res.end(
        `Conexión iniciada. Abre <a href="http://127.0.0.1:${puertoApp}/acceso">Acueducto Hato Producción</a>.`,
      );
      servidor.close();
    } catch {
      iniciado = false;
      res
        .writeHead(400)
        .end(
          "La clave de lectura no permitió consultar la apertura de producción. Comprueba el proyecto y sus permisos e inténtalo de nuevo.",
        );
    }
  });
});
const expiracion = setTimeout(() => {
  servidor.close();
  entrada.close();
}, 900000);
entrada.on("line", (linea) => {
  if (!hijo) return;
  if (linea.trim() === "reiniciar") {
    reiniciar = true;
    hijo.kill();
  }
  if (linea.trim() === "detener") hijo.kill();
});
servidor.listen(puertoFormulario, "127.0.0.1", () =>
  console.log(`Formulario local: ${origen}${ruta}`),
);
