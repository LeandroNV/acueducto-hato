import writeExcelFile, { type Cell, type Row } from "write-excel-file/node";
import type { FiltrosCartera, proyectarCartera } from "./reporte-cartera";

const pesos = (value: number): Cell => ({
  value,
  type: Number,
  format: "#,##0;[Red](#,##0);0",
});
const texto = (value: string): Cell => ({ value, type: String });
const cabecera = (nombres: string[]): Row =>
  nombres.map((value) => ({
    value,
    type: String,
    fontWeight: "bold",
    textColor: "#FFFFFF",
    backgroundColor: "#075654",
  }));

export function crearExcelCartera(
  reporte: ReturnType<typeof proyectarCartera>,
  filtros: FiltrosCartera,
  entorno: string,
) {
  const resumen: Row[] = [
    cabecera(["Cartera y morosidad", entorno]),
    [texto("Fecha de consulta (Bogotá)"), texto(reporte.dia)],
    [texto("Período de obligación"), texto(filtros.anio)],
    [texto("Concepto"), texto(filtros.concepto)],
    [texto("Vencimiento"), texto(filtros.vencimiento)],
    [],
    cabecera(["Concepto", "Valor (COP)"]),
    [texto("Cartera total"), pesos(reporte.saldoGlobal)],
    [texto("Saldo filtrado"), pesos(reporte.total.saldo)],
    [texto("Anualidades vencidas"), pesos(reporte.total.vencido)],
    [texto("Anualidades no vencidas"), pesos(reporte.total.noVencido)],
    [texto("Cargos sin fecha de vencimiento"), pesos(reporte.total.sinFecha)],
    [texto("Titulares con deuda"), reporte.total.titulares],
    [
      texto("Titulares con anualidades vencidas"),
      reporte.total.titularesVencidos,
    ],
    [texto("Obligaciones pendientes"), reporte.total.obligaciones],
    [],
    cabecera(["Año", "Saldo (COP)", "Obligaciones"]),
    ...reporte.porAnio.map((r) => [r.anio, pesos(r.saldo), r.obligaciones]),
    [],
    [
      texto(
        "Saldos actuales, con los abonos descontados. Los años identifican obligaciones, no fechas de cobro.",
      ),
    ],
    [
      texto(
        "Fecha de referencia para el vencimiento anual: 31 de diciembre inclusive. Los cargos adicionales no tienen fecha de vencimiento definida.",
      ),
    ],
  ];
  const titulares: Row[] = [
    cabecera([
      "Titular",
      "Saldo pendiente (COP)",
      "Anualidades vencidas (COP)",
      "Obligaciones",
    ]),
    ...reporte.porTitular.map((t) => [
      texto(t.nombre),
      pesos(t.saldo),
      pesos(t.vencido),
      t.obligaciones.length,
    ]),
  ];
  const obligaciones: Row[] = [
    cabecera([
      "Titular",
      "Punto",
      "Año",
      "Concepto",
      "Vencimiento",
      "Abonado (COP)",
      "Saldo pendiente (COP)",
    ]),
    ...reporte.detalle.map((r) => [
      texto(r.titular),
      r.punto || texto("Titular"),
      r.anio,
      texto(r.concepto),
      texto(r.vencimiento),
      pesos(r.abonado),
      pesos(r.saldo),
    ]),
  ];
  return writeExcelFile([
    {
      sheet: "Resumen",
      data: resumen,
      columns: [{ width: 72 }, { width: 26 }, { width: 18 }],
      showGridLines: false,
    },
    {
      sheet: "Titulares",
      data: titulares,
      columns: [36, 24, 30, 18].map((width) => ({ width })),
      stickyRowsCount: 1,
    },
    {
      sheet: "Obligaciones",
      data: obligaciones,
      columns: [36, 12, 12, 38, 24, 20, 25].map((width) => ({ width })),
      stickyRowsCount: 1,
    },
  ]).toBuffer();
}
