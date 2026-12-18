import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  AppwriteException,
  Client,
  TablesDB,
  type Models,
} from "node-appwrite";
import { verificarPaquete } from "./paquete-conciliado";
import {
  guardarAsientos,
  listarFilas,
  mismoAsiento,
} from "../src/infraestructura/appwrite/libro-remoto";
import type { Asiento } from "../src/features/pagos/libro";
import definiciones from "../infra/appwrite/produccion.json";

const proyectoProduccion = "6b22e61c00061def4a46";
const databaseId = "acueducto";
const tablasVacias = [
  "recibos",
  "aplicaciones_pago",
  "anulaciones",
  "movimientos_saldo",
  "cargos_adicionales",
  "cargos_anulados",
  "aplicaciones_cargo",
  "operaciones",
  "movimientos_caja",
];
const asiento = (
  tableId: string,
  rowId: string,
  data: Asiento["data"],
): Asiento => ({ tableId, rowId, data });

function coincideFila(actual: Models.DefaultRow, esperada: Asiento) {
  return (
    actual.$permissions.length === 0 &&
    mismoAsiento(actual, esperada) &&
    Object.keys(actual)
      .filter((campo) => !campo.startsWith("$") && !(campo in esperada.data))
      .every((campo) => actual[campo] == null)
  );
}

function preparar(ruta: string) {
  const contenido = readFileSync(ruta);
  const { paquete, resumen } = verificarPaquete(
    JSON.parse(contenido.toString("utf8")),
  );
  if (paquete.tarifa_vigente !== 65000 || paquete.corte !== 2026)
    throw Error("Tarifa o corte no conciliado con las vigencias iniciales");
  const filas: Asiento[] = [
    ...paquete.titulares.map(({ id, ...t }) => asiento("titulares", id, t)),
    ...paquete.puntos.map((p) => asiento("puntos", p.id, { codigo: p.codigo })),
    ...paquete.puntos.map(({ id, codigo: _codigo, ultimo_anio, ...p }) =>
      asiento("periodos_punto", id, {
        ...p,
        ...(ultimo_anio === null ? {} : { ultimo_anio }),
      }),
    ),
    ...paquete.cuotas.map(({ id, valor_liquidado, ...c }) =>
      asiento("cuotas_historicas", id, {
        ...c,
        ...(valor_liquidado === null ? {} : { valor_liquidado }),
      }),
    ),
    ...paquete.pagos_historicos.map(
      ({ id, aplicaciones: _aplicaciones, ...p }) =>
        asiento("pagos_historicos", id, p),
    ),
    ...paquete.pagos_historicos.flatMap((p) =>
      p.aplicaciones.map((a) =>
        asiento("aplicaciones_historicas", a.cuota_id, { pago_id: p.id, ...a }),
      ),
    ),
    asiento("tarifas", "anualidad-2021", { desde: "2021-01-01", valor: 60000 }),
    asiento("tarifas", "anualidad-2023", { desde: "2023-01-01", valor: 65000 }),
  ];
  const apertura = asiento("apertura", "inicial", {
    corte: paquete.corte,
    sha256_excel: paquete.sha256_excel,
    sha256_reglas: paquete.sha256_reglas,
    sha256_paquete: createHash("sha256").update(contenido).digest("hex"),
    resumen: JSON.stringify(resumen),
  });
  return { filas, apertura, resumen };
}

