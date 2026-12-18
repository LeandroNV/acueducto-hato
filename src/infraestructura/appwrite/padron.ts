import "server-only";
import { Client, Query, TablesDB, type Models } from "node-appwrite";
import { z } from "zod";
import { config } from "@/features/acceso/sesion";
import { proyectoDev } from "@/features/acceso/entorno";
import {
  fechaBogota,
  proyectarCuotas,
  tarifaAlDia,
  type Tarifa,
} from "@/features/pagos/tarifas";
import { leerOperaciones } from "./cargos";
import type { TarifaRegistrada } from "@/features/pagos/administracion-tarifas";
import type { Titular } from "@/features/titulares/dominio";

const id = z.string().min(1);
const titular = z.object({ $id: id, nombre: id, documento: id.nullish() });
const punto = z.object({ $id: id, codigo: id });
const titularidad = z.object({ titular_id: id, punto_id: id });
const anio = z.number().int().min(1900).max(9999);
const cuota = z.discriminatedUnion("estado", [
  z.object({
    punto_id: id,
    anio,
    estado: z.enum(["Pagado", "Pendiente"]),
    valor: z.number().int().positive(),
  }),
  z.object({
    punto_id: id,
    anio,
    estado: z.enum(["Sin información", "No aplica"]),
  }),
]);

export async function filas<T>(
  db: TablesDB,
  databaseId: string,
  tableId: string,
  esquema: z.ZodType<T>,
  campos: string[],
  filtros: string[] = [],
) {
  const resultado: T[] = [];
  const limite = 100;
  let cursor: string | undefined;
  for (;;) {
    const { rows }: Models.RowList<Models.DefaultRow> =
      await db.listRows<Models.DefaultRow>({
        databaseId,
        tableId,
        total: false,
        ttl: 0,
        queries: [
          Query.select(campos),
          ...filtros,
          Query.orderAsc("$id"),
          Query.limit(limite),
          ...(cursor ? [Query.cursorAfter(cursor)] : []),
        ],
      });
    resultado.push(...rows.map((row) => esquema.parse(row)));
    if (rows.length < limite) return resultado;
    const siguiente = rows.at(-1)?.$id;
    if (!siguiente || siguiente === cursor)
      throw new Error("Cursor de padrón inválido");
    cursor = siguiente;
  }
}

// La ruta comprueba sesión y rol antes de leer la proyección ficticia.
export async function leerPadronDev(ahora = new Date()): Promise<{
  titulares: (Titular & { idsPuntos: string[] })[];
  tarifa: Tarifa;
  dia: string;
  tarifas: TarifaRegistrada[];
}> {
  const cfg = config();
  const databaseId = process.env.APPWRITE_DATABASE_ID;
  const clave = process.env.APPWRITE_ROWS_READ_KEY;
  if (cfg?.project !== proyectoDev || !databaseId || !clave)
    throw new Error("Lectura de padrón sin configurar");

  const db = new TablesDB(
    new Client()
      .setEndpoint(cfg.endpoint)
      .setProject(cfg.project)
      .setKey(clave),
  );
  const [titulares, puntos, titularidades, cuotas, tarifas, primeros] =
    await Promise.all([
      filas(
        db,
        databaseId,
        "titulares",
        titular,
        ["$id", "nombre", "documento"],
        [Query.equal("estado", "activo")],
      ),
      filas(db, databaseId, "puntos", punto, ["$id", "codigo"]),
      filas(
        db,
        databaseId,
        "titularidades",
        titularidad,
        ["$id", "titular_id", "punto_id"],
        [Query.isNull("hasta")],
      ),
      filas(db, databaseId, "cuotas_prueba", cuota, [
        "$id",
        "punto_id",
        "anio",
        "estado",
        "valor",
      ]),
      filas(
        db,
        databaseId,
        "tarifas",
        z.object({
          $id: id,
          $createdAt: z.string(),
          desde: z.iso.date(),
          valor: z.number().int().positive(),
        }),
        ["$id", "$createdAt", "desde", "valor"],
      ),
      filas(
        db,
        databaseId,
        "inicio_cuotas_dev",
        z.object({ $id: id, primer_anio: anio }),
        ["$id", "primer_anio"],
      ),
    ]);

  const puntosPorId = new Map(puntos.map((p) => [p.$id, p]));
  const puntosPorTitular = new Map<string, z.infer<typeof punto>[]>();
  const asignados = new Set<string>();
  for (const { titular_id, punto_id } of titularidades) {
    const actual = puntosPorId.get(punto_id);
    if (!actual || asignados.has(punto_id))
      throw new Error("Titularidad activa inválida");
    asignados.add(punto_id);
    const lista = puntosPorTitular.get(titular_id) ?? [];
    lista.push(actual);
    puntosPorTitular.set(titular_id, lista);
  }

  const cuotasPorPunto = new Map<string, z.infer<typeof cuota>[]>();
  for (const registro of cuotas) {
    if (!puntosPorId.has(registro.punto_id)) throw new Error("Cuota sin punto");
    const lista = cuotasPorPunto.get(registro.punto_id) ?? [];
    lista.push(registro);
    cuotasPorPunto.set(registro.punto_id, lista);
  }

  const dia = fechaBogota(ahora);
  const tarifa = tarifaAlDia(tarifas, dia);
  const primerPeriodo = new Map(primeros.map((r) => [r.$id, r.primer_anio]));
  const padron = titulares.map(({ $id, nombre, documento }) => {
    const propios = puntosPorTitular.get($id) ?? [];
    propios.sort((a, b) =>
      a.codigo.localeCompare(b.codigo, "es", { numeric: true }),
    );
    const registros = propios.flatMap((p, indice) =>
      proyectarCuotas(
        indice + 1,
        cuotasPorPunto.get(p.$id) ?? [],
        primerPeriodo.get(p.$id),
        dia,
        tarifa.valor,
      ),
    );
    return {
      id: $id,
      nombre,
      documento: documento ?? undefined,
      puntos: propios.length,
      idsPuntos: propios.map((p) => p.$id),
      registros,
    };
  });
  const operaciones = await leerOperaciones(db, databaseId);
  const autores = new Map(
    operaciones
      .filter((o) => o.tipo === "registrar_tarifa")
      .map((o) => [o.$id, o.actor_id]),
  );
  return {
    titulares: padron,
    dia,
    tarifa: { desde: tarifa.desde, valor: tarifa.valor },
    tarifas: tarifas.map((t) => ({
      desde: t.desde,
      valor: t.valor,
      registrada: t.$createdAt,
      actor: autores.get(t.$id),
    })),
  };
}
