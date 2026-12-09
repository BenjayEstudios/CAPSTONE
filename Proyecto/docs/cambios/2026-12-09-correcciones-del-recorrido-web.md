# Correcciones del recorrido del sistema: web, backend y seed

**Fecha:** 2026-12-09 · **Épicas:** KAN-85 (ecommerce), KAN-88 (API, base) ·
**Tickets:** KAN-212, KAN-215, KAN-218, KAN-120, KAN-113

El 2026-12-08 se recorrió el sistema completo con capturas (comprador,
proveedor, admin, editor, soporte y mobile). Esta entrada corrige lo que salió
en la web y en el backend. El admin-site y mobile los corrige otro agente en
paralelo.

## Backend y base

- **La orden no queda "Despachada" con un envío pendiente.**
  `estadoOrdenDesdeEnvios`:
  - `despachada` solo cuando todos los envíos activos salieron (despachado,
    listo para retiro o entregado);
  - si uno avanzó y otro no, `en_preparacion`.
- **Guías con el mismo número.** No es un error del modelo: el folio de la
  guía (DTE 52) es correlativo **por emisor**, porque cada distribuidor emite
  las suyas como en el SII. El índice único es (tipo, folio, emisor), así que
  dos distribuidores pueden tener la "N.º 1007". El detalle del pedido nombra
  la guía con su distribuidor.
- **Mismas cifras en la web y la app (KAN-218).** La app pedía diciembre
  hasta el 8 (día de Chile) y el backend lo cortaba en UTC; la web pedía hasta
  el 9 (UTC). Una compra de las 23:33 del 8 en Chile salía en la web ($49.960)
  y no en la app ($0). Ahora todo va en hora de Chile:
  - `ventasProveedor` y `demandaProveedor` usan `resolverRangoChile`;
  - `ventasPorSemana` agrupa por hora UTC y el repositorio pasa cada hora a
    su semana de Chile;
  - el panel web calcula "hoy" como el día de Chile (`shared/hora-chile.ts`);
  - el dashboard del admin usa meses (`rangoDeMes`) y días en hora de Chile.
- **Reembolsos en el dashboard del admin.** El monto transado, el monto por
  día y el GMV de `/dashboard/kpis` descuentan los reembolsos parciales (notas
  de crédito) de las órdenes contadas. Una orden reembolsada entera ya no
  contaba.
  - En el panel del proveedor no se puede descontar un reembolso parcial: es
    de toda la orden, no de un envío. La bajada del dashboard lo explica.
- **Campos nuevos en órdenes** (aditivos, en `API_CONTRACT.md`):
  - `pasarela` (`webpay | paypal | simulada | null`) en `GET /ordenes` y
    `GET /ordenes/:id`, para nombrar el medio de pago;
  - `envios[].courier` en el detalle: el cliente pide el seguimiento solo si
    hay courier, y se acabaron los 404 en la consola.
- **Seed:**
  - cada proveedor tiene los tres documentos exigidos (carpeta tributaria,
    resolución sanitaria y **vigencia**);
  - los de los proveedores activos quedan **aprobados**, así que "Cuenta
    verificada" calza con sus documentos;
  - los de Las Palmas quedan pendientes, para aprobarla en la demo (antes
    faltaba la vigencia y no se podía);
  - las organizaciones tienen fecha de alta anterior a sus órdenes (antes
    "Proveedor desde diciembre de 2026");
  - `datos-qa` agrega la vigencia de los proveedores nuevos (ids 1100+);
  - `DataBase/init/01` y `02` regenerados con `generar-schema-init.sh`.

## Ecommerce

- **Carro:** el precio por caja va bajo el nombre del producto. Antes tenía
  una columna sin saltos de línea que dejaba el nombre en una columna angosta
  y el texto se montaba encima. El checkout no tenía el problema.
- **Panel del proveedor:**
  - al despachar, el aviso muestra el código de seguimiento del courier;
  - "Cuenta verificada" solo con los tres documentos aprobados y vigentes;
    si no, "documentos en revisión" o "por regularizar" (`verificacion.ts`).
- **Medio de pago**, el mismo criterio que mobile: "Tarjeta (Webpay)",
  "Tarjeta (PayPal)" o "Tarjeta (pago de prueba)" según `pasarela`; sin el
  dato, "Tarjeta de crédito o débito".
- **Filtro de mínimo de compra:** "Hasta 6 cajas" (KAN-212).
- **Detalles:**
  - favicon (antes 404) y `lang="es-CL"`;
  - en Documentos, el selector de archivo en español y la fecha elegida
    escrita en es-CL;
  - estrellas de la calificación en dorado (`--color-yellow` es crema y se
    veían grises);
  - el ahorro del carro en verde, en vez del rojo de los errores.
- `DEMO-12-12.md`: Las Palmas con sus tres documentos y el pago desde la app
  contra un backend local (`adb reverse` o una `PUBLIC_BASE_URL`
  alcanzable).

## No se tocó

- Admin-site y mobile, que corrige otro agente:
  - categoría vacía en la ficha;
  - accesos sin aviso;
  - KPI ilegibles y controles en inglés del admin;
  - lista de pedidos que no se refresca;
  - aviso del carro;
  - signo del ahorro en mobile.
- **Para mobile:**
  - su copia de `estadoOrdenDesdeEnvios` en `fake_backend.dart` debería
    seguir la regla nueva;
  - el seguimiento se puede pedir solo con `envios[].courier`;
  - el medio de pago usa `pasarela`.
- Folios CM-900xx de las órdenes nuevas frente a CM-100xx del seed: no
  afecta nada.

## Tests

Contra la base propia `cotizapp_fixweb`, nunca `cotizapp`.

- **application:**
  - estado de la orden;
  - ventas y demanda con rango de Chile, incluida la compra de las 23:33;
  - `rangoDeMes`;
  - `pasarelaDeOrden`.
- **infrastructure:**
  - semana de Chile en `ventasPorSemana`;
  - dashboard neto de reembolsos (`test/dashboard.repository.test.ts`);
  - `envios[].courier` y `pasarela` en `orden.repository.test.ts`.
- **ecommerce:**
  - `hora-chile.spec.ts`;
  - `verificacion.spec.ts`;
  - aviso con código de seguimiento;
  - medio de pago;
  - guía con su distribuidor;
  - seguimiento solo con courier.
