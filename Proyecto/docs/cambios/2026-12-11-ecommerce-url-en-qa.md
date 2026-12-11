# Retorno de pago en QA: `ECOMMERCE_URL` en el compose y ruta `/pagos/` en Nginx

**Fecha:** 2026-12-11 · **Épica:** KAN-88 · **Ticket:** KAN-225 (y KAN-148,
KAN-159)

## Qué estaba mal

En QA, después de pagar con Webpay en la web, el comprador no volvía al
ecommerce. Eran dos fallas encadenadas, las dos de configuración de
producción:

1. **El backend redirigía a localhost.** El retorno
   (`apps/backend/src/routes/pagos/index.ts`) redirige a `ECOMMERCE_URL` +
   `/checkout/resultado` o `/carro`. `ECOMMERCE_URL` vale por defecto
   `http://localhost:4200` (`apps/backend/src/config/env.ts`) y
   `infra/docker-compose.prod.yml` no la definía. Verificado el 2026-12-10
   con un GET sin token (no toca la base):

   ```
   curl -sI https://cotizapp.duckdns.org/api/pagos/webpay/retorno
   → 303, Location: http://localhost:4200/carro?pago=anulado
   ```

   La misma variable arma el enlace de recuperación de clave
   (`routes/auth/recuperacion.ts`) y el enlace al panel en el aviso de venta
   al proveedor (`routes/pagos/index.ts`), que también apuntaban a localhost.

2. **El retorno de Webpay ni siquiera llegaba al backend.** El backend arma la
   `return_url` que recibe Transbank (y PayPal) con `PUBLIC_BASE_URL` +
   `/pagos/webpay/retorno`, **sin `/api`**. En el droplet eso es
   `https://cotizapp.duckdns.org/pagos/webpay/retorno`, que Nginx entregaba al
   SPA del ecommerce. Verificado el 2026-12-10, también sin token:

   ```
   GET  https://cotizapp.duckdns.org/pagos/webpay/retorno  → 200 text/html (index.html)
   POST https://cotizapp.duckdns.org/pagos/webpay/retorno  → 405
   ```

   El compose definía `PAGOS_RETORNO_BASE_URL=<esquema>://APP_DOMAIN/api`
   para esto, pero **el backend nunca la leyó** (no está en `env.ts`). Y
   `PUBLIC_BASE_URL` no puede llevar `/api`, porque también arma las URL de
   `/uploads/`, que sirve Nginx.

Con solo la primera corrección el pago seguía sin confirmarse: el navegador
caía en la portada y la orden quedaba en `pendiente_pago`.

## Qué cambió

- **`infra/docker-compose.prod.yml`:** `ECOMMERCE_URL:
  ${PUBLIC_SCHEME:-http}://${APP_DOMAIN}` en el backend, con el mismo estilo
  que las demás URL. Al comentario de `PAGOS_RETORNO_BASE_URL` se le agregó
  que hoy el backend no la lee.
  - `ADMIN_SITE_URL` y `CORS_ORIGIN` ya estaban definidas, con
    `ADMIN_DOMAIN` y los dos dominios. No hay otra URL pública en `env.ts`.
  - `CORS_ORIGIN` no hace falta para los frontends, porque llaman a `/api` en
    su mismo origen. Se deja como estaba: sin ella, el default del backend
    serían los orígenes de localhost.
  - No se tocaron `MAIL_*`, `SMTP_*`, `PASARELA` ni `PAYPAL_*`. Siguen el
    correo por consola y Webpay de integración.
- **`infra/nginx/snippets/sitio-ecommerce.conf`:** `location ^~ /pagos/`
  hacia el backend, solo en el dominio del ecommerce. La ruta pasa tal cual
  (`/pagos/webpay/retorno`), sin quitar prefijo como en `/api/`. Ninguna
  ruta de Angular empieza con `/pagos/`. Las rutas `/pagos/*` del backend ya
  eran públicas por `/api/pagos/*`, así que no se expone nada nuevo.
