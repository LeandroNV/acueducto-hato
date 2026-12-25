import { identidad, config } from "@/features/acceso/sesion";
import { proyectoProduccion } from "@/features/acceso/entorno";
import { consultaRecaudos } from "@/features/pagos/reporte-recaudos";
import { periodoCierre, mismoPeriodo } from "@/features/pagos/cierres";
import { proyectarBalance } from "@/features/pagos/balance-financiero";
import { crearExcelBalance } from "@/features/pagos/excel-balance";
import { leerCaja } from "@/infraestructura/appwrite/caja";

const privado = { "Cache-Control": "private, no-store" };
export async function GET(request: Request) {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !consultaRecaudos(actor.rol))
    return new Response("Acceso no autorizado", {
      status: 403,
      headers: privado,
    });
  const entrada = periodoCierre.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!entrada.success)
    return new Response("Ejercicio inválido", {
      status: 400,
      headers: privado,
    });
  try {
    const { recibos, egresos, operadores, aperturaCaja, cierres } =
      await leerCaja();
    const cierre = cierres.registros.find(
      (c) => !c.reapertura && mismoPeriodo(c.solicitud.periodo, entrada.data),
    );
    if (!cierre)
      return new Response("El ejercicio no está cerrado", {
        status: 409,
        headers: privado,
      });
    const rango = { desde: cierre.resumen.desde, hasta: cierre.resumen.hasta };
    const informe = proyectarBalance(
      recibos,
      egresos.egresos,
      rango,
      operadores,
      aperturaCaja.apertura,
    );
    const archivo = await crearExcelBalance(
      informe,
      rango,
      config()?.project === proyectoProduccion ? "Acueducto Hato" : "Práctica",
      cierre,
    );
    return new Response(new Uint8Array(archivo), {
      headers: {
        ...privado,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="cierre-${entrada.data.periodo}.xlsx"`,
      },
    });
  } catch {
    return new Response("No se pudo generar el cierre", {
      status: 503,
      headers: privado,
    });
  }
}
