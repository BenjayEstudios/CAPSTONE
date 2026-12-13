# Detalle de cada orden en Órdenes del proveedor

**Fecha:** 2026-12-11 · **Épica:** KAN-85 (ecommerce web: panel del proveedor) ·
**Ticket:** KAN-245 · **Rama:** `dev-benjaycosas`

## Antes

- La tabla de `/proveedor/ventas` (KAN-105) mostraba por envío el folio, el
  cliente, la comuna, la fecha, la **cantidad** de líneas y de cajas, el monto
  y el estado.
- El proveedor no veía **qué productos** preparar ni **dónde** entregar
  (dirección del comprador o punto de retiro), ni cuánto recibía después de la
  comisión. La app del distribuidor ya lo mostraba; la web no.

## Qué cambió

- **"Ver detalle" en cada fila.** Abre una fila debajo con tres bloques:
  - **Qué preparar:** producto, formato, cajas, precio por caja y total de
    cada línea.
  - **Entrega:** con despacho, la dirección del comprador, su región, la
    referencia y el plazo comprometido; con retiro, el punto de retiro
    (nombre, dirección y horario) y la indicación de marcarlo listo. Debajo,
    el cliente (organización y persona) y el código del courier si el envío
    salió por courier (se reusa `app-seguimiento-courier`, KAN-215).
  - **Montos:** productos, despacho o retiro, comisión de Cotizapp con su
    porcentaje y **"Recibes"** (el neto a liquidar).
- Se pueden abrir varias filas a la vez. El botón cambia a "Ocultar detalle"
  y lleva `aria-expanded` y `aria-controls`.
- El detalle se vuelve a pedir si cambia el estado del envío (por ejemplo, al
  despachar aparece el courier). Si falla, muestra un error con "Reintentar".

**Sin cambios en el backend.** Se usa `GET /ordenes/:id`, que con alcance de
proveedor ya devolvía solo su envío (líneas, `puntoRetiro`, `courier`,
`comisionPct`, `comisionMonto`, `montoALiquidar`) y la `direccionEntrega` de
la orden. El componente igual busca el envío por `envioId` y, si la respuesta
no lo trae, lo trata como error: nunca muestra datos de otro proveedor.

## Por qué

Para despachar, el proveedor tenía que ir a la app o adivinar el contenido de
cada orden. Con el detalle, la pestaña Órdenes basta para preparar, entregar y
saber cuánto se le va a liquidar.

## Pruebas

- `detalle-venta.spec.ts` (Karma, 6 casos): despacho (líneas, dirección,
  plazo, cliente y montos; sin courier no consulta el seguimiento), retiro
  (punto de retiro y no la dirección del comprador), solo el envío propio con
  el código del courier, error con Reintentar, orden sin el envío propio, y
  las funciones `textoComision` y `envioPropio`.
- Suite completa del ecommerce: 199 pruebas en verde; `ng lint` y
  `tsc --noEmit` sin errores.
- Probado en local con Los Andes (`ventas@losandes.test`): CM-10009 muestra
  sus dos aceites, Av. Irarrázaval 3450, Local 2, Ñuñoa y "Recibes $150.733";
  CM-10002 (retiro) muestra Bodega Quilicura con su horario.

## Archivos

- `apps/ecommerce/src/app/core/proveedor/ventas-proveedor.service.ts`:
  tipos `OrdenDetalleProveedor` y `EnvioDetalleProveedor`, y `detalle(ordenId)`.
- `apps/ecommerce/src/app/features/proveedor/detalle-venta.component.{ts,html,css}`
  (nuevo) y `detalle-venta.spec.ts` (nuevo).
- `apps/ecommerce/src/app/features/proveedor/ventas.component.{ts,html,css}`:
  botón "Ver detalle" y fila de detalle.
- `apps/ecommerce/README.md`: sección Órdenes de venta.
