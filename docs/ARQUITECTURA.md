# Arquitectura y ruta de entrega

## Base local

Next.js 16.5.2 App Router y TypeScript estricto. Tailwind 4, fuente local y botón editable con convenciones de shadcn/ui. src/app/page.tsx entrega ejemplos estáticos a panel.tsx. Solo para la demo se envía todo el padrón ficticio. El dominio de titulares contiene búsqueda, suma de importes ya determinados y formato. La caja simula abonos y anulaciones en memoria. Los roles se eligen manualmente solo en la demo. No reutilizar ese selector para autorización real.

## Incrementos siguientes

1. Versionar esquema y semilla ficticia en infra/appwrite y probar creación repetida en desarrollo aislado. No modificar el proyecto principal hasta confirmar destino. El adaptador de src/infraestructura/appwrite será exclusivo del servidor. Mantener la demo separada de rutas reales.
2. Incorporar acceso en src/app/(privado) y verificación central en src/features/acceso. Para el primer administrador, el responsable crea la cuenta desde la consola, crea el equipo personal, añade la cuenta con rol admin y comprueba la pertenencia aceptada. Probar con otra cuenta de consulta. Separar administración de consola y roles internos.
3. Construir servicios de búsqueda y cartera con cursor estable. Devolver solo la proyección necesaria para el catálogo autenticado y conservar el detalle de las obligaciones en el servidor. Generación de cuotas con prueba de ejecución repetida. Conciliar antes de activar el padrón.
4. Implementar cotización, confirmación, recibo y anulación en conjunto antes de habilitar dinero real. Agregar otros cargos y su reversión por la misma vía. Dejar PDF, WhatsApp y uso de saldos para fases posteriores.

## Instalación y conectividad rural

Publicar en HTTPS y abrir con conexión por primera vez. La ayuda está en Más → Cuenta. El manifiesto usa el origen actual y abre la raíz sin filtros. Instalar desde el dominio definitivo de producción, sin mezclar orígenes con Dev o la demo.

El service worker se registra en compilaciones de producción y solo precarga tres iconos, el HTML de reconexión y su JavaScript. Al cambiar esos archivos, incrementar la versión de la caché en public/sw.js. El navegador espera a que se cierren las ventanas anteriores para activar la actualización. No guardar respuestas de navegación, sesiones, consultas, reportes ni operaciones en la caché. La comprobación /red indica disponibilidad del servidor web, no confirma pagos ni la disponibilidad de Appwrite.

Cuando falta señal, el aviso modal bloquea la interacción. La reconexión verifica la sesión local antes de volver al asistente. El importe solo se conserva en memoria si la pestaña sigue abierta y la sesión continúa vigente. Ante una confirmación dudosa, revisar el historial de recibos. No hay reenvíos automáticos.

Para una futura caja sin conexión, definir primero protección de datos en teléfonos compartidos, permisos al sincronizar, conciliación de saldos y cierres concurrentes, identificación persistente de cada intento y comprobantes provisionales separados de la numeración definitiva del servidor. Mantener las operaciones pendientes fuera de la caché pública.

## Modelo propuesto de TablesDB

| Tabla | Campos principales y restricciones |
|---|---|
| titulares | id estable, nombre original y normalizado, documento opcional como texto, estado, destino de fusión. Índices de búsqueda y estado |
| puntos, titularidades | código único, alta y baja verificadas, intervalos de titular por punto sin solapes. Actualizar el punto en cada traslado para detectar carreras |
| tarifas, conceptos | año, versión, valor entero, vigencia y límite local. Código de concepto único |
| cargos | titular responsable, punto opcional, concepto, año, clave de obligación única, estado, total abonado y versión. Índices por titular y estado. Otros cargos llevan identificador individual |
| recibos, pagos_cargos | serie y número únicos, fecha de recaudo, operador, método, recibido, crédito, estado. Detalle inmutable por recibo y cargo con tarifa aplicada. Único por pareja |
| operaciones, consecutivos | clave única del intento, actor, hash de solicitud y resultado. Una fila de secuencia por serie |
| movimientos_saldo, auditoria | eventos anexados por titular, recibo y operación, importe firmado, motivo, actor y fecha. Referencia al movimiento revertido |

## Autorización y consistencia

Iniciar sesión con cliente de privilegio mínimo limitado a sesiones. Cookie HttpOnly, Secure en HTTPS, SameSite, caducidad vinculada a sesión y revocación al salir. Un cliente por petición. Validar sesión y membresía aceptada en servidor y en cada función usando identidad verificable de Appwrite. Sin confiar en campos del navegador. No conceder acceso directo a tablas financieras. Restringir ejecución al equipo, comprobar roles nuevamente y denegar por defecto. Las lecturas privilegiadas comprueban el rol y filtran campos.

