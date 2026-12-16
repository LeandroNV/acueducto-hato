import { generarCuotas } from "../pagos/dominio";
import type { Titular, Registro } from "./dominio";
const pagado = (punto: number, anio: number): Registro => ({
  punto,
  anio,
  estado: "Pagado",
  valor: 65000,
});
const cuota = (punto: number): Registro => ({
  punto,
  anio: 2026,
  estado: "Pendiente",
  valor: 65000,
});
export const muestra: Titular[] = [
  {
    id: "01",
    nombre: "Amalia del Río",
    documento: "000001",
    puntos: 2,
    registros: [
      cuota(1),
      pagado(1, 2025),
      cuota(2),
      { punto: 2, anio: 2025, estado: "No aplica" },
    ],
  },
  {
    id: "02",
    nombre: "Bruno Robles",
    puntos: 1,
    registros: [pagado(1, 2026), pagado(1, 2025)],
  },
  {
    id: "03",
    nombre: "Celia Castaño",
    puntos: 1,
    registros: [cuota(1), { punto: 1, anio: 2025, estado: "Sin información" }],
  },
  {
    id: "04",
    nombre: "Darío Montes",
    puntos: 1,
    registros: [pagado(1, 2026), pagado(1, 2025)],
  },
  {
    id: "05",
    nombre: "Elena Sol",
    puntos: 1,
    registros: generarCuotas(1, 2023, 2026, 65000)
      .reverse()
      .map((c) => ({ ...c, estado: "Pendiente" as const })),
  },
];
