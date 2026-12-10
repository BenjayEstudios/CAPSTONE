# Últimos detalles del recorrido: pasarela de órdenes viejas y admin-site

**Fecha:** 2026-12-09 · **Épicas:** KAN-88, KAN-86

Sigue a [las correcciones del recorrido web](2026-12-09-correcciones-del-recorrido-web.md).

## Qué cambió

- **`pasarela` de las órdenes viejas.** El problema venía de la
  deducción, no de la pasarela configurada: las órdenes del seed guardaban
  `SIM-CM-…` y se leían como "simulada", así que mobile mostraba "Tarjeta
  (pago de prueba)" en CM-10009.
  - `pasarelaDeOrden` solo reconoce la simulada por su formato real
    (`sim-<uuid>`). Una referencia que no se reconoce da `null`, y los
    clientes muestran "Tarjeta de crédito o débito".
  - Nunca se usa la pasarela configurada como respaldo.
  - El seed guarda, en las órdenes pagadas con tarjeta, un token con forma de
    Webpay Plus (64 hex, determinista por folio): salen como "Tarjeta
    (Webpay)".
  - Transferencia y línea de crédito siguen con su comprobante `SIM-…` y
    `pasarela: null`.
  - `02-seed.sql` regenerado con `generar-schema-init.sh`.
  - La web ya mostraba "Tarjeta de crédito o débito" con `null`.
- **Admin-site, Reembolsos:** el estado de la orden buscada sale traducido
  ("En preparación · Pagado"). `ETIQUETA_ESTADO_PAGO` y
  `textoEstadoOrdenPago` viven en `ordenes.util.ts`, junto a las demás
  etiquetas.
- **Favicon del admin-site:** el mismo SVG de la marca que el ecommerce.
- **Selectores de archivo del admin-site** (imágenes del producto e
  importación de planilla): un botón propio en español abre el input oculto
  (sigue siendo enfocable) y al lado se muestra el nombre del archivo elegido.

## Tests

- `pasarela-orden.test.ts`: `SIM-CM-…` da `null` y la simulada se reconoce
  solo con su formato.
- `orden.repository.test.ts`: el seed sale como `webpay` y una referencia
  desconocida da `null`. Corre contra `cotizapp_integrada`, re-sembrada.
- Admin-site:
  - `textoEstadoOrdenPago`;
  - el selector de planilla en español con el nombre del archivo.
