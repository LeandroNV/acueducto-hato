import writeExcelFile, { type Row, type Cell } from "write-excel-file/node";
import type { FiltrosBalance, proyectarBalance } from "./balance-financiero";
import type { Cierre } from "./cierres";

const texto = (value: string): Cell => ({ value, type: String });
const pesos = (value: number): Cell => ({
  value,
  type: Number,
  format: "#,##0;[Red](#,##0);0",
});
const titulo = (nombres: string[]): Row =>
  nombres.map((value) => ({
    value,
    type: String,
    fontWeight: "bold",
    textColor: "#FFFFFF",
    backgroundColor: "#075654",
  }));
export function crearExcelBalance(
  informe: ReturnType<typeof proyectarBalance>,
  filtros: FiltrosBalance,
  entorno: string,
  cierre?: Cierre,
) {
  const t = informe.totales;
  const resumen: Row[] = [
    titulo(["Balance financiero", entorno]),
    [texto("Desde"), texto(filtros.desde)],
    [texto("Hasta"), texto(filtros.hasta)],
    [],
    titulo(["Concepto", "Valor (COP)"]),
    [texto("Recaudos después de vueltas"), pesos(t.recaudos)],
    [texto("Anulaciones de recaudos"), pesos(-t.anulacionesRecaudo)],
    [texto("Egresos pagados"), pesos(-t.egresos)],
    [texto("Anulaciones de egresos"), pesos(t.anulacionesEgreso)],
    [texto("Resultado del período"), pesos(t.neto)],
    [texto("Movimiento neto acumulado de la app"), pesos(informe.acumulado)],
    [],
    [
      texto(
        "Las anulaciones se contabilizan como devoluciones en su fecha de registro.",
      ),
    ],
    [
      texto(
        "El resumen del período incluye los movimientos de la app; el saldo posterior al corte se calcula desde la apertura registrada.",
      ),
    ],
  ];
  resumen.push(
    [],
    titulo(["Apertura de caja", "Valor"]),
    [texto("Fecha de corte"), texto(informe.apertura?.corte ?? "Pendiente")],
    [
      texto("Saldo certificado"),
      informe.apertura ? pesos(informe.apertura.saldo) : texto("Pendiente"),
    ],
    [texto("Referencia"), texto(informe.apertura?.referencia ?? "")],
    [
      texto("Saldo al inicio del período"),
      informe.saldoInicialPeriodo === null
        ? texto("No determinado")
        : pesos(informe.saldoInicialPeriodo),
    ],
    [
      texto("Saldo estimado al cierre"),
      informe.saldoFinal === null
        ? texto("No determinado")
        : pesos(informe.saldoFinal),
    ],
    [
      texto(
        "Las anulaciones se consideran devoluciones. El saldo es una proyección del libro.",
      ),
    ],
  );
  if (cierre)
    resumen.push(
      [],
      titulo(["Cierre anual confirmado", cierre.solicitud.periodo.periodo]),
      [texto("Fecha de confirmación"), texto(cierre.fecha)],
      [texto("Operador"), texto(cierre.actor)],
      [texto("Rol"), texto(cierre.rol)],
      [texto("Referencia de conciliación"), texto(cierre.solicitud.referencia)],
      [texto("Identificador del cierre"), texto(cierre.solicitud.intento)],
      [texto("Revisión del libro"), cierre.revision],
    );
  const porMetodo: Row[] = [
    titulo([
      "Medio",
      "Recaudos",
      "Anulaciones de recaudos",
      "Egresos",
      "Anulaciones de egresos",
      "Neto",
    ]),
    ...informe.porMetodo.map((m) => [
      texto(m.metodo),
      pesos(m.recaudos),
      pesos(-m.anulacionesRecaudo),
      pesos(-m.egresos),
      pesos(m.anulacionesEgreso),
      pesos(m.neto),
    ]),
  ];
  const porCategoria: Row[] = [
    titulo(["Categoría", "Egresos", "Anulaciones", "Neto de gastos"]),
    ...informe.porCategoria.map((c) => [
      texto(c.categoria),
      pesos(c.egresos),
      pesos(-c.anulacionesEgreso),
      pesos(-c.neto),
    ]),
  ];
  const movimientos: Row[] = [
    titulo([
      "Fecha contable",
      "Fecha de registro",
      "Referencia",
      "Movimiento",
      "Concepto",
      "Medio",
      "Categoría",
      "Valor firmado (COP)",
      "Operador",
      "Motivo",
    ]),
    ...informe.movimientos.map((m) => [
      texto(m.dia),
      texto(m.registrado),
      texto(m.id),
      texto(m.tipo),
      texto(m.concepto),
      texto(m.metodo),
      texto(m.categoria ?? ""),
      pesos(m.valor),
      texto(m.actor ?? ""),
      texto(m.motivo ?? ""),
    ]),
  ];
  return writeExcelFile([
    {
      sheet: "Resumen",
      data: resumen,
      columns: [{ width: 72 }, { width: 26 }],
      showGridLines: false,
    },
    {
      sheet: "Medios",
      data: porMetodo,
      columns: [22, 22, 27, 22, 27, 22].map((width) => ({ width })),
      stickyRowsCount: 1,
    },
    {
      sheet: "Categorías",
      data: porCategoria,
      columns: [28, 22, 22, 22].map((width) => ({ width })),
      stickyRowsCount: 1,
    },
    {
      sheet: "Movimientos",
      data: movimientos,
      columns: [20, 29, 40, 24, 42, 18, 25, 25, 38, 55].map((width) => ({
        width,
      })),
      stickyRowsCount: 1,
    },
  ]).toBuffer();
}
