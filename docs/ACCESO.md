# Acceso del personal

La aplicación se inicia en modo demo con personas ficticias y cobros en memoria. El selector de roles existe solo para practicar. El modo Appwrite permite caja persistente con datos ficticios en Acueducto Hato Dev y consulta privada de la apertura conciliada en Acueducto Hato Producción.

## Activación en desarrollo

El proyecto principal está reservado. La creación de un entorno en el mismo proyecto fue rechazada por el plan actual. Utilizar un proyecto separado de pruebas con autorización del responsable y verificar su identificador antes de configurar variables. No reutilizar claves de producción.

1. En la consola del proyecto de pruebas, habilitar correo y contraseña y crear el equipo del personal. El administrador de la organización crea la primera cuenta desde la consola y comprueba que su membresía esté confirmada. Asignar un único rol de aplicación por cuenta entre admin, tesorero, contador o consulta. El rol owner de Appwrite por sí solo no otorga acceso a la aplicación.
2. Crear una clave de servidor restringida a sessions.write. Inyectarla en APPWRITE_SESSION_KEY desde el gestor de secretos del servidor. No guardarla en la carpeta del escritorio sincronizada. Asignar APPWRITE_ENDPOINT con la URL regional HTTPS terminada en /v1, APPWRITE_PROJECT_ID y APPWRITE_TEAM_ID. No exponerlas en el cliente.
3. Establecer HATO_MODO=appwrite y servir sobre HTTPS. Si falta configuración, la ruta principal redirige a /acceso sin permitir la selección manual de roles. Al cerrar sesión se solicita la revocación y se elimina la cookie local. Ante fallo de revocación se muestra un aviso.
4. Verificar con cuentas de prueba las membresías aceptadas, pendientes, ausentes y ambiguas. Invalidar una sesión y revocar un rol desde la consola y comprobar de nuevo la ruta. Antes de publicar, aplicar límites de intentos de acceso en el servidor y validar las operaciones privilegiadas con identidad y rol en cada petición y Function. El selector o el estado del navegador nunca autorizan escrituras.

## Límites actuales

Las pruebas locales cubren la resolución de roles y los recorridos de interfaz. El acceso remoto se verificó con cuentas ficticias en Dev. No introducir información personal en la demo. La clave de sesiones no debe utilizarse para administrar usuarios o datos.

## Consulta privada de producción

El proyecto principal tiene su padrón importado y una apertura conciliada. El modo Appwrite reconoce de forma explícita los dos identificadores de proyecto. Las sesiones de Dev y producción usan cookies HttpOnly distintas, por lo que iniciar o cerrar sesión en uno no modifica la del otro en el mismo equipo.

Para la primera verificación de producción, configurar exclusivamente `APPWRITE_ENDPOINT=https://nyc.cloud.appwrite.io/v1`, `APPWRITE_PROJECT_ID=6b22e61c00061def4a46`, `APPWRITE_DATABASE_ID=acueducto`, `APPWRITE_TEAM_ID=personal`, `HATO_MODO=appwrite` y claves distintas de producción con scopes `sessions.write` y `rows.read`. Mantener `APPWRITE_ROWS_WRITE_KEY` ausente en esta etapa. La base permanece deshabilitada para clientes directos. El servidor verifica la pertenencia al equipo y el rol en cada consulta, además de verificar la apertura y que el libro operativo aún esté vacío.

El directorio se filtra en servidor por nombre o documento y por saldo, con cursor estable por identificador y hasta veinte filas por respuesta. Las respuestas del listado solo contienen identificador, nombre, cantidad de puntos y saldo. La ficha se solicita aparte por identificador: incluye las anualidades históricas y los períodos exigibles, incluso para puntos retirados o con primera anualidad futura. No se envían al navegador el documento de búsqueda ni el padrón íntegro. El modo consulta no ofrece cobros, cargos, anulaciones o edición de tarifas.

La verificación con cuentas reales empieza después de crear el equipo y sus membresías confirmadas. Antes de habilitar caja, integrar las operaciones del libro de producción en el cálculo y validar concurrencia, reintentos y roles. Si aparecen operaciones antes de esa integración, el directorio deja de mostrar los saldos de apertura para evitar presentar una cartera obsoleta.

Para iniciar una instancia local de consulta de producción en el puerto 3468, ejecutar `node scripts/conectar-consulta-produccion.mjs`. El script abre un formulario de loopback en 3476 con un enlace temporal. Comprueba la clave de lectura contra la marca de apertura y entrega las dos claves al proceso hijo únicamente en memoria. El entorno hijo elimina las claves de importación y escritura. Con el proceso activo, el comando `reiniciar` en su terminal conserva la conexión. El comando `detener` cierra la instancia y libera las credenciales de memoria.

En producción el formulario solicita nombre de usuario y contraseña. Se normaliza el nombre y se traduce en el servidor a `<usuario>@acueducto-hato.example.com`, un identificador técnico reservado que no se utiliza para enviar mensajes ni recuperar contraseñas. Las cuentas son predefinidas administrativamente y los roles se obtienen de la membresía confirmada del equipo `personal`, nunca del texto del nombre de usuario. La recuperación de acceso se gestiona desde la consola por el responsable. Dev mantiene su inicio de sesión por correo electrónico para las cuentas ficticias existentes.

## Caja de producción

El libro de producción comparte el dominio y las transacciones del libro de Dev, con las tablas `operaciones` y `movimientos_caja` del proyecto principal y sus tablas contables. Los cargos adicionales y la edición de tarifas siguen reservados a un incremento posterior de producción. La cartera se calcula desde la apertura conciliada más los recibos activos, conservando los importes históricos y excluyendo recibos anulados. El historial real se consulta de forma autenticada y paginada; las cuentas admin y contador pueden anular con motivo, y admin y tesorero pueden cobrar.

Para comprobar o ejecutar caja real localmente, usar `node scripts/conectar-consulta-produccion.mjs --caja`. Abre el formulario seguro en 3477 y arranca la caja en 3469, de forma independiente de la consulta de producción en 3468 y de Dev en 3467. El formulario exige las claves separadas de sesión, lectura y escritura (`rows.write`) y la confirmación explícita de habilitación. El proceso hijo configura `HATO_PRODUCCION_COBROS=habilitado`; sin esa variable y una clave de escritura, el servidor deniega las operaciones. No registrar movimientos ficticios en la base real.

Verificar antes de confirmar un cobro que se trata de dinero efectivamente recibido. Los intentos se reconocen mediante su UUID, actor y huella de solicitud. El registro contable y el evento de auditoría se crean en una sola transacción y compiten por la misma revisión; una anulación conserva el recibo original y compensa el saldo. Ningún acceso de cliente a las tablas es necesario para operar vía servidor.
