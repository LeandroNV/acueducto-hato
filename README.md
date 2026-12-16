# Acueducto Hato

Demostración local con cinco titulares ficticios. Permite buscar, consultar por punto y sumar cuotas seleccionadas. No hay sesiones, persistencia, cobros reales ni acceso a Appwrite. No introducir datos reales.

Con Node 22 y npm, instalar con `npm ci` y ejecutar `npm run dev`. Abrir http://127.0.0.1:3000. Probar la búsqueda de “rio” o “000001”. Seleccionar los dos puntos de Amalia debe mostrar $130.000.

Para verificar, ejecutar `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` y `npx playwright test`. La prueba de navegador usa Edge instalado y el puerto 3417.

Ver [arquitectura](docs/ARQUITECTURA.md) y [reglas pendientes](docs/REGLAS_NEGOCIO.md). La demo no necesita variables. Para la futura integración, inyectar secretos solo en el proceso servidor fuera de carpetas sincronizadas.
