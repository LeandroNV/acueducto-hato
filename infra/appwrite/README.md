# Appwrite de desarrollo

Acueducto Hato Dev está en Nueva York. El ID del proyecto es `6b243d14000182a6e3a0`. Su endpoint regional es `https://nyc.cloud.appwrite.io/v1`. La base se identifica como `acueducto` y el equipo como `personal`.

`padron.json` describe las tres tablas iniciales. `semilla-padron.json` contiene filas ficticias con identificadores estables. Para reproducir la carga, crear primero titulares y puntos, después titularidades. Una fecha vacía deja el período pendiente de verificación. Al repetir la carga, consultar primero por identificador y comparar la estructura y los datos existentes.

Las tablas carecen de permisos directos para clientes. El adaptador de servidor deberá controlar las lecturas y asegurar que no se solapen intervalos de titularidad.

El equipo contiene un usuario ficticio confirmado por cada rol. También existe un usuario ficticio fuera del equipo para probar el acceso denegado. Para probar sesiones, generar credenciales nuevas para estas cuentas y configurar una clave limitada a `sessions.write` siguiendo [la guía de acceso](../../docs/ACCESO.md). En modo demo el padrón es local. En modo Appwrite, el servidor lee el padrón ficticio y las cuotas de Dev después de comprobar el rol. En modo Appwrite, la caja de prueba de Dev guarda cobros y anulaciones en una tabla separada.

## Consulta de cuotas ficticias

Crear la proyección de lectura con `cuotas-prueba.json` y cargar `semilla-cuotas.json` después de los puntos. Sus estados incluyen las marcas históricas «Sin información» y «No aplica». El módulo de lectura valida las filas y usa paginación por cursor. Cuando falta la conexión, la ruta muestra un error de lectura.

Configurar `APPWRITE_DATABASE_ID=acueducto` y una clave de servidor aparte en `APPWRITE_ROWS_READ_KEY` con el permiso exclusivo `rows.read`. El navegador recibe el padrón ficticio para mantener la búsqueda de prueba por nombre o documento. Para activar datos reales, mover esa búsqueda al servidor y limitar la proyección enviada al navegador. La tabla de cuotas de prueba no es un libro contable.

## Libro contable de Dev

El esquema de libro-contable-dev.json añade recibos, aplicaciones por punto y año, anulaciones y movimientos de saldo. Los recibos y sus aplicaciones se conservan al anular. Una anulación deja una fila con el motivo, el operador y la fecha. Si había crédito, añade un movimiento del importe opuesto. El historial de caja conserva el orden, el intento de operación y la evidencia para conciliar los asientos.

El servidor comprueba el rol antes de cada escritura. La transacción guarda juntos todos los asientos y la revisión única. Si dos operadores parten del mismo saldo, solo una revisión se confirma. El reintento con el mismo identificador, operador y datos reconoce el resultado anterior. La aplicación lee los recibos desde el libro y comprueba que sus importes concuerden con el historial. Cada cobro admite hasta 96 líneas para mantenerse dentro de las 100 operaciones transaccionales del plan Free.

### Incorporar el historial anterior

Pausar las escrituras de la caja anterior y crear las cuatro tablas del libro. Con las claves de servidor de Dev y la configuración regional indicada arriba, ejecutar npx tsx scripts/migrar-libro-dev.ts. El migrador está limitado al proyecto de pruebas. Conserva el historial anterior y reconstruye los asientos utilizando los puntos de los datos ficticios. Valida todas las filas antes de dar por terminada cada ejecución. Si detecta una operación parcialmente migrada o importes distintos, se detiene sin sobrescribirlos.

Cada grupo de asientos se escribe en una transacción. Ejecutar nuevamente la migración debe registrar cero eventos nuevos. Antes de un eventual uso con datos reales, falta conciliar las titularidades históricas del padrón y sustituir la lectura global del libro por consultas por titular y período.

## Tarifas y proyección anual

Aplicar tarifas-dev.json y cargar semilla-tarifas-dev.json en Dev. Cada vigencia tiene una fecha civil única y un importe entero en COP. La caja cotiza con la tarifa correspondiente al día local de Bogotá y revalida el importe al confirmar. No se retroeditan los recibos existentes.

Cada punto ficticio tiene un primer año exigible declarado explícitamente. La proyección completa los años exigibles hasta el año local actual sin escribir cuotas duplicadas. Las marcas «Sin información» y «No aplica» del padrón prevalecen sobre la proyección. Los años futuros quedan excluidos. Un punto sin primer año confirmado conserva solo sus registros conocidos. Antes de usar el padrón real se deben conciliar las fechas y los períodos históricos.

Los abonos activos se descuentan de la tarifa vigente mientras la cuota siga abierta. El cierre conserva el importe al que se completó el abono. Si se anula un pago que sustentaba ese cierre, se vuelve a calcular el pendiente con los abonos que permanezcan activos. El administrador puede registrar aumentos en Dev y en producción operativa. En producción, las filas nuevas de `tarifas` se registran atómicamente con `operaciones` y se verifican contra la huella del intento; las dos tarifas importadas de apertura son inmutables. No se requiere ampliar el esquema existente.

## Matrícula y otros cargos

Aplicar cargos-dev.json en Dev. La tabla de cargos guarda obligaciones creadas explícitamente y la de anulaciones conserva el motivo y operador. La matrícula tiene importe fijo de un millón de pesos y un punto obligatorio. Se impide otra matrícula vigente para ese punto. Los otros cargos quedan asociados al titular o a uno de sus puntos, con concepto e importe fijo. Los cargos no se generan retroactivamente a partir de las fechas del Excel.

