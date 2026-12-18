import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const ruta = process.argv[2];
if (!ruta) throw Error("Indica la ruta del paquete privado.");
const puerto = 3475;
const origen = `http://127.0.0.1:${puerto}`;
const paso = `/${randomBytes(24).toString("hex")}`;
let iniciado = false;
const servidor = createServer((req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
  );
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (req.url !== paso) {
    res.writeHead(404).end();
    return;
  }
  if (req.method === "GET") {
    res.end(
      `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Importación segura</title><style>body{font:18px system-ui;background:#f6f7f3;color:#142f31;margin:2rem auto;padding:1rem;max-width:36rem}label,input,button{display:block;width:100%;box-sizing:border-box}input,button{padding:1rem;margin-top:0.7rem;font:inherit;border-radius:0.5rem;border:1px solid #829b93}button{background:#075654;color:white;font-weight:bold}</style><h1>Importación de producción</h1><p>Proyecto: Acueducto Hato (producción). La base permanecerá deshabilitada.</p><p>Introduce la clave temporal con los permisos databases.read, tables.read, rows.read y rows.write.</p><form method="post"><label>Clave de importación<input name="key" type="password" autocomplete="off" required></label><button>Confirmar importación privada</button></form></html>`,
    );
    return;
  }
  if (req.method !== "POST" || req.headers.origin !== origen || iniciado) {
    res.writeHead(403).end();
    return;
  }
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
    if (body.length > 2048) req.destroy();
  });
  req.on("end", () => {
    const key = new URLSearchParams(body).get("key")?.trim();
    body = "";
    if (!key || !/^[A-Za-z0-9_.-]{30,512}$/.test(key)) {
      res.writeHead(400).end("Clave inválida.");
      return;
    }
    iniciado = true;
    clearTimeout(expiracion);
    const proceso = spawn(
      process.execPath,
      [
        "--import",
        "tsx",
        "scripts/importar-produccion.ts",
        resolve(ruta),
        "--aplicar-produccion",
      ],
      {
        windowsHide: true,
        stdio: ["ignore", "inherit", "inherit"],
        env: {
          ...process.env,
          APPWRITE_PROJECT_ID: "6b22e61c00061def4a46",
          APPWRITE_IMPORT_KEY: key,
        },
      },
    );
    proceso.once("error", () => {
      console.error("No se pudo iniciar la importación.");
      process.exitCode = 1;
    });
    proceso.once("exit", (code) => {
      process.exitCode = code ?? 1;
    });
    res.end(
      "Importación iniciada. La clave no se guarda. Espera la confirmación en la conversación.",
    );
    servidor.close();
  });
});
const expiracion = setTimeout(() => servidor.close(), 300000);
servidor.listen(puerto, "127.0.0.1", () =>
  console.log(`Formulario local: ${origen}${paso}`),
);
