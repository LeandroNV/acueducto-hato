# Appwrite de desarrollo

Acueducto Hato Dev está en Nueva York. El ID del proyecto es `6b243d14000182a6e3a0`. Su endpoint regional es `https://nyc.cloud.appwrite.io/v1`. La base se identifica como `acueducto` y el equipo como `personal`.

`padron.json` describe las tres tablas iniciales. `semilla-padron.json` contiene filas ficticias con identificadores estables. Para reproducir la carga, crear primero titulares y puntos, después titularidades. Una fecha vacía deja el período pendiente de verificación. Al repetir la carga, consultar primero por identificador y comparar la estructura y los datos existentes.

Las tablas carecen de permisos directos para clientes. El adaptador de servidor deberá controlar las lecturas y asegurar que no se solapen intervalos de titularidad.

El equipo contiene un usuario ficticio confirmado por cada rol. También existe un usuario ficticio fuera del equipo para probar el acceso denegado. Para probar sesiones, generar credenciales nuevas para estas cuentas y configurar una clave limitada a `sessions.write` siguiendo [la guía de acceso](../../docs/ACCESO.md). En modo demo el padrón es local. En modo Appwrite, el servidor lee el padrón ficticio y las cuotas de Dev después de comprobar el rol. En modo Appwrite, la caja de prueba de Dev guarda cobros y anulaciones en una tabla separada.

## Consulta de cuotas ficticias

Crear la proyección de lectura con `cuotas-prueba.json` y cargar `semilla-cuotas.json` después de los puntos. Sus estados incluyen las marcas históricas «Sin información» y «No aplica». El módulo de lectura valida las filas y usa paginación por cursor. Cuando falta la conexión, la ruta muestra un error de lectura.

Configurar `APPWRITE_DATABASE_ID=acueducto` y una clave de servidor aparte en `APPWRITE_ROWS_READ_KEY` con el permiso exclusivo `rows.read`. El navegador recibe el padrón ficticio para mantener la búsqueda de prueba por nombre o documento. Para activar datos reales, mover esa búsqueda al servidor y limitar la proyección enviada al navegador. La tabla de cuotas de prueba no es un libro contable.

## Caja ficticia persistente

Crear la tabla con movimientos-caja-dev.json. Configurar APPWRITE_ROWS_WRITE_KEY con rows.write en el servidor de Dev. El adaptador rechaza cualquier otro proyecto. Verificar la identidad y el rol antes de cada operación. Las claves permanecen en el servidor.

Un movimiento contiene el recibo y su distribución, el actor y, en una anulación, el motivo y la fecha. Una inserción atómica guarda todos esos datos juntos. La revisión única impide confirmar dos escrituras sobre el mismo estado. El identificador del intento y su huella reconocen reenvíos del mismo operador con el mismo contenido. En caso de conflicto se vuelve a leer y se aplica la regla de saldo desactualizado. Los reversos se agregan como movimientos nuevos y conservan el recibo original.

La vista de cartera aplica el historial a las cuotas ficticias. La lectura del historial completo y la revisión global se eligieron para una caja de prueba. El futuro libro contable con tablas separadas necesitará transacciones y consultas paginadas por titular antes de usar datos reales.
