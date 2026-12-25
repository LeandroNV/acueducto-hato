import writeExcelFile, { type Cell, type Row } from "write-excel-file/node";
import type { FiltrosRecaudos, proyectarRecaudos } from "./reporte-recaudos";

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
const fechaLocal = new Intl.DateTimeFormat("es-CO", {
  timeZone: "America/Bogota",
  dateStyle: "short",
  timeStyle: "medium",
});

export function crearExcelRecaudos(
  reporte: ReturnType<typeof proyectarRecaudos>,
  filtros: FiltrosRecaudos,
  entorno: string,
) {
  const { totales: t, movimientos, porMetodo } = reporte;
  const resumen: Row[] = [
    cabecera(["Recaudos y movimientos contables", entorno]),
    [texto("Desde"), texto(filtros.desde)],
    [texto("Hasta"), texto(filtros.hasta)],
    [texto("Método"), texto(filtros.metodo)],
    [texto("Movimiento"), texto(filtros.tipo)],
    [],
    cabecera(["Concepto", "Valor (COP)"]),
    [texto("Recaudado después de vueltas"), pesos(t.recaudado)],
    [texto("Anulaciones contables"), pesos(t.revertido)],
    [texto("Movimiento neto"), pesos(t.neto)],
    [texto("Abonos netos"), pesos(t.aplicado)],
    [texto("Variación del saldo a favor"), pesos(t.credito)],
    [texto("Cobros"), t.cobros],
    [texto("Anulaciones"), t.anulaciones],
    [],
    cabecera(["Medio de pago", "Movimiento neto (COP)"]),
    ...porMetodo.map((m) => [texto(m.metodo), pesos(m.neto)]),
    [],
    [
      texto(
        "Zona horaria: Bogotá. Las anulaciones se contabilizan en su fecha de registro.",
      ),
    ],
    [
      texto(
        "Una anulación contable no acredita por sí sola una devolución de dinero.",
      ),
    ],
    [
      texto(
        "El informe corresponde al libro operativo, desde la puesta en funcionamiento.",
      ),
    ],
  ];
  const detalle: Row[] = [
    cabecera([
      "Fecha y hora (Bogotá)",
      "Recibo",
      "Titular",
      "Movimiento",
      "Método",
      "Recibido (COP)",
      "Vueltas (COP)",
      "Abonado (COP)",
      "Saldo generado (COP)",
      "Saldo usado (COP)",
      "Neto (COP)",
      "Rol",
      "Identificador del operador",
      "Motivo",
    ]),
    ...movimientos.map((m) => [
      texto(fechaLocal.format(new Date(m.fecha))),
      texto(m.numero),
      texto(m.titular),
      texto(m.tipo),
      texto(m.metodo),
      pesos(m.recibido),
      pesos(m.vueltas),
      pesos(m.aplicado),
      pesos(m.credito + m.usado),
      pesos(m.usado),
      pesos(m.neto),
      texto(m.rol),
      texto(m.operador ?? ""),
      texto(m.motivo ?? ""),
    ]),
  ];
  return writeExcelFile([
    {
      sheet: "Resumen",
      data: resumen,
      columns: [{ width: 65 }, { width: 25 }],
      showGridLines: false,
    },
    {
      sheet: "Movimientos",
      data: detalle,
      columns: [24, 20, 36, 16, 17, 20, 18, 20, 24, 22, 20, 16, 38, 55].map(
        (width) => ({ width }),
      ),
      stickyRowsCount: 1,
    },
  ]).toBuffer();
}
