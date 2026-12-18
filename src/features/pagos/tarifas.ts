import type { Registro } from "../titulares/dominio";

export type Tarifa = { desde: string; valor: number };

const calendario = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Bogota",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function fechaBogota(instante: Date) {
  const partes = calendario.formatToParts(instante);
  const campo = (tipo: "year" | "month" | "day") =>
    partes.find((p) => p.type === tipo)?.value;
  return `${campo("year")}-${campo("month")}-${campo("day")}`;
}

export function tarifaAlDia(tarifas: readonly Tarifa[], dia: string): Tarifa {
  let vigente: Tarifa | undefined;
  const fechas = new Set<string>();
  for (const tarifa of tarifas) {
    const fecha = new Date(tarifa.desde + "T00:00:00.000Z");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(tarifa.desde) ||
      !Number.isFinite(fecha.valueOf()) ||
      fecha.toISOString().slice(0, 10) !== tarifa.desde ||
      !Number.isSafeInteger(tarifa.valor) ||
      tarifa.valor <= 0 ||
      fechas.has(tarifa.desde)
    )
      throw new Error("Vigencia o importe de tarifa inválidos");
    fechas.add(tarifa.desde);
    if (tarifa.desde <= dia && (!vigente || tarifa.desde > vigente.desde))
      vigente = tarifa;
  }
  if (!vigente) throw new Error("Falta una tarifa vigente");
  return vigente;
}

export type RegistroAnual = {
  anio: number;
  estado: "Pagado" | "Pendiente" | "Sin información" | "No aplica";
  valor?: number;
};

export function proyectarCuotas(
  punto: number,
  historico: readonly RegistroAnual[],
  primerAnio: number | undefined,
  dia: string,
  valor: number,
): Registro[] {
  const corte = Number(dia.slice(0, 4));
  const registros = new Map<number, Registro>();
  for (const r of historico) {
    if (r.anio > corte) continue;
    if (registros.has(r.anio))
      throw new Error("El punto tiene dos registros del mismo año");
    if (r.estado === "Pagado") {
      if (!r.valor) throw new Error("Falta el importe histórico");
      registros.set(r.anio, {
        punto,
        anio: r.anio,
        estado: r.estado,
        valor: r.valor,
      });
    } else if (r.estado === "Pendiente") {
      registros.set(r.anio, { punto, anio: r.anio, estado: r.estado, valor });
    } else {
      registros.set(r.anio, { punto, anio: r.anio, estado: r.estado });
    }
  }

  if (primerAnio !== undefined) {
    for (let anio = primerAnio; anio <= corte; anio++) {
      if (!registros.has(anio))
        registros.set(anio, { punto, anio, estado: "Pendiente", valor });
    }
  }
  return [...registros.values()].sort((a, b) => b.anio - a.anio);
}
