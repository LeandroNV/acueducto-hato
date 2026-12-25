import { identidad, config } from "@/features/acceso/sesion";
import { proyectoProduccion } from "@/features/acceso/entorno";
import { consultaRecaudos } from "@/features/pagos/reporte-recaudos";
import { filtrosCartera } from "@/features/pagos/reporte-cartera";
import { crearExcelCartera } from "@/features/pagos/excel-cartera";
import { leerReporteCartera } from "@/infraestructura/appwrite/reporte-cartera";

const privado = { "Cache-Control": "private, no-store" };
export async function POST(request: Request) {
  const actor = await identidad();
  if (!actor || actor === "denegado" || !consultaRecaudos(actor.rol))
    return new Response("Acceso no autorizado", {
      status: 403,
      headers: privado,
    });
  const entrada = filtrosCartera.safeParse(
    await request.json().catch(() => null),
  );
  if (!entrada.success)
    return new Response("Revisa los filtros", {
      status: 400,
      headers: privado,
    });
  try {
    const reporte = await leerReporteCartera(entrada.data);
    const archivo = await crearExcelCartera(
      reporte,
      entrada.data,
      config()?.project === proyectoProduccion ? "Acueducto Hato" : "Práctica",
    );
    return new Response(new Uint8Array(archivo), {
      headers: {
        ...privado,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="cartera-${reporte.dia}.xlsx"`,
      },
    });
  } catch {
    return new Response("No se pudo generar el reporte", {
      status: 503,
      headers: privado,
    });
  }
}
