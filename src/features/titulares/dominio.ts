export type Registro = {
  punto: number;
  anio: number;
  cargoId?: string;
  concepto?: string;
  motivoAnulacion?: string;
} & (
  | {
      estado: "Pagado" | "Pendiente";
      valor: number;
      abonado?: number;
      abonoHistorico?: number;
    }
  | { estado: "Sin información" | "No aplica" }
  | { estado: "Anulado"; valor: number }
);
export type Titular = {
  id: string;
  nombre: string;
  credito?: number;
  documento?: string;
  puntos: number;
  periodosPuntos?: {
    punto: number;
    desde: number;
    hasta?: number;
    id?: string;
    traspasado?: boolean;
  }[];
  registros: Registro[];
};
export function buscar(texto: string) {
  return texto
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}
export function normalizarDocumento(texto: string) {
  return buscar(texto).replace(/[.,\s-]/g, "");
}
export function coincide(t: Pick<Titular, "nombre" | "documento">, q: string) {
  const filtro = buscar(q);
  const documento = normalizarDocumento(q);
  return (
    buscar(t.nombre).includes(filtro) ||
    (!!documento &&
      !!t.documento &&
      normalizarDocumento(t.documento).includes(documento))
  );
}
export function pendiente(registros: Registro[]) {
  return registros.reduce((sum, r) => {
    if (r.estado !== "Pendiente") return sum;
    if (
      r.valor <= 0 ||
      !Number.isSafeInteger(r.valor) ||
      !Number.isSafeInteger(sum + r.valor)
    )
      throw Error("Importe inválido");
    return sum + r.valor;
  }, 0);
}
export const cop = (n: number) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(n);
export const fecha = (d: Date) =>
  new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    dateStyle: "long",
  }).format(d);
