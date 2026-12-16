# Acueducto Hato

Demostración local con cinco titulares ficticios. Permite buscar, consultar por punto y simular abonos, vueltas, créditos y anulaciones. No hay sesiones, persistencia, cobros reales ni acceso a Appwrite. No introducir datos reales.

Con Node 22 y npm, instalar con `npm ci` y ejecutar `npm run dev`. Abrir http://127.0.0.1:3000. Probar la búsqueda de “rio” o “000001”. Seleccionar los dos puntos de Amalia debe mostrar $130.000.

Para verificar, ejecutar `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` y `npx playwright test`. La prueba de navegador usa Edge instalado y el puerto 3417.

Ver [arquitectura](docs/ARQUITECTURA.md) y [reglas pendientes](docs/REGLAS_NEGOCIO.md). La demo no necesita variables. Para la futura integración, inyectar secretos solo en el proceso servidor fuera de carpetas sincronizadas.


Para ensayar abonos, selecciona las tres cuotas de Elena. Recibe 120000 y aplica 100000. En Más, cambia de tesorero a contador y anula el recibo con motivo. Al recargar se eliminan todos los movimientos de prueba.
Ver [acceso del personal y límites de la integración](docs/ACCESO.md). En la demo, anular un recibo requiere motivo y una segunda confirmación.
