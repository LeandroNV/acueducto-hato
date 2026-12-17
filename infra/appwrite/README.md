# Appwrite de desarrollo

Acueducto Hato Dev está en Nueva York. El ID del proyecto es `6b243d14000182a6e3a0`. Su endpoint regional es `https://nyc.cloud.appwrite.io/v1`. La base se identifica como `acueducto` y el equipo como `personal`.

`padron.json` describe las tres tablas iniciales. `semilla-padron.json` contiene filas ficticias con identificadores estables. Para reproducir la carga, crear primero titulares y puntos, después titularidades. Una fecha vacía deja el período pendiente de verificación. Al repetir la carga, consultar primero por identificador y comparar la estructura y los datos existentes.

Las tablas carecen de permisos directos para clientes. El adaptador de servidor deberá controlar las lecturas y asegurar que no se solapen intervalos de titularidad.

El equipo contiene un usuario ficticio confirmado por cada rol. También existe un usuario ficticio fuera del equipo para probar el acceso denegado. Para probar sesiones, generar credenciales nuevas para estas cuentas y configurar una clave limitada a `sessions.write` siguiendo [la guía de acceso](../../docs/ACCESO.md). En modo demo el padrón es local. En modo Appwrite, el servidor lee el padrón ficticio y las cuotas de Dev después de comprobar el rol. Los movimientos de cobro siguen siendo simulados.

## Consulta de cuotas ficticias

Crear la proyección de lectura con `cuotas-prueba.json` y cargar `semilla-cuotas.json` después de los puntos. Sus estados incluyen las marcas históricas «Sin información» y «No aplica». El módulo de lectura valida las filas y usa paginación por cursor. Cuando falta la conexión, la ruta muestra un error de lectura.

Configurar `APPWRITE_DATABASE_ID=acueducto` y una clave de servidor aparte en `APPWRITE_ROWS_READ_KEY` con el permiso exclusivo `rows.read`. El navegador recibe el padrón ficticio para mantener la búsqueda de prueba por nombre o documento. Para activar datos reales, mover esa búsqueda al servidor y limitar la proyección enviada al navegador. La tabla de cuotas de prueba no es un libro contable.
