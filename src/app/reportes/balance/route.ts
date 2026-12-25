import { identidad, config } from "@/features/acceso/sesion";
import { proyectoProduccion } from "@/features/acceso/entorno";
import { consultaRecaudos } from "@/features/pagos/reporte-recaudos";
import {
  filtrosBalance,
  proyectarBalance,
} from "@/features/pagos/balance-financiero";
import { fechaBogota } from "@/features/pagos/tarifas";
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
  const entrada = filtrosBalance.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!entrada.success || entrada.data.hasta > fechaBogota(new Date()))
    return new Response("Revisa el período", { status: 400, headers: privado });
  try {
    const { recibos, egresos, operadores, aperturaCaja } = await leerCaja();
    if (!egresos.disponibles) throw Error("Historial no disponible");
    const entorno =
      config()?.project === proyectoProduccion ? "Acueducto Hato" : "Práctica";
    const archivo = await crearExcelBalance(
      proyectarBalance(
        recibos,
        egresos.egresos,
        entrada.data,
        operadores,
        aperturaCaja.apertura,
      ),
      entrada.data,
      entorno,
    );
    return new Response(new Uint8Array(archivo), {
      headers: {
        ...privado,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="balance-${entrada.data.desde}-${entrada.data.hasta}.xlsx"`,
      },
    });
  } catch {
    return new Response("No se pudo generar el balance", {
      status: 503,
      headers: privado,
    });
  }
}
