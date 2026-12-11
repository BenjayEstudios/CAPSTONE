# El comprador elige la pasarela de pago: Webpay o PayPal

**Fecha:** 2026-12-11 · **Épica:** KAN-88 (plataforma: pagos) · **Ticket:** KAN-233 ·
**Rama:** `kan-233`

## Antes

- El backend tenía los adaptadores de Webpay Plus, PayPal (sandbox) y la
  pasarela simulada, pero se elegía **una sola** con `PASARELA`.
- QA usaba Webpay en integración. Mostrar PayPal en la demo exigía cambiar
  la variable y dejar de ofrecer Webpay.

## Qué cambió

### Backend

- **`PASARELAS`** (`apps/backend/src/config/env.ts`): lista separada por
  comas en orden de preferencia (`webpay,paypal`); la primera es la por
  defecto. Si no se define, la única es `PASARELA`, como antes. Se valida que
  los códigos existan, que no se repitan, que estén las credenciales de
  PayPal si la lista la incluye y que `simulada` no llegue a producción.
- **Un adaptador por pasarela habilitada** (`crearPasarelasPago` en
  `src/lib/pasarela.ts`), decorados en `pasarelasPago`. La primera queda
  también en `pasarelaPago`.
- **`GET /pagos/metodos`** (público, nuevo): las pasarelas habilitadas con su
  nombre visible.

  ```bash
  curl -s https://cotizapp.duckdns.org/api/pagos/metodos
  # {"metodos":[{"codigo":"webpay","nombre":"Webpay Plus"},{"codigo":"paypal","nombre":"PayPal"}],"porDefecto":"webpay"}
  ```

- **`POST /ordenes/:id/pago`** acepta `pasarela` (opcional). Sin ella, la
  por defecto.

  ```bash
  curl -s -X POST $API/ordenes/12/pago -H "authorization: Bearer $TOKEN" \
    -H 'content-type: application/json' -d '{"medioPago":"tarjeta","pasarela":"paypal"}'
  # 201 {"ordenId":12,...,"pasarela":"paypal","urlPago":"https://www.sandbox.paypal.com/...","metodo":"GET"}
  # 400 {"error":{"code":"PASARELA_NO_HABILITADA",...}} si paypal no está en PASARELAS
  # 400 {"error":{"code":"VALIDACION",...}} con un código desconocido
  ```

- **Retornos:** cada pasarela sigue volviendo a su ruta
  (`/pagos/paypal/retorno`; Webpay y la simulada a `/pagos/webpay/retorno`).
  El retorno de PayPal ya soportaba el origen app (`?origen=app` y la página
  "Volver a Cotizapp"); se agregó un test para el caso con dos pasarelas.
- **Con qué pasarela se confirma, se arma el formulario de la app y se
  devuelve un reembolso:** la que inició el pago de la orden, deducida de la
  forma de `referencia_pasarela` con `pasarelaDeOrden`, que ya existía para
  mostrar "Tarjeta (PayPal)". Si no se reconoce, la de la ruta o la por
  defecto (`pasarelaParaOrden` y `devolverConPasarelaDelPago` en
  `packages/application/src/use-cases/pagos.use-cases.ts`).
- **Dominio:** `PASARELAS_PAGO`, `CodigoPasarela` y `NOMBRE_PASARELA` en
  `services/pasarela-pago.ts`; `iniciarPagoSchema` suma `pasarela`.

### Ecommerce y app

- **Selector:** en el paso de pago, con tarjeta, aparece un selector de
  pasarela (Webpay Plus o PayPal) con la por defecto marcada.
- **Cuándo no aparece:** con una sola pasarela habilitada, o si falla
  `GET /pagos/metodos`. En ese caso no se manda `pasarela` y todo queda como
  antes.
- **Reintentos:** "Reintentar el pago" y "Pagar ahora" siguen con la por
  defecto.
- **App:** PayPal abre la URL de aprobación en el navegador externo y vuelve
  por `cotizapp://app/comprador/pedidos/<id>/pago`.
- **Fake de la app:** ofrece las dos pasarelas, para ver el selector en la
  demo con fakes.

### Infra

`infra/docker-compose.prod.yml` pasa al backend `PASARELAS` (default
`webpay`), `PAYPAL_ENTORNO`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` y
`PAYPAL_CLP_POR_USD` desde `infra/.env`, documentadas en
`infra/.env.example`. Activarlo en QA:
[PAYPAL-EN-QA.md](../desarrollo/PAYPAL-EN-QA.md).

## Por qué así

- **Sin migración.** Guardar la pasarela en una columna de `orden` habría
  exigido la migración 0007 la noche antes de la demo, aplicarla en QA y
  arriesgar choques de numeración con otras ramas. La forma del token ya
  identifica la pasarela sin ambigüedad (Webpay: 64 hex; PayPal: id de 17
  caracteres; la simulada: `sim-<uuid>`), y `pasarelaDeOrden` ya se usaba
  para mostrar el medio de pago.
- **Compatible.** Sin `PASARELAS`, o con una sola, el comportamiento es el de
  antes: la colección Newman del CI (`PASARELA=simulada`) pasa sin cambios y
  el APK ya generado sigue pagando con la por defecto.

## Cambios de comportamiento

Con una sola pasarela, ninguno. Con varias, la devolución de un reembolso va
por la pasarela que cobró la orden, no por la por defecto. Si esa pasarela
ya no está habilitada, la devolución queda `error` para hacerla a mano, y el
registro (`devolucion_pasarela`) guarda la pasarela que se intentó.

## Archivos

- **Backend:**
  - `apps/backend/src/config/env.ts`;
  - `src/lib/pasarela.ts`, `src/server/app.ts` y `src/types/fastify.d.ts`;
  - `src/routes/pagos/index.ts` y `src/routes/reembolsos/index.ts`;
  - los tests en `env.test.ts` y `pagos.test.ts`;
  - `.env.example` y el `README.md`.
- **Paquetes:**
  - `packages/domain`: `services/pasarela-pago.ts`, `dtos/orden.dto.ts` y
    `repositories/orden.repository.ts`;
  - `packages/application`: `pagos.use-cases.ts` y `reembolsos.use-cases.ts`;
  - tests: `pasarela-elegible.use-cases.test.ts` (nuevo) y
    `documentos-reembolsos.use-cases.test.ts`.
- **Ecommerce:** `core/checkout/checkout.service.ts`,
  `core/models/checkout.models.ts`, `features/checkout/checkout.component.*`,
  `checkout.spec.ts` y el `README.md`.
- **App:**
  - `lib/features/checkout/` (datos, dominio y presentación) y
    `lib/core/fake/fake_backend.dart`;
  - tests: `selector_pasarela_test.dart` (nuevo) y
    `confirmar_carro_test.dart`;
  - `API_CONTRACT.md` y los README.
- **Infra:** `docker-compose.prod.yml`, `.env.example` y el `README.md`.
- **Docs:**
  - `arquitectura/PAGOS-COURIER-E-INTEGRACIONES.md`;
  - `desarrollo/PAYPAL-EN-QA.md` (nuevo);
  - `desarrollo/DEMO-12-12.md` y el `desarrollo/README.md`;
  - `CLAUDE.md`.