Administrador y tesorero crean cargos. Administrador y contador pueden anular un cargo sin abonos activos. Las aplicaciones de otros cargos se escriben en una tabla separada, dentro de la misma transacción del recibo. La cartera distingue cada cargo por su identificador, incluso cuando dos cargos comparten punto y año.

La tabla operaciones_dev agrega una revisión transaccional compartida por creación y anulación de cargos, cobros y reversos. La secuencia histórica de recibos sigue intacta. Detener cualquier versión anterior de la caja antes de habilitar esta versión. No se autoriza introducir datos reales hasta completar la conciliación.

## Preparación del padrón real (solo local)

El importador `scripts/conciliar_padron.py` requiere Python 3.10+ y `openpyxl`. El archivo de reglas privado declara la hoja, los años de origen, corte, tarifa vigente, períodos exigibles por punto, cierres confirmados, abonos parciales, correcciones de nombres y controles agregados. Mantener ese archivo y el paquete conciliado fuera del repositorio. El Excel fuente se abre en modo lectura y sus huellas se conservan en el paquete.

```powershell
python scripts/conciliar_padron.py --archivo <excel> --reglas <reglas-privadas.json>
python scripts/conciliar_padron.py --archivo <excel> --reglas <reglas-privadas.json> --salida <paquete-privado.json>
npx tsx scripts/verificar-conciliacion.ts <paquete-privado.json>
```

Sin `--salida`, el importador solo devuelve totales. Con salida, rechaza rutas dentro del repositorio y no reemplaza un paquete diferente. Los identificadores de titular, punto y cuota son deterministas. Cada cuota histórica conserva su estado y el importe efectivamente liquidado o abonado. Los pagos históricos por titular y período concilian con sus aplicaciones, sin número de recibo ni fecha de cobro fabricados. Cada punto conserva su primer y, cuando corresponda, último año exigible; ambos son años de obligación, no fechas inventadas de incorporación o retiro. Un punto vigente cuyo primer año es futuro aún no genera deuda.

La proyección del dominio descuenta los abonos históricos de apertura al recalcular las cuotas, los conserva si se anula un recibo posterior y mantiene el importe de las obligaciones cerradas. El verificador TypeScript compara los totales del paquete con la proyección de la app y comprueba sus referencias y aplicaciones históricas.

Antes de cargar el paquete, identificar y preparar el entorno real con tablas privadas, período exigible por punto (incluidos retirados), cuotas históricas y aplicaciones del pago de apertura. Adaptar las lecturas para los puntos retirados y consultas por titular desde servidor. Verificar primero el esquema y la carga con datos ficticios en un entorno aislado y conciliar de nuevo en destino antes de habilitar cobros. La conciliación local no crea recibos ni escribe en Appwrite.

## Preparación de producción

El proyecto principal **Acueducto Hato** (ID `6b22e61c00061def4a46`, región NYC) tiene un esquema separado en `produccion.json`. La base `acueducto` debe permanecer deshabilitada durante la apertura y las tablas no conceden permisos directos. `periodos_punto` conserva los años exigibles por titular, incluidos puntos retirados. `cuotas_historicas`, `pagos_historicos` y `aplicaciones_historicas` representan los saldos y pagos de apertura sin generar recibos ficticios. Las tablas del libro operativo y de cargos empiezan vacías.

Para una prueba local del plan de carga, ejecutar `npx tsx scripts/importar-produccion.ts <paquete-privado.json>`. El plan muestra solamente los conteos y totales agregados. Para la importación se utiliza `node scripts/conectar-importacion.mjs <paquete-privado.json>`, que abre un formulario temporal limitado al loopback. Usar una clave temporal **del proyecto principal** con scopes `databases.read`, `tables.read`, `rows.read`, `rows.write`. La clave vive en memoria y no se guarda en disco. Revocarla después de comprobar el resultado.

El importador exige el ID de producción y una base deshabilitada. Compara todas las filas existentes con el paquete, rechaza discrepancias y permisos inesperados, escribe en transacciones acotadas y vuelve a comparar el resultado completo. Registra `apertura/inicial` únicamente después de terminar la conciliación de destino. Repetir el mismo paquete reconoce la apertura existente; un paquete diferente se rechaza. No activa la base ni crea usuarios.

El modo de consulta de producción emplea el directorio paginado y las fichas privadas de la apertura. Aún deben configurarse las cuentas del personal, conectar sus claves de sesión y lectura, comprobar las consultas con sesiones reales y asociar las tablas operativas de producción antes de habilitar los cobros. No habilitar la operación real por el solo hecho de importar el paquete.

## Egresos

Crear `eventos_egresos_dev` según `egresos-dev.json` exclusivamente en el proyecto Dev identificado. Producción usa `eventos_egresos` en `produccion.json`. Ambas tablas son privadas, sin seguridad por fila, con revisión única y evento inmutable. Verificar columnas e índice disponibles antes de habilitar escrituras. El libro opera con las mismas claves de filas existentes y no requiere otorgar acceso directo a clientes. No se necesitan datos de apertura ficticios en producción.

## Apertura financiera

Crear `apertura_caja_dev` conforme a `apertura-caja-dev.json` en Dev y `apertura_caja` conforme a `produccion.json` en el proyecto principal. Las tablas son privadas y la revisión es única. La apertura se registra exclusivamente desde el asistente autenticado de administrador mediante la operación transaccional del libro. No se importa ni se inventa un saldo inicial.

## Cierres anuales

Crear `cierres_contables_dev` conforme a `cierres-dev.json` en Dev y `cierres_contables` conforme a `produccion.json` en el proyecto principal. Verificar que la tabla sea privada, sus columnas estén disponibles y el índice de revisión sea único. Los cierres/reaperturas se registran exclusivamente en el flujo autenticado del libro operativo. No se realizan cierres de prueba en producción.
