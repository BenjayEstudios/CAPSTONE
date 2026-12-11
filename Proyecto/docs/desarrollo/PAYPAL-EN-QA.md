# Activar PayPal en QA (KAN-233)

Paso a paso para que el comprador de QA pueda elegir entre **Webpay Plus** y
**PayPal** en el checkout (ecommerce y app). Sin hacer nada, QA sigue solo con
Webpay en integración, como hasta ahora. Resumen en
[DEMO-12-12.md](DEMO-12-12.md#paypal-en-qa-kan-233).

## Requisitos

- El código de KAN-233 desplegado en QA (backend, ecommerce y el
  `infra/docker-compose.prod.yml` que pasa las variables nuevas).
- Una cuenta de PayPal Developer (gratis). No se crea nada pagado.

## 1. Credenciales del sandbox de PayPal

1. Entrar a <https://developer.paypal.com/dashboard/> con la cuenta de
   PayPal.
2. **Apps & Credentials**, pestaña **Sandbox** (no *Live*).
3. Usar la *Default Application* o **Create App** (tipo *Merchant*, API REST).
4. Copiar **Client ID** y **Secret** (botón *Show* bajo *Secret key 1*).
   Son secretos: van solo en `infra/.env` del droplet, nunca en git, en el
   chat ni en capturas.

No hace falta configurar URLs de retorno en el dashboard: el backend las
manda en cada orden (`PUBLIC_BASE_URL + /pagos/paypal/retorno`).

## 2. Cuenta de comprador sandbox

En **Testing Tools → Sandbox Accounts** PayPal crea dos cuentas por defecto:
una *Business* (la que recibe) y una *Personal*
(`sb-…@personal.example.com`, la del comprador). En la *Personal*, menú
**⋮ → View/Edit account** muestra la clave. Con esa cuenta se aprueba el
pago en la página de PayPal durante la demo. Tiene saldo ficticio en USD.

## 3. Variables en `infra/.env` del droplet

```bash
PASARELAS=webpay,paypal        # la primera es la por defecto
PAYPAL_ENTORNO=sandbox
PAYPAL_CLIENT_ID=<Client ID del paso 1>
PAYPAL_CLIENT_SECRET=<Secret del paso 1>
# PAYPAL_CLP_POR_USD=950       # opcional: pesos por dólar (PayPal cobra en USD)
```

**Ojo:** con `paypal` en `PASARELAS` y sin las dos credenciales, el backend
**no arranca** (lo valida `apps/backend/src/config/env.ts`). Revisar que
ambas estén antes de recrear el contenedor.

Para que PayPal sea la preseleccionada, invertir el orden:
`PASARELAS=paypal,webpay`.

## 4. Aplicar y verificar

```bash
# En Proyecto/infra del droplet (la carpeta de los deploys y de infra/.env):
docker compose -f docker-compose.prod.yml up -d --no-build backend
docker compose -f docker-compose.prod.yml ps backend      # healthy
curl -s https://cotizapp.duckdns.org/api/pagos/metodos
# {"metodos":[{"codigo":"webpay","nombre":"Webpay Plus"},{"codigo":"paypal","nombre":"PayPal"}],"porDefecto":"webpay"}
```

Después, una compra de prueba con `compras@elfogon.test`:

1. En el paso 3 del checkout aparece "¿Dónde pagas con tu tarjeta?". Elegir
   **PayPal** y pagar.
2. En PayPal, entrar con la cuenta *Personal* del paso 2 y aprobar.
3. Vuelve a `/checkout/resultado` con el pago aprobado, y el pedido muestra
   "Tarjeta (PayPal)".

## Volver atrás

Borrar (o comentar) la línea `PASARELAS` de `infra/.env` y repetir
`docker compose -f docker-compose.prod.yml up -d --no-build backend`: queda
solo Webpay.

## App móvil

La app nueva (rama con KAN-233) muestra el mismo selector. El APK de la demo
generado antes de KAN-233 no lo tiene: sigue pagando con la pasarela por
defecto (la primera de `PASARELAS`), así que con `webpay,paypal` sigue
funcionando igual que hoy.
