# Reglas del acueducto

## Obligaciones

Por punto nuevo, la anualidad empieza el año siguiente a su incorporación. La matrícula es independiente. Según el borrador, es de $1.000.000 para altas desde 2021. Respetar el primer año exigible documentado en históricos sin inventar una fecha de alta. Mantener nombres conjuntos intactos y no repartir automáticamente pagos agregados. Un vacío aislado no acredita mora.

Cuotas iniciales de $60.000 en 2021 y 2022 y $65.000 desde 2023. Vencimiento provisional el 31 de diciembre inclusive en Bogotá. Sin recargos. Cada cuota abierta se cotiza con la tarifa vigente menos los abonos activos en pesos. Un abono de $40.000 ante una tarifa nueva de $70.000 deja $30.000. Las obligaciones liquidadas no se reabren por un alza.

## Caja

Proponer primero las cuotas seleccionadas más antiguas y desempatar por punto. El operador puede ajustar antes de confirmar. Cada aplicación será positiva y no superará el saldo. Omitir las líneas en cero. Dinero recibido + saldo usado = abono aplicado + vueltas + saldo generado. La simulación permite dar vueltas incluso al hacer un abono parcial y ofrece crédito al superar el total seleccionado. El operador puede usar parte o todo el saldo del titular. Se aplica por orden de recibo, conservando cada origen. El crédito no se traspasa con los puntos. Si se usa crédito, el excedente en efectivo se devuelve como vueltas. No se genera y consume saldo en un mismo cobro. Un pago cubierto solo con saldo genera recibo sin entrada de dinero.

Numerar por año de recaudo en Bogotá, comenzando con 000001. Nunca reutilizar un consecutivo anulado. Conservar el original, fecha, importe, método, aplicaciones y movimiento de crédito. Exigir confirmación y motivo, registrar quién anula y cuándo, compensar el crédito y recalcular los cargos conservando otros pagos. En producción, identificar a cada operador por su cuenta verificada además de su rol. Para anular un recibo que generó saldo utilizado, primero se deben anular los pagos que lo consumieron. Anular un pago restituye el crédito a sus recibos de origen y solo revierte el dinero neto recibido.

| Rol | Consultar | Cobrar | Anular |
|---|---|---|---|
| Administrador | Sí | Sí | Sí |
| Tesorero | Sí | Sí | No |
| Contador | Sí | No | Sí |
| Consulta | Vistas habilitadas | No | No |

La demostración solo registra el rol ficticio y la hora local del dispositivo. La numeración y el registro duran hasta recargar. Para operar se requieren autenticación, escritura atómica en servidor, idempotencia, auditoría persistente y pruebas de concurrencia. Pendientes también las pruebas de teclado, zoom al 200 %, lector móvil y validación con usuarios.

## Administración de tarifas

Solo el administrador autenticado puede registrar un aumento de anualidad. Cada vigencia es única, comienza en una fecha local de Bogotá igual o posterior a hoy y debe ser posterior a la última vigencia registrada (incluidas las programadas). El nuevo importe debe superar la última tarifa. La tarifa y la operación con identificación del operador se agregan juntas al libro del entorno en una transacción; los cobros concurrentes compiten por la misma revisión. Producción requiere la escritura operativa habilitada. Se conserva el historial y la apertura conciliada se comprueba con las tarifas originales. Las disminuciones, correcciones retroactivas y cambios de una vigencia ya programada requieren reglas adicionales.

## Gestión de titulares

Solo el administrador autenticado puede dar de alta titulares y corregir su identificación. El documento es opcional; si se registra, no debe pertenecer a otro titular. La corrección del nombre conserva el identificador y las obligaciones y recibos previos. Se mantienen los nombres compuestos existentes. Cada cambio se registra con la fecha y el operador.

## Gestión de puntos

Solo el administrador autenticado puede incorporar, retirar o traspasar puntos. La incorporación genera automáticamente una matrícula de $1.000.000 y la primera anualidad el año calendario siguiente. El retiro exige motivo y conserva todas las obligaciones hasta el año del retiro inclusive, incluida la matrícula. El traspaso exige motivo y un titular de destino; se permite con deuda. El nuevo titular asume las obligaciones y abonos del punto, mientras que los recibos conservan su titular original. El saldo a favor personal se conserva con el titular que lo generó. No se cobra una nueva matrícula por un traspaso.

## Reporte de recaudos y movimientos

