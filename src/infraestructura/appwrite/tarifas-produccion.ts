import { createHash } from "node:crypto";
import { z } from "zod";
import {
  validarNuevaTarifa,
  type TarifaRegistrada,
} from "@/features/pagos/administracion-tarifas";

export const tarifasApertura = [
  { $id: "anualidad-2021", desde: "2021-01-01", valor: 60000 },
  { $id: "anualidad-2023", desde: "2023-01-01", valor: 65000 },
] as const;

export const filaTarifa = z.object({
  $id: z.string().min(1),
  $createdAt: z.iso.datetime({ offset: true }),
  desde: z.iso.date(),
  valor: z.number().int().positive(),
});

type Operacion = {
  $id: string;
  revision: number;
  actor_id: string;
  tipo: string;
  huella: string;
};

export function conciliarTarifasProduccion(
  filas: z.infer<typeof filaTarifa>[],
  operaciones: Operacion[],
): TarifaRegistrada[] {
  const porId = new Map(filas.map((t) => [t.$id, t]));
  const historial: TarifaRegistrada[] = tarifasApertura.map((t) => {
    const fila = porId.get(t.$id);
    if (!fila || fila.desde !== t.desde || fila.valor !== t.valor)
      throw Error("La tarifa de apertura no concilia");
    return { desde: t.desde, valor: t.valor };
  });
  const registradas = operaciones.filter((o) => o.tipo === "registrar_tarifa");
  if (
    filas.length !== tarifasApertura.length + registradas.length ||
    porId.size !== filas.length
  )
    throw Error("Tarifas sin operación auditada");
  for (const operacion of registradas) {
    const fila = porId.get(operacion.$id);
    if (!fila || tarifasApertura.some((t) => t.$id === fila.$id))
      throw Error("Falta la tarifa auditada");
    const anterior = historial.at(-1)!;
    const solicitud = {
      intento: fila.$id,
      desde: fila.desde,
      valor: fila.valor,
      anterior: { desde: anterior.desde, valor: anterior.valor },
    };
    const huella = createHash("sha256")
      .update(JSON.stringify({ tipo: "registrar_tarifa", solicitud }))
      .digest("hex");
    if (
      huella !== operacion.huella ||
      validarNuevaTarifa(historial, solicitud, fila.desde)
    )
      throw Error("La tarifa no concilia con su auditoría");
    historial.push({
      desde: fila.desde,
      valor: fila.valor,
      registrada: fila.$createdAt,
      actor: operacion.actor_id,
    });
  }
  return historial;
}
