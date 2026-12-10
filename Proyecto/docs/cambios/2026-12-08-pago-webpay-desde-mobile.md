# Pago con Webpay desde la app mobile y vuelta a la app

**Fecha:** 2026-12-08 · **Épicas:** KAN-88 (API) y KAN-87 (mobile) ·
**Tickets:** KAN-148, KAN-131

## Qué no funcionaba

- La app hacía `POST /ordenes/:id/pago` con
  `{ medioPago, urlRetorno: "cotizapp://app/comprador/pedidos/<id>/pago" }` y
  después abría `urlPago` con `launchUrl`, es decir, con un **GET**.
- Webpay exige enviar `token_ws` con un **formulario POST**. La respuesta ya
  traía `metodo` (`"POST"` o `"GET"`) y `token`, pero la app los ignoraba.
- El backend ignoraba `urlRetorno` y, al confirmar, redirigía siempre a
  `ECOMMERCE_URL/checkout/resultado`: el comprador terminaba en la web.

## Qué cambió

### Backend

1. **`GET /pagos/webpay/ir?token_ws=<token>`** (pública, caso de uso
   `formularioPago`):
   - responde un HTML mínimo con un formulario auto-enviado que hace el POST
     de `token_ws` a la URL de Webpay, como `NavegadorPasarela` en el
     ecommerce;
   - la URL sale del nuevo método opcional `PasarelaPago.urlFormulario`:
     - `WebpayPlus`: la `url` que devolvió Transbank, o
       `<baseUrl>/webpayserver/initTransaction` antes del primer pago;
     - `PasarelaSimulada`: el retorno de esa solicitud;
     - `PayPal`: no lo implementa;
   - el token tiene que calzar con `^[A-Za-z0-9_-]{1,64}$`
     (`irAPagoSchema`) y ser el vigente de una orden `pendiente_pago`;
   - si no, responde una página de error con `400 TOKEN_INVALIDO`,
     `404 PAGO_NO_ENCONTRADO` o `409 PAGO_SIN_FORMULARIO`.
2. **Pago marcado como iniciado desde la app:**
   - si el body trae `urlRetorno` y empieza **exactamente** con
     `cotizapp://app/` (`PREFIJO_RETORNO_APP`), la `return_url` de la
     pasarela es el retorno de siempre más `?origen=app`;
   - sirve para Webpay y para PayPal (el adaptador conserva la query y le
     suma `resultado`);
   - no hay columnas nuevas;
   - cualquier otro `urlRetorno` (o uno que no sea texto, o de más de 500
     caracteres) se ignora sin rechazar el pago.
3. **Retorno con `origen=app`** (`/pagos/webpay/retorno` y
   `/pagos/paypal/retorno`):
   - confirma igual que antes: estado de la orden, documentos y correos;
   - después responde `200` con una página HTML simple
     (`src/lib/paginas-pago.ts`) que muestra el resultado;
   - la página trae el botón **"Volver a Cotizapp"** a
     `cotizapp://app/comprador/pedidos/<ordenId>/pago`, y un script intenta
     abrirlo solo;
   - el enlace lo arma `enlaceAppPago` con el id de la orden. Sin orden, va a
     `cotizapp://app/comprador/pedidos`.
   - Sin `origen=app`, el retorno sigue igual (`303` al ecommerce).

### Seguridad de las páginas

- **Nunca hay un redirect abierto:** el `urlRetorno` del cliente solo se
  compara con el prefijo.
- Todo valor que entra al HTML pasa por `escaparHtml`, y el literal del
  script va con `JSON.stringify` sin `<`.
- Cabeceras de las páginas:
  - `Content-Security-Policy` con `default-src 'none'` y un `nonce` nuevo por
    respuesta para el único script, más `base-uri 'none'` y
    `frame-ancestors 'none'`;
  - `Cache-Control: no-store`, `Referrer-Policy: no-referrer` y
    `X-Content-Type-Options: nosniff`.
- No se restringe `form-action`: Chrome también lo aplica a las redirecciones
  internas de Webpay después del POST.

### Mobile

- `InicioPago` lee `metodo` y `token` de la respuesta (`checkout.dart`,
  `checkout_repository_impl.dart`).
- `urlNavegador(apiUrl)` decide qué abrir:
  - con `metodo` distinto de `"GET"` y un token, abre
    `<API_URL>/pagos/webpay/ir?token_ws=<token>`;
  - con `"GET"` (PayPal) o sin token, abre `urlPago` como antes.
- `iniciar_pago.dart` toma la base de `appConfigProvider` (`AppConfig.apiUrl`),
  la misma del `ApiClient`.
- El fake (`fake://pasarela/<id>`) sigue abriendo la pasarela simulada de la
  app.

## Por qué así

- **Sin columnas nuevas:** la marca viaja en la propia `return_url` que
  guarda la pasarela.
- **La URL del formulario no se guarda:** es fija por ambiente de Transbank.
- El formulario lo arma el backend porque `launchUrl` no puede hacer un POST,
  y abrir la página de Transbank con GET no inicia el pago.

## Tests

- **Application** (`pagos.use-cases.test.ts`): prefijo exacto, `urlRetorno`
  ignorados, `formularioPago` (formato, token ajeno o ya usado, pasarela sin
  formulario).
- **Backend:**
  - `routes/pagos/pagos.test.ts`: `return_url` con `origen=app`, el
    formulario con su CSP y nonce, las páginas de error sin reflejar el
    token, la vuelta a la app en Webpay (aprobado y anulado) y en PayPal, y
    el `303` sin `origen=app`;
  - `lib/paginas-pago.test.ts`: `escaparHtml` y `enlaceAppPago`.
- **Infrastructure:** `WebpayPlus.urlFormulario` (en
  `checkout.repository.test.ts`) y `PasarelaSimulada.urlFormulario`.
- **Mobile** (`test/features/checkout/pago_webpay_test.dart`): el body con
  `urlRetorno`, la lectura de `metodo` y `token`, la URL de Webpay (con o sin
  barra final en la base), PayPal, una respuesta sin token y el fake.

## Pendiente

- Probarlo en un teléfono contra QA, con `PUBLIC_BASE_URL` apuntando a
  `https://cotizapp.duckdns.org/api`.
- Algunos navegadores no abren un esquema propio sin un toque del usuario.
  Para eso queda el botón.

## Archivos

- `packages/domain/src/dtos/orden.dto.ts` y
  `src/services/pasarela-pago.ts`
- `packages/application/src/use-cases/pagos.use-cases.ts` y su test
- `packages/infrastructure/src/pagos/{webpay-plus,pasarela-simulada,pasarela-memoria}.ts`,
  `test/checkout.repository.test.ts` y `test/pasarela-simulada.test.ts`
- `apps/backend/src/routes/pagos/{index,pagos.test}.ts` y
  `src/lib/paginas-pago{,.test}.ts`
- `apps/mobile/lib/features/checkout/{domain/checkout.dart,domain/checkout_repository.dart,data/checkout_repository_impl.dart,presentation/iniciar_pago.dart}`
  y `test/features/checkout/pago_webpay_test.dart`
- `apps/backend/README.md`, `apps/mobile/{API_CONTRACT.md,README.md,lib/features/README.md}`,
  `docs/arquitectura/ARQUITECTURA.md` y las épicas KAN-87 y KAN-88
