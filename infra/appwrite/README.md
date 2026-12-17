# Appwrite de desarrollo

Acueducto Hato Dev está en Nueva York. El ID del proyecto es `6b243d14000182a6e3a0`. Su endpoint regional es `https://nyc.cloud.appwrite.io/v1`. La base se identifica como `acueducto` y el equipo como `personal`.

`padron.json` describe las tres tablas iniciales. `semilla-padron.json` contiene filas ficticias con identificadores estables. Para reproducir la carga, crear primero titulares y puntos, después titularidades. Una fecha vacía deja el período pendiente de verificación. Al repetir la carga, consultar primero por identificador y comparar la estructura y los datos existentes.

Las tablas carecen de permisos directos para clientes. El adaptador de servidor deberá controlar las lecturas y asegurar que no se solapen intervalos de titularidad.

El equipo contiene un usuario ficticio confirmado por cada rol. También existe un usuario ficticio fuera del equipo para probar el acceso denegado. Para probar sesiones, generar credenciales nuevas para estas cuentas y configurar una clave limitada a `sessions.write` siguiendo [la guía de acceso](../../docs/ACCESO.md). El padrón y los movimientos de la demo siguen siendo locales.
