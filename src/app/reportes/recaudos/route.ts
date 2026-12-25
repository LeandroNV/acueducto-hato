import { identidad, config } from "@/features/acceso/sesion";
import { proyectoProduccion } from "@/features/acceso/entorno";
import {
  consultaRecaudos,
  filtrosRecaudos,
  proyectarRecaudos,
} from "@/features/pagos/reporte-recaudos";
import { leerCaja } from "@/infraestructura/appwrite/caja";
import { crearExcelRecaudos } from "@/features/pagos/excel-recaudos";

const privado = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !consultaRecaudos(actor.rol))
    return new Response("Acceso no autorizado", {
      status: 403,
      headers: privado,
    });
  const entrada = filtrosRecaudos.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!entrada.success)
    return new Response("Revisa el período y los filtros", {
      status: 400,
      headers: privado,
    });
  try {
    const { recibos, operadores } = await leerCaja();
    const entorno =
      config()?.project === proyectoProduccion ? "Acueducto Hato" : "Práctica";
    const reporte = proyectarRecaudos(recibos, entrada.data, operadores);
    const archivo = await crearExcelRecaudos(reporte, entrada.data, entorno);
    return new Response(new Uint8Array(archivo), {
      headers: {
        ...privado,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="recaudos-${entrada.data.desde}-${entrada.data.hasta}.xlsx"`,
      },
    });
  } catch {
    return new Response("No se pudo generar el reporte", {
      status: 503,
      headers: privado,
    });
  }
}