async function aplicarImportacion(ruta: string) {
  const key = process.env.APPWRITE_IMPORT_KEY;
  if (!key || process.env.APPWRITE_PROJECT_ID !== proyectoProduccion)
    throw Error(
      "Se requiere la clave temporal del proyecto de producción identificado",
    );
  const db = new TablesDB(
    new Client()
      .setEndpoint("https://nyc.cloud.appwrite.io/v1")
      .setProject(proyectoProduccion)
      .setKey(key),
  );
  const { filas, apertura, resumen } = preparar(ruta);
  const base = await db.get({ databaseId });
  if (base.enabled)
    throw Error("La base debe permanecer deshabilitada durante la importación");
  // Los permisos de tabla y filas se comprueban antes de cualquier escritura.
  for (const definicion of definiciones.tables) {
    const tabla = await db.getTable({
      databaseId,
      tableId: definicion.table_id,
    });
    if (tabla.$permissions.length || tabla.rowSecurity)
      throw Error("Una tabla no está configurada como privada");
  }
  for (const tableId of tablasVacias) {
    if ((await listarFilas(db, databaseId, tableId)).length)
      throw Error("El libro operativo no está vacío");
  }
  const existentesApertura = await listarFilas(db, databaseId, "apertura");
  if (
    existentesApertura.length > 1 ||
    (existentesApertura.length === 1 &&
      (existentesApertura[0].$id !== apertura.rowId ||
        !coincideFila(existentesApertura[0], apertura)))
  )
    throw Error("Existe una apertura diferente");
  const faltantes: Asiento[] = [];
  const porTabla = Map.groupBy(filas, (f) => f.tableId);
  // Antes de escribir se comparan todos los datos ya existentes, sin sobrescribir.
  for (const [tableId, esperadas] of porTabla) {
    const actuales = await listarFilas(db, databaseId, tableId);
    const mapa = new Map(esperadas.map((a) => [a.rowId, a]));
    for (const actual of actuales) {
      const esperada = mapa.get(actual.$id);
      if (!esperada || !coincideFila(actual, esperada))
        throw Error("Hay una fila inesperada o diferente en el destino");
      mapa.delete(actual.$id);
    }
    faltantes.push(...mapa.values());
  }
  if (existentesApertura.length && faltantes.length)
    throw Error("La apertura registrada está incompleta");
  // Lotes acotados. Si la conexión cae, la misma solicitud se puede ejecutar de nuevo.
  console.log(
    `Validación previa completada. Filas pendientes: ${faltantes.length}.`,
  );
  for (let i = 0; i < faltantes.length; i += 50) {
    await guardarAsientos(db, databaseId, faltantes.slice(i, i + 50));
    if (i % 250 === 0 || i + 50 >= faltantes.length)
      console.log(
        `Filas procesadas: ${Math.min(i + 50, faltantes.length)} de ${faltantes.length}.`,
      );
  }
  for (const [tableId, esperadas] of porTabla) {
    const actuales = await listarFilas(db, databaseId, tableId);
    const mapa = new Map(actuales.map((a) => [a.$id, a]));
    if (
      actuales.length !== esperadas.length ||
      esperadas.some((a) => {
        const actual = mapa.get(a.rowId);
        return !actual || !coincideFila(actual, a);
      })
    )
      throw Error("No se confirmó la conciliación en destino");
  }
  if (!existentesApertura.length)
    await guardarAsientos(db, databaseId, [apertura]);
  const marca = await listarFilas(db, databaseId, "apertura");
  if (
    marca.length !== 1 ||
    marca[0].$id !== apertura.rowId ||
    !coincideFila(marca[0], apertura)
  )
    throw Error("No se confirmó la apertura");
  console.log(
    JSON.stringify(
      {
        entorno: "produccion",
        importacion_confirmada: true,
        filas_nuevas: faltantes.length,
        resumen,
      },
      null,
      2,
    ),
  );
}

async function main() {
  const [ruta, modo] = process.argv.slice(2);
  if (!ruta) throw Error("Falta el paquete privado");
  if (modo === "--aplicar-produccion") await aplicarImportacion(ruta);
  else {
    const { filas, resumen } = preparar(ruta);
    console.log(
      JSON.stringify(
        { simulacion: true, filas: filas.length, resumen },
        null,
        2,
      ),
    );
  }
}
main().catch((error: unknown) => {
  if (error instanceof AppwriteException)
    console.error(`Appwrite rechazó la operación (HTTP ${error.code}).`);
  console.error(
    "La importación no se confirmó. Revisa el destino, las credenciales y el paquete. Puedes reintentar con los mismos datos.",
  );
  process.exitCode = 1;
});
