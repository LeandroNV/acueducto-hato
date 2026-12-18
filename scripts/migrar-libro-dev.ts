import { Client, TablesDB } from "node-appwrite";
import { asientosDe } from "../src/features/pagos/libro";
import {
  reciboGuardado,
  tipoMovimiento,
} from "../src/features/pagos/movimiento";
import {
  guardarAsientos,
  listarFilas,
  mismoAsiento,
  noExiste,
} from "../src/infraestructura/appwrite/libro-remoto";
import { proyectarLibro } from "../src/infraestructura/appwrite/proyeccion-libro";

async function migrar() {
  const {
    APPWRITE_ENDPOINT: endpoint,
    APPWRITE_PROJECT_ID: project,
    APPWRITE_DATABASE_ID: databaseId,
    APPWRITE_ROWS_READ_KEY: lectura,
    APPWRITE_ROWS_WRITE_KEY: escritura,
  } = process.env;
  if (
    endpoint !== "https://nyc.cloud.appwrite.io/v1" ||
    project !== "6b243d14000182a6e3a0" ||
    databaseId !== "acueducto" ||
    !lectura ||
    !escritura
  )
    throw new Error("El destino debe ser Acueducto Hato Dev");
  const cliente = (key: string) =>
    new TablesDB(
      new Client().setEndpoint(endpoint).setProject(project).setKey(key),
    );
  const db = cliente(lectura);
  const [historial, puntos, titularidades] = await Promise.all([
    listarFilas(db, databaseId, "movimientos_caja_dev", "revision"),
    listarFilas(db, databaseId, "puntos"),
    listarFilas(db, databaseId, "titularidades"),
  ]);
  const porId = new Map(puntos.map((p) => [p.$id, p]));
  const eventos = historial.map((fila, i) => {
    if (fila.revision !== i + 1) throw new Error("Revisión histórica inválida");
    return {
      $id: fila.$id,
      actor_id: fila.actor_id as string,
      tipo: tipoMovimiento.parse(fila.tipo),
      recibo: reciboGuardado.parse(JSON.parse(fila.recibo)),
    };
  });
  let nuevos = 0;
  for (const e of eventos) {
    const ids = titularidades
      .filter((t) => t.titular_id === e.recibo.id && !t.hasta)
      .map((t) => porId.get(t.punto_id))
      .sort((a, b) =>
        String(a?.codigo).localeCompare(String(b?.codigo), "es", {
          numeric: true,
        }),
      )
      .map((p) => {
        if (!p) throw Error("Falta un punto histórico");
        return p.$id;
      });
    const asientos = asientosDe(e.tipo, e.$id, e.actor_id, e.recibo, ids);
    const existentes = await Promise.all(
      asientos.map(async (asiento) => {
        try {
          const guardado = await db.getRow({
            databaseId,
            tableId: asiento.tableId,
            rowId: asiento.rowId,
          });
          if (!mismoAsiento(guardado, asiento))
            throw Error("Asiento existente distinto del historial");
          return true;
        } catch (error) {
          if (noExiste(error)) return false;
          throw error;
        }
      }),
    );
    if (existentes.every(Boolean)) continue;
    if (existentes.some(Boolean)) throw Error("Migración previa incompleta");
    await guardarAsientos(cliente(escritura), databaseId, asientos);
    nuevos++;
  }

  const tablas = Object.fromEntries(
    await Promise.all(
      [
        "recibos",
        "aplicaciones_pago",
        "aplicaciones_cargo",
        "anulaciones",
        "movimientos_saldo",
      ].map(
        async (name) =>
          [name, await listarFilas(db, databaseId, name)] as const,
      ),
    ),
  );
  const control = proyectarLibro(eventos, tablas);
  console.log(
    `Libro verificado. ${eventos.length} eventos, ${control.length} recibos, ${nuevos} eventos migrados.`,
  );
}
void migrar().catch((error) => {
  console.error(
    "Migración de Dev detenida",
    error instanceof Error ? error.message : "error inesperado",
  );
  process.exitCode = 1;
});