Administrador, contador y tesorero pueden consultar y exportar el reporte del libro operativo. El rol consulta no tiene acceso a este reporte financiero. Se filtra por intervalo inclusivo de fechas locales de Bogotá, método de pago y tipo de movimiento. Un cobro registra como recaudo el dinero recibido menos las vueltas, equivalente a los abonos más el crédito generado. La anulación se refleja como reverso contable en su propia fecha, incluso si el cobro pertenece a otro período. El reverso no prueba por sí solo una devolución de dinero. El neto del período es la suma de cobros y reversos. Los pagos históricos de apertura no generan movimientos de caja con fechas inventadas y quedan fuera de este informe operativo.

## Reporte de cartera y morosidad

Administrador, contador y tesorero pueden consultar y exportar los saldos actuales por titular, punto, año y concepto. El reporte incluye únicamente obligaciones pendientes, con los abonos descontados según la tarifa vigente y los recibos activos. Una anualidad se clasifica como vencida después del 31 de diciembre de su año local (fecha provisional); los cargos adicionales, incluida la matrícula, se presentan como pendientes sin fecha de vencimiento definida. El año filtra la obligación, no la fecha de recaudo. Los saldos a favor personales no se descuentan automáticamente. Los totales por filtro deben conciliar con las obligaciones mostradas y el saldo global del padrón se conserva como referencia.

## Gestión de egresos

Administrador y tesorero registran gastos efectivamente pagados indicando fecha civil de Bogotá (igual o anterior al día actual), categoría, concepto, beneficiario, importe positivo en pesos enteros, método y referencia opcional del soporte. Administrador, contador y tesorero consultan el historial por período, categoría y estado. Administrador y contador pueden anular un egreso con motivo obligatorio. La anulación es un evento compensatorio de registro y conserva el original, el actor verificado, la fecha y el motivo. No se editan ni borran egresos confirmados. La consulta del período presenta el importe de los egresos vigentes por su fecha de pago, excluyendo los anulados; el futuro balance contable utilizará también las fechas de registro y reversión. No se bloquean pagos por saldo disponible hasta conciliar la apertura de caja.

## Balance financiero y apertura de caja

El administrador puede registrar una única apertura financiera, con saldo total no negativo en pesos, fecha de corte correspondiente a un día finalizado en Bogotá y referencia de conciliación obligatoria. El importe representa el dinero existente al cierre de la fecha indicada, incluyendo toda operación hasta ese día. Se registra de forma permanente con actor, fecha y revisión del libro. Cualquier corrección posterior requiere una operación de ajuste auditada por definir. El saldo al cierre de un período es el importe de apertura más los recaudos netos de vueltas y devoluciones de egresos, menos los egresos y devoluciones de recaudos, únicamente por fechas posteriores al corte y hasta la fecha final. Antes de la fecha de corte, o mientras no haya apertura, el saldo disponible no está determinado. Los movimientos anteriores al corte se incluyen en el resultado de su período pero no se suman otra vez a la apertura.

El resultado de cada período usa la fecha de recaudo o pago efectivo y la fecha de cada anulación, ambas en Bogotá. Por decisión del acueducto, se considera el importe de una anulación como una devolución en el balance. El desglose por método muestra movimiento neto del período; la apertura es un único saldo total. Los pagos históricos conciliados de cartera no se suman como efectivo de apertura. Los movimientos con fecha anterior al registro pueden modificar el resultado de un período histórico hasta que se implemente el cierre contable. El administrador, contador y tesorero consultan y exportan el balance; el rol consulta no tiene acceso.

## Cierre contable anual

El acueducto realiza cierres por ejercicio anual, hasta el 31 de diciembre inclusive en Bogotá. El administrador y contador pueden confirmar el cierre después de terminado el año, con referencia obligatoria de conciliación y previa apertura financiera. Se cierran los ejercicios cronológicamente desde la apertura de caja. Si el corte inicial cae dentro del año, el primer cierre comprende únicamente desde el día siguiente al corte hasta el 31 de diciembre. El saldo de inicio más el resultado del ejercicio debe igualar el saldo de cierre. Los totales, cantidad de movimientos, actor, referencia y revisión confirmada quedan registrados de forma permanente. Los informes de recaudos y balance continúan permitiendo consultar intervalos libres durante el año.

Los ejercicios cerrados impiden crear un egreso con fecha contable de ese año. Las anulaciones de cobros y egresos se contabilizan en la fecha real de anulación según las reglas del balance. Solo el administrador puede reabrir el último ejercicio cerrado, con motivo obligatorio y auditoría; para reabrir ejercicios anteriores se debe reabrir primero el posterior, cuyo saldo inicial depende del anterior. Cada nuevo cierre conserva los cierres y reaperturas previos. No se borran ni se modifican los datos del cierre original. Administrador, tesorero y contador pueden consultar y exportar el cierre vigente. El rol consulta no tiene acceso financiero.
