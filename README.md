<img src="public/hato.svg" alt="" width="52" align="right">

# Acueducto Hato

**Gestión de cobros y cartera para el acueducto rural de la vereda Hato, en Miraflores, Boyacá, Colombia.**

¿Cuánto debe una familia que hoy tiene dos puntos de agua, pero que durante tres años solo tuvo uno? Esa pregunta cambió la forma en que diseñé esta aplicación.

El acueducto es una organización comunitaria sin ánimo de lucro. Llevaba el historial de pagos en Excel, con una columna por año. Para saber cuánto cobrar había que reconstruir cuándo se había incorporado cada punto, qué tarifa se había pagado y si quedaba algún abono por descontar. Multiplicar los puntos actuales por los años pendientes podía dar una deuda equivocada.

Desarrollé una aplicación que permite consultar esa historia desde el celular, registrar el dinero recibido y explicar de dónde sale cada saldo.

[Probar la demo local](#probar-la-demo-local) · [Decisiones técnicas](#decisiones-técnicas) · [Pruebas](#pruebas)

## Un cobro en la vereda

| Consultar la cartera | Distribuir el abono | Revisar antes de cobrar |
| :---: | :---: | :---: |
| ![Resumen con cinco titulares ficticios](docs/demo-inicio.png) | ![Un abono repartido entre 2024 y 2025](docs/demo-distribucion.png) | ![Confirmación de las vueltas y el saldo pendiente](docs/demo-confirmacion.png) |

*Capturas de la demostración. Los nombres y valores del ejemplo son ficticios.*

Elena debe tres anualidades de $65.000. Entrega $120.000 en efectivo y quiere abonar $100.000. La aplicación propone cubrir primero 2024 y destinar los $35.000 restantes a 2025. El tesorero puede cambiar el reparto antes de confirmar.

Al terminar, Elena recibe **$20.000 de vueltas** y queda debiendo **$95.000**. En el recibo se puede consultar cuánto se aplicó a cada año. Si hay que anularlo, el administrador o el contador debe indicar el motivo. El historial conserva el movimiento original y su reverso.

## Del Excel al libro contable

La parte más delicada fue interpretar los registros antiguos. Un valor superior a la tarifa de un año podía corresponder a una deuda pagada más adelante, cuando la tarifa ya había subido. Tratar la diferencia como saldo a favor habría creado dinero que el acueducto no le debía al titular.

Para resolverlo, separé el trabajo en tres partes.

1. **Reconstruir la historia de cada punto.** Revisé las excepciones con quienes conocen el acueducto. La cantidad de puntos puede cambiar y la primera anualidad se cobra al año siguiente de la matrícula.
2. **Conciliar antes de importar.** Escribí un [proceso en Python con openpyxl](scripts/conciliar_padron.py) que valida las filas y distribuye los pagos por punto y período. Los pagos históricos conservan sus valores originales, sin inventar fechas, operadores ni números de recibo.
3. **Separar la cartera del efectivo disponible.** Un pago antiguo sirve para saber qué anualidad se canceló. Sumarlo de nuevo a la caja duplicaría el ingreso. El [balance financiero](src/features/pagos/balance-financiero.ts) parte de un saldo conciliado a una fecha de corte y cuenta los movimientos posteriores.

El archivo original, las reglas particulares de cada familia y los resultados de la conciliación se mantienen fuera del repositorio.

## Decisiones técnicas

Construí la interfaz con **Next.js 16, React 19 y TypeScript estricto**. El servidor valida las solicitudes con Zod y usa Appwrite para autenticación y persistencia. Las [reglas de cobro](src/features/pagos/dominio.ts) se pueden probar sin conexión a la base de datos.

### ¿Qué pasa si se pierde la señal al confirmar?

El servidor puede haber guardado el cobro aunque el teléfono nunca reciba la respuesta. Repetirlo con un identificador nuevo podría generar dos recibos. Cada intento conserva su identificador y el [libro transaccional](src/infraestructura/appwrite/libro-remoto.ts) comprueba quién lo envió, qué operación solicitó y si los datos coinciden. Si otra persona modificó el saldo mientras tanto, vuelve a calcularlo antes de guardar.

La aplicación se puede instalar como **PWA**. Si se pierde la conexión durante un cobro, conserva los valores en la pantalla abierta y permite reintentar. **Confirmar movimientos requiere conexión.** El [service worker](public/sw.js) deja los datos privados fuera de la caché de uso sin conexión.

### ¿Qué cambió al probarla en un celular?

En la primera interfaz, la selección de cuotas, el efectivo recibido y la distribución del pago competían por espacio. Dividí el cobro en cuatro pasos y dejé las acciones principales al pie de la pantalla. Pensé especialmente en las personas mayores que usarían la aplicación.

Para buscar titulares, el navegador filtra el directorio ya cargado. Escribir «rio» encuentra «Río» sin consultar al servidor en cada pulsación. La URL conserva el filtro de estado y omite los nombres y las cédulas buscadas.

### ¿Cómo se revisan las cuentas?

Desde **Más → Reportes** se pueden consultar y exportar a Excel los recaudos, la cartera, el balance y los cierres anuales. Los egresos incluyen la referencia del comprobante. El administrador y el contador pueden cerrar el ejercicio. Solo el administrador puede reabrirlo y debe dejar constancia del motivo.

Las [sesiones compartidas](src/infraestructura/appwrite/sesiones-compartidas.ts) permiten atender solicitudes desde distintas instancias de Vercel. El servidor comprueba los permisos en cada operación. Cerrar sesión en un dispositivo deja abierta la sesión del otro.

## Probar la demo local

Se necesita Node.js 22 y npm. La demo incluye cinco titulares ficticios, funciona sin claves de Appwrite y se reinicia al recargar la página. El sitio publicado está reservado al personal del acueducto.

```bash
git clone https://github.com/LeandroNV/acueducto-hato.git
cd acueducto-hato
npm ci
npm run dev
```

Abre [127.0.0.1:3000](http://127.0.0.1:3000) y reproduce el ejemplo de las capturas.

1. En **Cobrar**, busca a Elena Sol y selecciona sus tres cuotas.
2. Ingresa `120000` en **Dinero recibido** y `100000` en **Valor a abonar**. Revisa el reparto y confirma la simulación.
3. En **Más → Cuenta**, cambia el rol de prueba a **Contador**. Abre el recibo, anúlalo con un motivo y comprueba que la deuda vuelve a su valor anterior.

## Pruebas

| Comando | Qué comprueba |
| --- | --- |
| `npm run lint` y `npm run typecheck` | Convenciones del proyecto y tipos de TypeScript |
| `npm test` | Tarifas, abonos, permisos, concurrencia, sesiones y cierres |
| `npm run build` y después `npx playwright test` | Compilación y recorridos en Edge, incluidos móviles de 320 px y pérdida de conexión |
| `python -m unittest discover -s tests -p "test_*.py"` | Conciliación con datos ficticios. Requiere Python y `openpyxl` |

Para revisar un caso concreto, las [pruebas de concurrencia](tests/concurrencia.test.ts) simulan dos envíos del mismo abono, pagos simultáneos y una respuesta perdida después de guardar. El [recorrido móvil](tests/caja.spec.ts) reproduce el ejemplo de Elena y comprueba que el tesorero no puede anular el recibo.

## Despliegue y documentación

Vercel está conectado a GitHub. Los cambios enviados a `main` activan el despliegue del sitio. Las claves de sesión, lectura y escritura se configuran por separado en el servidor de producción.

[Reglas del acueducto](docs/REGLAS_NEGOCIO.md) · [Arquitectura y evolución](docs/ARQUITECTURA.md) · [Acceso y sesiones](docs/ACCESO.md) · [Esquemas de Appwrite](infra/appwrite/README.md)

---

**[Leandro Vargas](https://github.com/LeandroNV)** · Estudiante de Ingeniería de Software, Politécnico Grancolombiano