- **`infra/deploy/desplegar.sh`:** después del health-check, un **humo del
  retorno de pago**, de solo lectura.
  - Hace `GET /pagos/webpay/retorno` y `GET /api/pagos/webpay/retorno` sin
    token: el backend responde `pago=anulado` sin escribir en la base.
  - Exige un 303 a `<PUBLIC_SCHEME>://<APP_DOMAIN>/...`, con el esquema y el
    dominio leídos del contenedor de Nginx. Eso descarta localhost y además
    detecta que `/pagos/` no llegue al backend.
  - Si falla, **sale con 1, pero el stack ya quedó arriba**: el deploy queda
    en rojo para avisar y no se revierte nada.
- **Docs de infra al día:**
  - `docs/arquitectura/ARQUITECTURA.md`: Nginx sirve los dos frontends con
    HTTPS; el deploy está activo, no apagado.
  - `infra/README.md`: KAN-159 sale de "Pendiente"; pasos del deploy con el
    humo.
  - `infra/deploy/README.md` e `infra/.env.example`: DuckDNS en vez de
    nip.io.
  - `.github/workflows/deploy-dev.yml`: se quitó el TODO de KAN-159, ya
    resuelto.
  - `docker-compose.override.yml`: el comentario decía "No commitear", pero
    el archivo está versionado.

## Cómo se verificó

- **Compose:** `docker compose -f infra/docker-compose.prod.yml --env-file
  <copia de .env.example con APP_DOMAIN=cotizapp.duckdns.org,
  PUBLIC_SCHEME=https y secretos de prueba> config` resuelve:
  - `ECOMMERCE_URL: https://cotizapp.duckdns.org`
  - `ADMIN_SITE_URL: https://admin.cotizapp.duckdns.org`
  - `CORS_ORIGIN: https://cotizapp.duckdns.org,https://admin.cotizapp.duckdns.org`
- **Nginx:**
  - Las plantillas `http` y `https`, renderizadas con envsubst y los snippets
    del repo, pasan `nginx -t` en `nginx:1.30-alpine`, la HTTPS con un
    certificado autofirmado.
  - En la de HTTP, con un backend falso que devuelve la ruta pedida:
    - `/pagos/webpay/retorno` (GET y POST) y `/pagos/paypal/retorno?token=x`
      llegan al backend con la ruta intacta;
    - `/api/pagos/webpay/retorno` llega como `/pagos/webpay/retorno`;
    - `/carro` y `/checkout/resultado` siguen en el SPA.
- **Humo de `desplegar.sh`:**
  - `bash -n` sin errores.
  - Contra QA tal como está hoy, solo con GET, falla con salida 1 y detecta
    las dos fallas: `200` sin redirección en `/pagos/...` y `303` a
    `http://localhost:4200/...` en `/api/...`.
  - Contra Nginx local en HTTPS, con un backend falso que redirige a
    `https://cotizapp.duckdns.org/carro?pago=anulado`, pasa con salida 0.
- **No se tocó el droplet.** El arreglo llega a QA con el próximo deploy, que
  reconstruye las imágenes de backend y Nginx.

## Pendiente

- **Backend (opcional, fuera de infra):** leer `PAGOS_RETORNO_BASE_URL` en
  `env.ts` y usarla para la `return_url`, o quitarla del compose. Con la ruta
  `/pagos/` de Nginx ya no hace falta para que funcione.
- **Después del deploy:** verificar el retorno en QA. Está en el checklist de
  [DEMO-12-12.md](../desarrollo/DEMO-12-12.md#checklist-de-verificación-previa-en-qa).

## Archivos

- `Proyecto/infra/docker-compose.prod.yml`
- `Proyecto/infra/nginx/snippets/sitio-ecommerce.conf`
- `Proyecto/infra/deploy/desplegar.sh`
- `Proyecto/infra/README.md`, `Proyecto/infra/deploy/README.md`,
  `Proyecto/infra/.env.example`
- `Proyecto/docs/arquitectura/ARQUITECTURA.md`
- `.github/workflows/deploy-dev.yml`
- `Proyecto/docker-compose.override.yml` (solo el comentario)
- `Proyecto/docs/desarrollo/DEMO-12-12.md`
- `Proyecto/docs/cambios/README.md` y esta entrada
