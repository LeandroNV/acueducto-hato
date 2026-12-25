import type { Recibo } from "../pagos/dominio";
import { aplicar } from "../pagos/dominio";
import { adjuntarCargos, type OtrosCargos } from "../pagos/cargos";
import type { Titular } from "./dominio";

export type PuntosAplicados = Record<string, Record<number, string>>;

export function aplicarProduccion(
  base: Titular & { idsPuntos: string[] },
  recibos: Recibo[],
  cargos: OtrosCargos,
  puntosAplicados: PuntosAplicados,
): Titular {
  const vigentes = new Map(
    base.idsPuntos.flatMap((id, i) =>
      base.periodosPuntos?.[i]?.traspasado ? [] : [[id, i + 1] as const],
    ),
  );
  const propios = cargos.cargos.filter((c) =>
    c.punto_id ? vigentes.has(c.punto_id) : c.titular_id === base.id,
  );
  const conCargos = adjuntarCargos(base, {
    cargos: propios.map((c) => ({ ...c, titular_id: base.id })),
    anulados: cargos.anulados,
  });
  const idsCargos = new Map(
    propios.map((c) => [c.$id, c.punto_id ? vigentes.get(c.punto_id)! : 0]),
  );
  const proyeccion = recibos.flatMap((r) => {
    const lineas = r.lineas.flatMap((l) => {
      const punto = l.cargoId
        ? idsCargos.get(l.cargoId)
        : vigentes.get(puntosAplicados[r.numero]?.[l.punto]);
      return punto === undefined ? [] : [{ ...l, punto }];
    });
    if (!lineas.length && r.id !== base.id) return [];
    return [
      {
        ...r,
        id: base.id,
        credito: r.id === base.id ? r.credito : 0,
        consumos: r.id === base.id ? r.consumos : undefined,
        lineas,
      },
    ];
  });
  return aplicar(conCargos, proyeccion);
}
