# Acceso del personal

## Protección del navegador

Las rutas de Next aplican las cabeceras definidas en `next.config.ts`. El navegador accede al servidor de la aplicación y este se comunica con Appwrite. La política impide incrustar la aplicación en marcos, enviar formularios a otros orígenes o cargar scripts externos. Los reportes privados mantienen su propio control de acceso y caché.

El prerenderizado parcial de Next 16.5.2 requiere permitir los scripts integrados en la página con esta configuración. La política permite también estilos integrados y prohíbe atributos de eventos en HTML. Evitar insertar HTML de usuarios. Solo el modo de desarrollo permite `unsafe-eval` y las conexiones WebSocket locales para recarga.

Antes de publicar, comprobar que el dominio definitivo sirve exclusivamente por HTTPS y que el proveedor conserva las cabeceras. HSTS dura un año para ese host, sin extenderse a subdominios. La prueba local sobre HTTP comprueba la cabecera, pero no el cumplimiento de HSTS por el navegador.

Usar `npm ci` para instalaciones reproducibles. Revisar `npm audit --omit=dev` y `npm audit` al actualizar dependencias. Verificar la compilación y ejecutar las pruebas de navegador contra la demo antes de publicar.

## Protección de la instancia local

El proceso Node reserva cada intento antes de contactar con Appwrite. Por cuenta normalizada, el quinto intento sin éxito inicia una pausa de un minuto. Los siguientes elevan la pausa a 2, 4, 8 y 15 minutos como máximo. El contador se olvida después de 30 minutos sin nuevos intentos admitidos o al ingresar correctamente. Los fallos de conexión también cuentan. Se admiten hasta 40 solicitudes de autenticación por minuto en toda la instancia.

La cookie segura contiene un identificador aleatorio. El secreto de Appwrite permanece en memoria del servidor. La sesión vence a los 30 minutos sin actividad comunicada o antes si vence en Appwrite. El navegador agrupa la actividad en intervalos de 15 segundos, avisa dos minutos antes y permite continuar. Las consultas de estado por sí solas no prolongan la sesión. El servidor invalida la sesión local antes de intentar revocarla en Appwrite.

El reinicio de Node elimina sesiones y contadores locales. Los operadores deben volver a ingresar. Un cierre abrupto puede dejar sesiones remotas hasta su vencimiento. No compartir secretos con la demo.

## Sesiones compartidas en Vercel

El servidor usa el modo compartido cuando VERCEL vale 1 o HATO_SESIONES vale compartidas. En producción se usa la tabla privada control_acceso de acueducto y en el proyecto Dev se usa control_acceso_dev. Ambas permanecen deshabilitadas para clientes, sin permisos públicos ni acceso por fila. Los registros sesiones e intentos se inicializan en el primer uso. Una actualización exige la versión previamente leída y vuelve a calcular el cambio si otra instancia se adelantó. Si el almacén falla, el servidor deniega el acceso sin recurrir a la memoria local.

La cookie HttpOnly contiene un valor aleatorio de 32 bytes por sesión. El servidor lo usa para descifrar el secreto de Appwrite con AES-256-GCM. El registro solo almacena el índice derivado, el secreto cifrado, una referencia y los vencimientos. Los contadores identifican la cuenta con un HMAC. Se conserva la pausa progresiva y el límite global de 40 intentos por minuto entre instancias. El servidor comprueba el vencimiento en cada lectura sin depender de temporizadores. Un registro vencido se retira al consultarlo o al iniciar otra sesión. La revocación en Appwrite se intenta al cerrar o consultar una sesión vencida con su cookie. En una restauración del libro, mantener el servicio cerrado y reinicializar el control de sesiones antes de aceptar accesos.

Configurar APPWRITE_SESSION_KEY, APPWRITE_ROWS_READ_KEY y APPWRITE_ROWS_WRITE_KEY como variables sensibles del servidor en Production. Se necesita escritura para el control de sesiones incluso en modo consulta. Mantener HATO_PRODUCCION_COBROS ausente para que la caja siga deshabilitada. Tras cambiar variables, volver a desplegar. Comprobar el acceso desde dos dispositivos, el cierre independiente, el vencimiento y la renovación antes de habilitar cobros.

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

