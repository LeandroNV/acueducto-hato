# Acceso del personal

La aplicación se inicia en modo demo con personas ficticias y cobros en memoria. El selector de roles existe solo para practicar. Ni el padrón ni los recibos están conectados a TablesDB. Al activar el acceso, los movimientos continúan siendo simulaciones.

## Activación en desarrollo

El proyecto principal está reservado. La creación de un entorno en el mismo proyecto fue rechazada por el plan actual. Utilizar un proyecto separado de pruebas con autorización del responsable y verificar su identificador antes de configurar variables. No reutilizar claves de producción.

1. En la consola del proyecto de pruebas, habilitar correo y contraseña y crear el equipo del personal. El administrador de la organización crea la primera cuenta desde la consola y comprueba que su membresía esté confirmada. Asignar un único rol de aplicación por cuenta entre admin, tesorero, contador o consulta. El rol owner de Appwrite por sí solo no otorga acceso a la aplicación.
2. Crear una clave de servidor restringida a sessions.write. Inyectarla en APPWRITE_SESSION_KEY desde el gestor de secretos del servidor. No guardarla en la carpeta del escritorio sincronizada. Asignar APPWRITE_ENDPOINT con la URL regional HTTPS terminada en /v1, APPWRITE_PROJECT_ID y APPWRITE_TEAM_ID. No exponerlas en el cliente.
3. Establecer HATO_MODO=appwrite y servir sobre HTTPS. Si falta configuración, la ruta principal redirige a /acceso sin permitir la selección manual de roles. Al cerrar sesión se solicita la revocación y se elimina la cookie local. Ante fallo de revocación se muestra un aviso.
4. Verificar con cuentas de prueba las membresías aceptadas, pendientes, ausentes y ambiguas. Invalidar una sesión y revocar un rol desde la consola y comprobar de nuevo la ruta. Antes de publicar, aplicar límites de intentos de acceso en el servidor y validar las operaciones privilegiadas con identidad y rol en cada petición y Function. El selector o el estado del navegador nunca autorizan escrituras.

## Límites actuales

Las pruebas locales cubren la resolución de roles y los recorridos de interfaz. No se han creado cuentas reales ni se han validado sesiones remotas. No introducir información personal en la demo. La clave de sesiones no debe utilizarse para administrar usuarios o datos.