Server Actions validan con Zod y pasan al caso de uso. La función vuelve a cotizar y exige reconfirmación ante cambios. En una transacción escribir operación, secuencia, recibo, aplicaciones, actualización de cada cargo, crédito y auditoría. Ante conflicto releer. La misma clave y solicitud devuelve el resultado previo al mismo actor. Rechazar clave repetida con otra solicitud. Dos operadores deben competir sobre la misma fila de cargo. Si se pierde la respuesta, consultar la operación antes de reintentar con la misma clave. No emitir éxito sin confirmación.

Anular con motivo en otra transacción, conservar aplicaciones históricas, recalcular los cargos desde todas las aplicaciones vigentes, compensar saldo y auditar. Probar anulación repetida, crédito consumido, carrera entre operadores y nuevo pago tras anular.

## Referencias

[Next.js](https://nextjs.org/docs/app/getting-started/installation) · [Sesiones SSR](https://appwrite.io/docs/products/auth/server-side-rendering) · [Transacciones](https://appwrite.io/docs/products/databases/transactions) · [Permisos](https://appwrite.io/docs/products/databases/permissions)

## Directorio de producción

La entrada principal diferencia los proyectos de Dev y producción. El directorio real se proyecta en el servidor desde la apertura conciliada, períodos y cuotas históricas, con controles de conteo, pagos y cartera al corte. La sesión autenticada recibe un catálogo de resúmenes con identificador, nombre, número de puntos, saldo y documento normalizado opcional para buscar. El catálogo solo se mantiene en la memoria de la sesión de la página, sin almacenarlo en almacenamiento local. La búsqueda, los filtros y la paginación de 20 resultados se ejecutan en el navegador, conservando los totales globales. Cada ficha y operación financiera consulta el servidor con sus comprobaciones de permisos y frescura.

### Libro operativo de producción

Las acciones de cobro y anulación utilizan el proyecto y las tablas correspondientes al entorno autenticado. Producción utiliza `operaciones`, `movimientos_caja` y las tablas normalizadas del libro, y requiere habilitación de caja en el servidor y clave de escritura. Cada lectura compara la revisión de operaciones antes y después de reconstruir el libro; si hay una escritura concurrente se vuelve a leer. La proyección coteja cada asiento con su auditoría, incluida la ausencia de filas adicionales, y valida los importes del recibo. El directorio y las fichas agregan los recibos activos a la apertura previamente conciliada; el navegador recibe el resumen y solicita las fichas por separado. Los aumentos de tarifa se registran en la misma secuencia de operaciones que los cobros y cambios de padrón.

### Confirmación de operaciones concurrentes

Cada intento conserva su identificador, actor, tipo y huella. El índice único de revisión decide qué operación se confirma primero. Ante un conflicto 409 se reconstruye el libro y se repiten las validaciones del movimiento, con hasta cuatro escrituras. Si se agotan los intentos o se pierde la respuesta, una lectura conciliada comprueba si la misma operación ya quedó registrada. Si no se puede confirmar, conservar el intento y revisar el historial antes de iniciar otra operación. Dos identificadores distintos no demuestran que se trate del mismo dinero.

La conciliación verifica el consecutivo anual según la fecha en Bogotá, incluidos los recibos anulados. Comprueba los roles del cobro y su reverso y exige motivo y fecha de anulación igual o posterior al cobro. Ante inconsistencias, se interrumpe la lectura sin corregir ni borrar asientos automáticamente.

### Gestión del padrón

Las altas y correcciones de identidad se registran como eventos inmutables en `eventos_padron` y en `operaciones` dentro de la misma transacción. Se reconstruye el directorio desde la apertura y los eventos ordenados por revisión. Cada operación conserva actor, fecha e intento idempotente. La tabla es privada y la escritura requiere administrador autenticado en producción con la caja operativa habilitada. La modificación del nombre conserva la identidad estable y el nombre original de cada recibo. Las comprobaciones de la apertura se realizan sobre sus filas originales.

La gestión de puntos mantiene identificadores permanentes y un número de punto estable por titular. Los eventos de incorporación, retiro y traspaso se proyectan sobre los períodos de apertura. La incorporación registra la matrícula en la misma transacción que el evento y la operación auditada; la lectura valida su correspondencia. El historial original de titularidad permanece en los eventos. Los recibos se verifican contra los asientos originales y, para calcular la cartera actual, sus aplicaciones se relacionan con el punto o cargo permanente y se asignan al titular vigente. El recibo original y sus anulaciones permanecen inmutables.

### Rendimiento y frescura

Next.js 16.5.2 usa Cache Components y renderizado parcial. Los permisos se verifican fuera de la caché y las sesiones siempre se comprueban por petición. La apertura inmutable se concilia y reutiliza en memoria por proyecto, con revisión periódica y tag `apertura:<proyecto>`. El padrón se consulta por cursor con páginas de hasta 1000 filas de apertura; las páginas visibles siguen siendo de 20.

La lectura del libro consulta primero la última revisión de `operaciones` sin caché. El resultado conciliado se reutiliza solo por proyecto, revisión e identificador de operación, durante un máximo de 60 segundos. Una nueva revisión deja de utilizar inmediatamente la anterior, incluso entre procesos. El historial de tarifas de producción se concilia dentro de esa revisión y la vigencia se calcula con el día local actual de Bogotá en cada consulta. Una mutación lee el libro y las tarifas de forma directa, sin usar el snapshot contable de consulta. Los cambios futuros de datos de apertura deberán invalidar su tag en la acción que los modifique.

Las acciones de producción actualizan el catálogo tras cambios del padrón, al volver de caja o de Más y al recuperar el foco después de 30 segundos. La interfaz conserva los resultados durante la actualización y no realiza consultas por pulsación, filtro o página. Los parámetros `q` y `estado` se sincronizan con `replaceState`. Las operaciones financieras mantienen el estado de confirmación hasta que Appwrite confirma la transacción.

Para un catálogo que crezca a miles de registros, evaluar la carga por mediciones de red y memoria antes de sustituir la búsqueda local. En un entorno PostgreSQL con acceso de administración SQL y búsquedas `ILIKE`, un índice GIN con `pg_trgm` y `gin_trgm_ops` puede acelerar patrones que contienen trigramas, según la [documentación de PostgreSQL](https://www.postgresql.org/docs/current/pgtrgm.html). Deben comprobarse el motor real, el acceso disponible y el plan de ejecución antes de aplicar índices. La estrategia actual usa TablesDB con cursor y límite explícito; no requiere cambios en la base de datos.

### Reportes del libro operativo

El reporte de recaudos deriva movimientos fechados del libro conciliado, incluidos los reversos, y conserva el identificador auditado del operador. El servidor aplica los filtros y calcula los totales sobre todos los movimientos coincidentes; solo devuelve una página de 20 para la interfaz. La descarga XLSX vuelve a autorizar el rol y genera en memoria las hojas de resumen y movimientos completos del período solicitado. La respuesta es privada y no almacenable. La librería de escritura XLSX se importa exclusivamente desde el servidor. No se modifica el esquema de Appwrite ni se escriben filas para generar reportes.

El reporte de cartera comparte la proyección de obligaciones que alimenta el directorio de producción y calcula el vencimiento a la fecha de Bogotá. El servidor filtra por titular, anualidad, tipo de obligación y vencimiento, agrega el saldo por titular y año, y pagina los titulares con todos sus cargos coincidentes. La descarga XLSX incluye resumen, titulares y obligaciones. Los filtros de identificación se transmiten en el cuerpo de la solicitud de descarga, sin incorporarlos a la URL.

### Gestión de egresos

Los eventos de registro y anulación se guardan en la tabla privada `eventos_egresos` (producción) o `eventos_egresos_dev` (Dev), con la revisión común, actor y huella de la solicitud. El evento y `operaciones` se escriben atómicamente con el mismo intento idempotente. El libro verifica la correspondencia de todas las filas de egresos con sus operaciones y proyecta las anulaciones sin modificar el original. La ausencia de la tabla solo se admite si todavía no hay operaciones de egreso; en ese caso la función aparece sin posibilidad de escribir. La consulta financiera está protegida por rol y pagina 20 registros, con totales calculados en servidor para el filtro. Los egresos de demostración duran hasta recargar y no se envían al servidor.

### Balance financiero

La proyección reutiliza los recaudos del libro conciliado y genera los asientos de egresos y sus reversos de acuerdo con las fechas de pago y anulación. El saldo de apertura es una operación única, independiente de la apertura del padrón: `apertura_caja` en producción y `apertura_caja_dev` en Dev. Se escribe atómicamente con `operaciones` y se concilia por revisión, actor, identificador y huella. El saldo al cierre utiliza únicamente los movimientos posteriores al corte. El servidor autoriza el rol, calcula totales sobre el conjunto de movimientos, pagina las filas y exporta un XLSX privado con resumen, medios, categorías y movimientos. El saldo de demostración permanece en memoria y no se escribe en Appwrite.

### Cierres contables anuales

La tabla privada `cierres_contables` (producción) o `cierres_contables_dev` (Dev) conserva eventos inmutables de cierre y reapertura, incluidos su solicitud, resumen confirmado, actor, revisión y huella. Cada evento se guarda en la transacción común con `operaciones`; la revisión revisada por el operador debe coincidir con la vigente al confirmar. El lector reconstruye los cierres, valida sus permisos y motivos, y coteja los cierres vigentes con la proyección financiera. Los cierres reabiertos conservan el resumen original auditado. La autorización y verificación de año cerrado sucede dentro de la revisión transaccional de egresos y demás movimientos de caja para evitar carreras concurrentes. El XLSX de cierre vigente reutiliza las hojas de balance, incorpora los datos de confirmación y exige sesión financiera autorizada. La demo mantiene su historial en memoria.
