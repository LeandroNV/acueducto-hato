import type { Titular } from "../titulares/dominio";
export type Rol = "admin" | "tesorero" | "contador" | "consulta";
export const cobra = (rol: Rol) => rol === "admin" || rol === "tesorero";
export const anula = (rol: Rol) => rol === "admin" || rol === "contador";
export function primerPeriodo(alta: number) {
  if (!Number.isInteger(alta) || alta < 1) throw Error("Alta inválida");
  return alta + 1;
}
function pesos(n: number) {
  if (!Number.isSafeInteger(n) || n < 0)
    throw Error("Usa pesos enteros positivos");
  return n;
}
export function saldo(tarifaVigente: number, abonado: number, cerrada = false) {
  if (cerrada) return 0;
  return Math.max(0, pesos(tarifaVigente) - pesos(abonado));
}
export type Cuota = {
  punto: number;
  anio: number;
  valor: number;
  cargoId?: string;
  concepto?: string;
};
export function claveCuota(c: {
  punto: number;
  anio: number;
  cargoId?: string;
}) {
  return c.cargoId ? "cargo:" + c.cargoId : c.punto + "-" + c.anio;
}
export function nombreCuota(c: {
  punto: number;
  anio: number;
  cargoId?: string;
  concepto?: string;
}) {
  return c.cargoId
    ? (c.concepto ?? "Cargo adicional")
    : "Punto " + c.punto + " · " + c.anio;
}
export type Metodo = "Efectivo" | "Nequi" | "Transferencia";
export type Destino = "Vueltas" | "Saldo a favor";
export function distribuir(cuotas: Cuota[], importe: number) {
  let resto = pesos(importe);
  return [...cuotas]
    .sort((a, b) => a.anio - b.anio || a.punto - b.punto)
    .map((c) => {
      const abono = Math.min(pesos(c.valor), resto);
      resto -= abono;
      return { ...c, abono };
    });
}
type Linea = Cuota & { abono: number };
export function calcular(
  lineas: Linea[],
  recibido: number,
  objetivo: number,
  destino: Destino,
  usado = 0,
) {
  const claves = new Set<string>();
  const aplicado = lineas.reduce((s, c) => {
    const k = claveCuota(c);
    if (claves.has(k) || pesos(c.abono) > pesos(c.valor))
      throw Error("Distribución inválida");
    claves.add(k);
    return pesos(s + c.abono);
  }, 0);
  if (
    !aplicado ||
    aplicado !== pesos(objetivo) ||
    pesos(usado) > aplicado ||
    aplicado - usado > pesos(recibido)
  )
    throw Error("Revisa el importe y la distribución");
  const extra = recibido - (aplicado - usado);
  if (usado && (destino !== "Vueltas" || (usado === aplicado && recibido > 0)))
    throw Error("Revisa el saldo a favor y el dinero recibido");
  if (
    extra &&
    destino === "Saldo a favor" &&
    lineas.some((l) => l.valor > l.abono)
  )
    throw Error("Completa las cuotas seleccionadas antes de acreditar saldo");
  return {
    aplicado,
    recibido,
    vueltas: destino === "Vueltas" ? extra : 0,
    credito: destino === "Saldo a favor" ? extra : 0,
  };
}
export type Recibo = ReturnType<typeof calcular> & {
  numero: string;
  id: string;
  nombre: string;
  metodo: Metodo | "Saldo a favor";
  consumos?: { numero: string; importe: number }[];
  lineas: Linea[];
  fecha: string;
  rol: Rol;
  reverso?: { motivo: string; fecha: string; rol: Rol };
};
export function saldoUsado(r: Recibo) {
  return r.consumos?.reduce((s, c) => pesos(s + pesos(c.importe)), 0) ?? 0;
}

// El crédito pertenece al titular y conserva la referencia al recibo de origen.
export function consumirSaldo(
  prev: Iterable<Recibo>,
  id: string,
  importe: number,
) {
  let falta = pesos(importe);
  const disponibles = new Map<string, number>();
  const gastado = new Map<string, number>();
  for (const r of prev) {
    if (r.id !== id || r.reverso) continue;
    if (r.credito) disponibles.set(r.numero, r.credito);
    for (const c of r.consumos ?? [])
      gastado.set(c.numero, pesos((gastado.get(c.numero) ?? 0) + c.importe));
  }
  const consumos: NonNullable<Recibo["consumos"]> = [];
  for (const [numero, valor] of [...disponibles].sort(([a], [b]) =>
    a.localeCompare(b, "es", { numeric: true }),
  )) {
    if (!falta) break;
    const parte = Math.min(falta, pesos(valor - (gastado.get(numero) ?? 0)));
    if (parte) consumos.push({ numero, importe: parte });
    falta -= parte;
  }
  if (falta) throw Error("El saldo cambió");
  return consumos;
}

export function bloqueoSaldo(r: Recibo, historial: Iterable<Recibo>) {
  if (r.credito)
    for (const pago of historial) {
      if (
        !pago.reverso &&
        pago.id === r.id &&
        pago.consumos?.some((c) => c.numero === r.numero)
      )
        return (
          "El recibo " +
          pago.numero +
          " usó este saldo a favor. Anula primero ese pago."
        );
    }
}