El directorio de producción precarga los resúmenes de todos los titulares (identificador, nombre, cantidad de puntos y saldo). Filtra nombres y estados localmente y presenta hasta veinte filas por página. La ficha se solicita aparte por identificador e incluye los períodos exigibles y las anualidades históricas. El modo consulta no ofrece cobros, cargos, anulaciones o edición de tarifas.

La URL conserva solo el filtro de estado del directorio. Se ignora y se elimina el parámetro antiguo q al montar el panel. Los enlaces anteriores podrían permanecer en historiales ya guardados. Las cédulas del padrón no forman parte del catálogo ni de la ficha. En las sesiones autenticadas, el directorio y los traspasos consultan por POST tras una pausa de 280 ms cuando la búsqueda contiene dígitos. El servidor comprueba la sesión y devuelve únicamente los identificadores con documento completo coincidente. Se ignoran puntos, comas, espacios y guiones, conservando los ceros iniciales. El reporte de cartera también exige coincidencia completa del documento. La demo trabaja con datos ficticios locales.

La verificación con cuentas reales empieza después de crear el equipo y sus membresías confirmadas. Antes de habilitar caja, integrar las operaciones del libro de producción en el cálculo y validar concurrencia, reintentos y roles. Si aparecen operaciones antes de esa integración, el directorio deja de mostrar los saldos de apertura para evitar presentar una cartera obsoleta.

Para iniciar una instancia local de consulta de producción en el puerto 3468, ejecutar `node scripts/conectar-consulta-produccion.mjs`. El script abre un formulario de loopback en 3476 con un enlace temporal. Comprueba la clave de lectura contra la marca de apertura y entrega las dos claves al proceso hijo únicamente en memoria. El entorno hijo elimina las claves de importación y escritura. Con el proceso activo, el comando `reiniciar` en su terminal conserva la conexión. El comando `detener` cierra la instancia y libera las credenciales de memoria.

En producción el formulario solicita nombre de usuario y contraseña. Se normaliza el nombre y se traduce en el servidor a `<usuario>@acueducto-hato.example.com`, un identificador técnico reservado que no se utiliza para enviar mensajes ni recuperar contraseñas. Las cuentas son predefinidas administrativamente y los roles se obtienen de la membresía confirmada del equipo `personal`, nunca del texto del nombre de usuario. La recuperación de acceso se gestiona desde la consola por el responsable. Dev mantiene su inicio de sesión por correo electrónico para las cuentas ficticias existentes.

## Caja de producción

El libro de producción comparte el dominio y las transacciones del libro de Dev, con las tablas `operaciones` y `movimientos_caja` del proyecto principal y sus tablas contables. Los cargos adicionales y la edición de tarifas siguen reservados a un incremento posterior de producción. La cartera se calcula desde la apertura conciliada más los recibos activos, conservando los importes históricos y excluyendo recibos anulados. El historial real se consulta de forma autenticada y paginada; las cuentas admin y contador pueden anular con motivo, y admin y tesorero pueden cobrar.

Para comprobar o ejecutar caja real localmente, usar `node scripts/conectar-consulta-produccion.mjs --caja`. Abre el formulario seguro en 3477 y arranca la caja en 3469, de forma independiente de la consulta de producción en 3468 y de Dev en 3467. El formulario exige las claves separadas de sesión, lectura y escritura (`rows.write`) y la confirmación explícita de habilitación. El proceso hijo configura `HATO_PRODUCCION_COBROS=habilitado`; sin esa variable y una clave de escritura, el servidor deniega las operaciones. No registrar movimientos ficticios en la base real.

Verificar antes de confirmar un cobro que se trata de dinero efectivamente recibido. Los intentos se reconocen mediante su UUID, actor y huella de solicitud. El registro contable y el evento de auditoría se crean en una sola transacción y compiten por la misma revisión; una anulación conserva el recibo original y compensa el saldo. Ningún acceso de cliente a las tablas es necesario para operar vía servidor.
