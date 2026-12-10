# HTTPS activo en QA

**Fecha:** 2026-11-21 · **Épica:** KAN-88 · **Ticket:** KAN-159

QA pasó de `http://167.71.17.12.nip.io` a **`https://cotizapp.duckdns.org`**
(ecommerce) y **`https://admin.cotizapp.duckdns.org`** (admin), con la API en
`https://cotizapp.duckdns.org/api`.

**Qué se hizo** (con el código de
[HTTPS con Let's Encrypt](2026-11-21-https-con-lets-encrypt.md), desplegado
en `4a790ff`):

1. DuckDNS: subdominio `cotizapp` en la cuenta de Samuel (login con GitHub),
   registro A → `167.71.17.12`. `admin.cotizapp.duckdns.org` resuelve solo.
2. Droplet, como `deploy`: respaldo de `infra/.env`
   (`.env.antes-https-2026-11-21-1145`), `APP_DOMAIN`/`ADMIN_DOMAIN` a
   DuckDNS, `up -d` en HTTP.
3. `deploy/certificado.sh --prueba` (staging) OK, luego el real: un
   certificado de Let's Encrypt para los dos nombres, vence 2027-02-19.
   `LETSENCRYPT_EMAIL` quedó vacío (sin avisos por correo).
4. `PUBLIC_SCHEME=https` y `up -d`: Nginx en 443 y el backend con URL
   `https://` (CORS, uploads, Webpay, links del admin).

**Verificado desde fuera**: HTTP/2 200 con certificado válido en ecommerce
y admin; `robots.txt` del admin; `/api/health-check` y `/api/categorias`
200; `http://` → `301` a `https://` conservando ruta y query; el
certificado (emisor Let's Encrypt) cubre los dos nombres. `certbot renew
--dry-run` dentro del contenedor: renovación simulada OK.

**Consecuencias**: la URL nip.io ya no sirve (redirige a HTTPS y el
certificado no la cubre). La app móvil apunta a
`API_URL=https://cotizapp.duckdns.org/api`. Ningún producto de QA guardaba URL
de imagen, así que no hubo URL rotas.

**Toca**: solo el droplet (`infra/.env`, volumen `cotizapp-letsencrypt`) y la
documentación: `infra/deploy/README.md`, `infra/README.md`,
`docs/epicas/EPICA-KAN-88-plataforma.md`.