export function registrar(
  prev: Recibo[],
  rol: Rol,
  t: Titular,
  lineas: Linea[],
  metodo: Metodo,
  recibido: number,
  objetivo: number,
  destino: Destino,
  ahora: Date,
  usado = 0,
): Recibo {
  if (!cobra(rol)) throw Error("Sin permiso para cobrar");
  for (const l of lineas) {
    const r = t.registros.find((r) => claveCuota(r) === claveCuota(l));
    if (
      r?.estado !== "Pendiente" ||
      r.valor !== l.valor ||
      r.punto !== l.punto ||
      r.anio !== l.anio ||
      r.concepto !== l.concepto
    )
      throw Error("El saldo cambió");
  }
  const importes = calcular(lineas, recibido, objetivo, destino, usado);
  const consumos = usado ? consumirSaldo(prev, t.id, usado) : undefined;
  const anio = new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    year: "numeric",
  }).format(ahora);
  const n = prev.filter((r) => r.numero.startsWith(anio + "-")).length + 1;
  return {
    ...importes,
    numero: anio + "-" + String(n).padStart(6, "0"),
    id: t.id,
    nombre: t.nombre,
    metodo: recibido ? metodo : "Saldo a favor",
    ...(consumos ? { consumos } : {}),
    lineas: lineas
      .filter((l) => l.abono)
      .map(({ punto, anio, valor, abono, cargoId, concepto }) => ({
        punto,
        anio,
        valor,
        abono,
        ...(cargoId ? { cargoId, concepto } : {}),
      })),
    fecha: ahora.toISOString(),
    rol,
  };
}
export function anular(
  r: Recibo,
  rol: Rol,
  motivo: string,
  ahora: Date,
  historial: Iterable<Recibo> = [],
): Recibo {
  const bloqueo = bloqueoSaldo(r, historial);
  if (bloqueo) throw Error(bloqueo);
  if (
    !anula(rol) ||
    r.reverso ||
    !motivo.trim() ||
    ahora.getTime() < Date.parse(r.fecha)
  )
    throw Error("Anulación no permitida");
  return {
    ...r,
    reverso: { motivo: motivo.trim(), fecha: ahora.toISOString(), rol },
  };
}
function importePendiente(
  tarifa: number,
  pagos: { recibo: Recibo; linea: Linea }[],
  abonoHistorico = 0,
) {
  const ordenados = [...pagos].sort(
    (a, b) =>
      a.recibo.fecha.localeCompare(b.recibo.fecha) ||
      Number(a.recibo.numero.replace("-", "")) -
        Number(b.recibo.numero.replace("-", "")),
  );
  const abonado = ordenados.reduce(
    (total, p) => (p.recibo.reverso ? total : total + p.linea.abono),
    pesos(abonoHistorico),
  );
  const cierreValido = ordenados.some(({ recibo, linea }, indice) => {
    if (recibo.reverso || linea.abono !== linea.valor) return false;
    const abonosEnElCierre = ordenados
      .slice(0, indice)
      .reduce(
        (total, anterior) =>
          !anterior.recibo.reverso ||
          anterior.recibo.reverso.fecha >= recibo.fecha
            ? total + anterior.linea.abono
            : total,
        abonoHistorico,
      );
    return abonado >= abonosEnElCierre + linea.valor;
  });
  return { abonado, valor: cierreValido ? 0 : saldo(tarifa, abonado) };
}
export function aplicar(t: Titular, recibos: Recibo[]): Titular {
  const propios = recibos.filter((r) => r.id === t.id);
  const credito = pesos(
    propios.reduce(
      (s, r) => (r.reverso ? s : s + r.credito - saldoUsado(r)),
      0,
    ),
  );
  const pagos = new Map<string, { recibo: Recibo; linea: Linea }[]>();
  for (const recibo of propios) {
    for (const linea of recibo.lineas) {
      const clave = claveCuota(linea);
      const previos = pagos.get(clave) ?? [];
      previos.push({ recibo, linea });
      pagos.set(clave, previos);
    }
  }
  return {
    ...t,
    credito,
    registros: t.registros.map((r) => {
      if (r.estado !== "Pendiente") return r;
      const { abonado, valor } = importePendiente(
        r.valor,
        pagos.get(claveCuota(r)) ?? [],
        r.abonoHistorico,
      );
      return valor
        ? { ...r, valor, abonado }
        : { ...r, estado: "Pagado" as const };
    }),
  };
}
export function generarCuotas(
  punto: number,
  alta: number,
  corte: number,
  tarifaVigente: number,
  inicioHistorico?: number,
): Cuota[] {
  const inicio = inicioHistorico ?? primerPeriodo(alta);
  if (
    !Number.isSafeInteger(inicio) ||
    !Number.isSafeInteger(corte) ||
    inicio < 1 ||
    corte > 9999 ||
    !pesos(tarifaVigente)
  )
    throw Error("Revisa el período o la tarifa");
  return Array.from({ length: Math.max(0, corte - inicio + 1) }, (_, i) => ({
    punto,
    anio: inicio + i,
    valor: tarifaVigente,
  }));
}
