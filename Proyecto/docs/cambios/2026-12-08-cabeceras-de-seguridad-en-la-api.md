# Cabeceras de seguridad en la API

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** KAN-224

**Qué cambió**

- `apps/backend` registra `@fastify/helmet` 13 (compatible con Fastify 5)
  desde `src/plugins/seguridad.ts`, llamado en `buildApp` antes de las rutas y
  del static de `/uploads`.
- Configuración pensada para una API JSON con los frontends en otros orígenes:
  - CSP de API: `default-src 'none'; base-uri 'none'; form-action 'none';
    frame-ancestors 'none'`. La API no sirve HTML: los retornos de pago
    (`/pagos/webpay/retorno`, `/pagos/paypal/retorno`) son `303` al
    ecommerce, y una CSP en una redirección no afecta a la página de
    destino. Si alguna ruta llega a servir HTML, declara su propia política
    con `helmet: { contentSecurityPolicy: ... }` en sus `RouteOptions`.
  - `Cross-Origin-Resource-Policy: cross-origin`, para que el ecommerce y el
    admin (en dev, `localhost:4200/4300`) puedan cargar `/uploads/...` del
    backend (`:8000`). La API no usa cookies, así que no se pierde protección.
  - HSTS (`max-age=15552000`, 180 días, sin `includeSubDomains` ni
    `preload`) solo si `PUBLIC_BASE_URL` es `https`. En el compose de
    producción esa URL se arma con `PUBLIC_SCHEME`, así que en QA (HTTPS) se
    envía y en local no. 180 días y sin subdominios para que volver a HTTP en
    QA siga siendo posible.
  - `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` y el resto de
    los defaults de helmet.
- `SECURITY_HEADERS`, que estaba en `apps/backend/.env.example` y el código
  no leía, ahora la lee `src/config/env.ts` (default `true`; `false` solo
  para depurar).

**Por qué**: la API respondía sin ninguna cabecera de seguridad y Nginx solo
las pone en `/uploads/`. Revisado `infra/nginx/snippets`: ninguna cabecera de
seguridad en `/api/` ni en las SPA, así que no hay duplicados ni conflictos.
Se dejan en el backend (no en Nginx) para que valgan igual en local y en
producción y queden cubiertas por tests.

**Verificación**: `src/plugins/seguridad.test.ts` arma la app con CORS,
helmet y el static de `/uploads` igual que `buildApp` y comprueba las
cabeceras en JSON, en `/uploads` (CORP), en un retorno `303`, en un 404, el
preflight de CORS, HSTS con y sin https, y que `SECURITY_HEADERS=false`
las apaga.

**Pendiente**: las SPA que sirve Nginx no tienen CSP propia (se haría en
`infra/nginx/snippets/spa.conf`, probando Angular y PayPal/Webpay); HSTS ya
las cubre por ser del mismo host que `/api`.

**Toca**: `apps/backend/package.json`, `pnpm-lock.yaml`,
`apps/backend/src/plugins/seguridad.ts` y `seguridad.test.ts`,
`apps/backend/src/server/app.ts`, `apps/backend/src/config/env.ts`,
`apps/backend/.env.example`, `apps/backend/README.md`, `infra/README.md`.
