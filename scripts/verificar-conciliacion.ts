import { readFileSync } from "node:fs";
import { z } from "zod";
import { aplicar } from "../src/features/pagos/dominio";
import { proyectarCuotas } from "../src/features/pagos/tarifas";
import { pendiente, type Titular } from "../src/features/titulares/dominio";

const id = z.string().min(1);
const entero = z.number().int().nonnegative();
const esquema = z.object({
  version: z.literal(1),
  corte: z.number().int().min(2021).max(9998),
  tarifa_vigente: entero.positive(),
  titulares: z.array(
    z.object({ id, nombre: id, documento: z.string().optional() }),
  ),
  puntos: z.array(
    z.object({
      id,
      titular_id: id,
      primer_anio: entero,
      ultimo_anio: entero.nullable(),
    }),
  ),
  cuotas: z.array(
    z.object({
      id,
      punto_id: id,
      anio: entero,
      estado: z.enum(["Pagado", "Pendiente"]),
      abono_historico: entero,
      valor_liquidado: entero.nullable(),
    }),
  ),
  pagos_historicos: z.array(
    z.object({
      id,
      titular_id: id,
      anio_obligacion: entero,
      valor: entero,
      aplicaciones: z.array(
        z.object({ cuota_id: id, valor: entero.positive() }),
      ),
    }),
  ),
  resumen: z.object({
    titulares: entero,
    puntos_vigentes: entero,
    puntos_historicos: entero,
    cuotas: entero,
    cuotas_liquidadas: entero,
    titulares_con_saldo: entero,
    titulares_al_dia: entero,
    pagos_historicos: entero,
    saldo_pendiente: entero,
    saldo_por_anio: z.record(z.string(), entero),
  }),
});

function verificar(ruta: string) {
  const paquete = esquema.parse(JSON.parse(readFileSync(ruta, "utf8")));
  const mapaTitulares = new Map(paquete.titulares.map((t) => [t.id, t]));
  const mapaPuntos = new Map(paquete.puntos.map((p) => [p.id, p]));
  const mapaCuotas = new Map(paquete.cuotas.map((c) => [c.id, c]));
  const mapaPagos = new Map(paquete.pagos_historicos.map((p) => [p.id, p]));
  if (
    mapaTitulares.size !== paquete.titulares.length ||
    mapaPuntos.size !== paquete.puntos.length ||
    mapaCuotas.size !== paquete.cuotas.length ||
    mapaPagos.size !== paquete.pagos_historicos.length
  )
    throw Error("Identificadores repetidos");
  if (
    paquete.puntos.some((p) => !mapaTitulares.has(p.titular_id)) ||
    paquete.cuotas.some((c) => !mapaPuntos.has(c.punto_id))
  )
    throw Error("Referencias incompletas");
  const aplicaciones = new Map<string, number>();
  for (const pago of paquete.pagos_historicos) {
    if (pago.valor !== pago.aplicaciones.reduce((sum, a) => sum + a.valor, 0))
      throw Error("El pago no concilia");
    for (const a of pago.aplicaciones) {
      const cuota = mapaCuotas.get(a.cuota_id);
      if (
        !cuota ||
        cuota.anio !== pago.anio_obligacion ||
        mapaPuntos.get(cuota.punto_id)?.titular_id !== pago.titular_id ||
        aplicaciones.has(a.cuota_id)
      )
        throw Error("Aplicación histórica inválida");
      aplicaciones.set(a.cuota_id, a.valor);
    }
  }
  if (
    paquete.cuotas.some(
      (c) =>
        c.abono_historico !== (aplicaciones.get(c.id) ?? 0) ||
        (c.estado === "Pagado"
          ? c.valor_liquidado !== c.abono_historico || c.abono_historico <= 0
          : c.valor_liquidado !== null ||
            c.abono_historico >= paquete.tarifa_vigente),
    )
  )
    throw Error("Estado de apertura incoherente");

  const dia = `${paquete.corte}-12-31`;
  const titulares: Titular[] = paquete.titulares.map((t) => {
    const puntos = paquete.puntos.filter((p) => p.titular_id === t.id);
    const registros = puntos.flatMap((p, indice) =>
      proyectarCuotas(
        indice + 1,
        paquete.cuotas
          .filter((c) => c.punto_id === p.id)
          .map((c) => ({
            anio: c.anio,
            estado: c.estado,
            valor: c.valor_liquidado ?? undefined,
            abonoHistorico:
              c.estado === "Pendiente" ? c.abono_historico : undefined,
          })),
        p.primer_anio,
        dia,
        paquete.tarifa_vigente,
        p.ultimo_anio ?? undefined,
      ),
    );
    return aplicar(
      {
        ...t,
        puntos: puntos.filter((p) => p.ultimo_anio === null).length,
        registros,
      },
      [],
    );
  });
  const registros = titulares.flatMap((t) => t.registros);
  const titularesConSaldo = titulares.filter(
    (t) => pendiente(t.registros) > 0,
  ).length;
  const saldoPorAnio = Object.fromEntries(
    Object.keys(paquete.resumen.saldo_por_anio).map((anio) => [
      anio,
      pendiente(registros.filter((r) => r.anio === Number(anio))),
    ]),
  );
  const resumen = {
    titulares: titulares.length,
    puntos_vigentes: titulares.reduce((s, t) => s + t.puntos, 0),
    puntos_historicos: paquete.puntos.length,
    cuotas: registros.length,
    cuotas_liquidadas: registros.filter((r) => r.estado === "Pagado").length,
    titulares_con_saldo: titularesConSaldo,
    titulares_al_dia: titulares.length - titularesConSaldo,
    pagos_historicos: paquete.pagos_historicos.reduce((s, p) => s + p.valor, 0),
    saldo_pendiente: pendiente(registros),
    saldo_por_anio: saldoPorAnio,
  };
  if (JSON.stringify(resumen) !== JSON.stringify(paquete.resumen))
    throw Error("La proyección de la app no concilia con el paquete");
  return resumen;
}

try {
  if (!process.argv[2]) throw Error("Falta la ruta del paquete");
  console.log(JSON.stringify(verificar(process.argv[2]), null, 2));
} catch {
  console.error(
    "El paquete privado no pasó la verificación de la proyección contable.",
  );
  process.exitCode = 1;
}
