import { cookies } from "next/headers";
import { config, acceso } from "@/features/acceso/sesion";

export async function POST(request: Request) {
  const cfg = config();
  const token = cfg && (await cookies()).get(cfg.cookie)?.value;
  const referencia = request.headers.get("x-hato-sesion");
  if (!cfg || !token || !referencia) return new Response(null, { status: 401 });
  let sesion;
  try {
    sesion = await acceso(cfg).sesiones.consultar(
      token,
      request.headers.get("x-hato-actividad") === "1",
      referencia,
    );
  } catch {
    return new Response(null, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (!sesion) return new Response(null, { status: 401 });
  return Response.json(
    { restante: sesion.vence - Date.now() },
    {
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
