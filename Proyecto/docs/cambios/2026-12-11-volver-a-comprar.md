# Volver a comprar desde el detalle de un pedido

**Fecha:** 2026-12-11 · **Épica:** KAN-85 (ecommerce web: comprador) ·
**Ticket:** KAN-248 · **Rama:** `dev-benjaycosas`

## Antes

El detalle de un pedido (`/pedidos/:id`, KAN-98) no permitía repetir la
compra, aunque cada línea trae su `ofertaId`. Para reponer lo mismo, el
comprador tenía que buscar cada producto y agregarlo de nuevo.

## Qué cambió

- **Botón "Volver a comprar"** junto al título del pedido. No aparece si el
  pedido sigue pendiente de pago, para no duplicar una compra sin pagar.
- **`CarroState.volverAComprar(lineas)`** (`core/state/carro.state.ts`):
  - junta las líneas de todos los envíos (la misma oferta en dos líneas suma
    sus cajas) y las suma al carro en **un solo `PUT /carro`**;
  - si la oferta ya estaba en el carro, suma las cajas y conserva el precio
    que el comprador ya había visto; si es nueva, va con el **precio que se
    pagó** como `precioVisto`, así el carro avisa si el precio cambió desde
    entonces (KAN-94);
  - si el backend responde `409 OFERTA_NO_DISPONIBLE` o
    `404 OFERTA_NO_ENCONTRADA` con `detalle.ofertaIds`, reintenta sin esas
    ofertas. Si alguna era una línea que ya estaba en el carro y tampoco
    estaba disponible, también se quita (si no, el carro no se puede
    guardar) y se cuenta aparte;
  - si no queda ninguna oferta del pedido, no toca el carro. Cualquier otro
    error se propaga sin reintentar.
- **Termina en `/carro`** con un aviso que se muestra una sola vez
  (`CarroState.avisoPendiente`): "Agregamos los 4 productos de tu pedido
  CM-10009. Si ya estaban en el carro, sumamos las cajas.", o, si se omitió
  alguna, "Agregamos 3 productos de tu pedido CM-10009. Uno ya no está
  disponible y no se agregó.".
- Si nada está disponible, el comprador se queda en el pedido con el mensaje
  "Ninguno de los productos de este pedido está disponible hoy".

**Sin cambios en el backend.** El stock y el mínimo de compra no se validan
aquí: el carro ya avisa y ajusta las líneas sin stock (KAN-94).

## Por qué

Un restaurante repone casi lo mismo cada semana. Repetir un pedido en un clic
es el atajo que más uso tiene para un comprador recurrente.

## Pruebas

- `features/pedidos/volver-a-comprar.spec.ts` (Karma, 10 casos):
  - en `CarroState`: suma con un solo PUT (cajas y precio visto); omite
    ofertas pausadas (409) e inexistentes (404) y reintenta; no toca el carro
    si no queda ninguna; quita una línea del carro que ya no estaba
    disponible; otro error se propaga;
  - los textos del aviso;
  - en el pedido: no se ofrece si está pendiente de pago; suma y termina en
    `/carro`; si nada está disponible, se queda y lo explica;
  - el carro muestra el aviso una sola vez.
- Suite completa del ecommerce: 224 pruebas en verde; `ng lint` y
  `tsc --noEmit` sin errores.
- Probado en local con El Fogón (`compras@elfogon.test`) en CM-10009:
  agrega los 4 productos sumándolos a los 3 que ya tenía el carro. Con la
  oferta del aceite vegetal pausada por un momento desde la API de Los Andes,
  agrega 3 y avisa que uno no está disponible. Después la oferta volvió a
  quedar publicada y el carro quedó como estaba.

## Archivos

- `apps/ecommerce/src/app/core/state/carro.state.ts`: `volverAComprar`,
  `avisoPendiente` y `tomarAviso`.
- `apps/ecommerce/src/app/features/pedidos/pedido.component.{ts,html}`:
  botón, `lineasDelPedido` y `avisoVolverAComprar`; `pedidos.component.css`.
- `apps/ecommerce/src/app/features/carro/carro.component.{ts,html,css}`:
  el aviso.
- `apps/ecommerce/src/app/features/pedidos/volver-a-comprar.spec.ts` (nuevo).
- `apps/ecommerce/README.md`: sección Mis pedidos.
