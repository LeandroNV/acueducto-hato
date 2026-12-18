import { readFileSync } from "node:fs";
import { verificarPaquete } from "./paquete-conciliado";

try {
  if (!process.argv[2]) throw Error("Falta la ruta del paquete");
  const { resumen } = verificarPaquete(
    JSON.parse(readFileSync(process.argv[2], "utf8")),
  );
  console.log(JSON.stringify(resumen, null, 2));
} catch {
  console.error(
    "El paquete privado no pasó la verificación de la proyección contable.",
  );
  process.exitCode = 1;
}
