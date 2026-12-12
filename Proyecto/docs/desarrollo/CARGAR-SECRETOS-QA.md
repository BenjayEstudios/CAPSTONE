# Cargar los secretos de QA

`infra/deploy/cargar-secretos.sh` deja en `infra/.env` del droplet las
credenciales de las funciones del 11-12. Lo corre **Samuel en el droplet**, de
modo que las claves van de la consola del proveedor a ese archivo sin pasar
por el chat, el repo ni ningún agente.

## Cuándo

**Después** del deploy del PR #36. Antes, el script se detiene solo: el compose
del droplet todavía no pasa esas variables al backend. La sección de Redis
solo tiene efecto con la versión que incluye KAN-237.

## Cómo

```bash
ssh deploy@167.71.17.12
cd /opt/cotizapp/Proyecto/infra && ./deploy/cargar-secretos.sh
```

Pregunta sección por sección; si respondes `N` o das Enter, la salta:

| Sección | Qué deja | De dónde sale |
|---|---|---|
| Correo (KAN-234) | `MAIL_DRIVER=smtp`, Brevo por el **2525** (el 587 y el 465 están bloqueados en el droplet), `SMTP_*`, `MAIL_REDIRIGIR_A` (una o varias casillas separadas por coma, hasta 5; Enter = el remitente; `-` = vacía, cada correo a su destinatario real) | Brevo → *SMTP & API* → *SMTP*: login y *Generate a new SMTP key*. El remitente tiene que estar verificado en *Senders*. Ver [CORREO.md](CORREO.md) |
| PayPal (KAN-233) | `PASARELAS=webpay,paypal`, `PAYPAL_*` en sandbox | developer.paypal.com → *Apps & Credentials* (Sandbox). Ver [PAYPAL-EN-QA.md](PAYPAL-EN-QA.md) |
| IA (KAN-236) | `ANTHROPIC_API_KEY` | console.anthropic.com → *API Keys*, con un límite de gasto bajo. Ver [IA-LISTA-DE-PRECIOS.md](IA-LISTA-DE-PRECIOS.md) |
| Redis (KAN-237) | a) contenedor: `COMPOSE_PROFILES=redis` + `REDIS_URL=redis://redis:6379`; b) gestionado: la URL `rediss://…` | Ver [COLAS-Y-REINTENTOS.md](COLAS-Y-REINTENTOS.md) |
| Aviso de vigilancia | `VIGILAR_WEBHOOK_URL` (hoy vacía: `vigilar.sh` revisa, pero no avisa a nadie) | Un webhook de Discord o Slack, o un tema de ntfy. Probar con `./deploy/vigilar.sh --probar-aviso` |
| Nómina de liquidaciones (KAN-259, 2026-12-12) | `LIQUIDACIONES_CORREO_BANCO`: una o varias casillas (hasta 5, separadas por coma) que reciben el Excel de cada corrida de liquidaciones (tarea semanal y depósitos anticipados). Opcional: vacía (o `-`) = no se envía y el Excel se baja desde el admin (**Liquidaciones › Nóminas de pago**). El script rechaza una lista inválida, porque el backend no arranca con ella | La casilla de quien paga a los proveedores (en QA, una del equipo). Ver [la entrada del 12-12](../cambios/2026-12-12-documentos-y-liquidaciones-anticipadas.md) |
| Planificador (KAN-235) | `SCHEDULER_ENABLED=true` y, solo si se recrea el backend en la misma corrida, quita del crontab las líneas de los jobs | Ver [TAREAS-PROGRAMADAS.md](TAREAS-PROGRAMADAS.md) |

Lo que hace siempre:

- **Las claves se leen sin eco** y nunca se imprimen.
- **Respalda el `.env` antes de tocarlo:** copia `.env.antes-AAAAMMDD-HHMMSS`, con permisos 600.
- **Escribe los valores literales.** Si un valor tiene `$`, comillas, `#` o
  espacios, lo escribe entre comillas simples, para que Docker Compose no lo
  interprete. No acepta valores con comilla simple.
- **Valida el compose** con `docker compose config --quiet`.
- **Recrea el backend si se lo pides:** también levanta Redis si eligiste el
  contenedor y muestra el health-check.

### Variables que no van en `infra/.env`

`ADMIN_SITE_URL` (enlaces al admin-site en los correos: invitaciones y
recuperación de contraseña de usuarios internos) y `ECOMMERCE_URL` (retorno
de Webpay/PayPal y enlaces de recuperación de contraseña y del panel del
proveedor) **no se cargan con este script**: el `docker-compose.prod.yml` las
arma con `PUBLIC_SCHEME`, `ADMIN_DOMAIN` y `APP_DOMAIN`, que ya están en
`infra/.env`. En QA quedan `https://admin.cotizapp.duckdns.org` y
`https://cotizapp.duckdns.org`. Desde el 12-12 la recuperación de contraseña
depende de ellas: si un enlace de un correo apunta a `localhost`, revisar esas
tres variables del `.env` del droplet.

## Guardar una vez y sincronizar (local y QA)

Para no pegar las claves dos veces, `infra/deploy/guardar-secretos-local.sh`
se corre **en el PC de Samuel**:

```bash
cd Proyecto && ./infra/deploy/guardar-secretos-local.sh
```

Pide Brevo, PayPal, Anthropic y, desde el 12-12, el correo de la nómina de liquidaciones (`LIQUIDACIONES_CORREO_BANCO`), sin mostrar las claves, y las deja en dos
lugares:

- `~/.config/cotizapp/secretos-qa.env`: la copia maestra, con permisos 600 y
  fuera del repo;
- `apps/backend/.env`: el desarrollo local. Antes de tocarlo, lo respalda en
  `.env.antes-…`.

Después del deploy del PR #36, este comando copia la maestra al droplet y corre
`cargar-secretos.sh --desde`, que toma esas variables y pregunta solo lo propio
de QA (Redis, aviso de vigilancia y planificador):

```bash
./infra/deploy/guardar-secretos-local.sh --subir
```

El archivo temporal en el droplet se borra al terminar.

## Varias casillas en `MAIL_REDIRIGIR_A`

Para que los correos lleguen a los 3 integrantes, en la pregunta de
`MAIL_REDIRIGIR_A` se escriben las casillas separadas por coma:

```text
MAIL_REDIRIGIR_A: casillas que reciben TODOS los correos en QA, ...: samuel@x.cl, sebastian@y.cl, benjamin@z.cl
```

El script lo escribe entre comillas simples porque lleva espacios
(`MAIL_REDIRIGIR_A='samuel@x.cl, sebastian@y.cl, benjamin@z.cl'`) y Docker
Compose lo pasa literal al backend. `--desde` (la copia maestra) conserva el
valor igual. Para cambiar solo esta variable sin volver a pegar las claves de
Brevo, editar `infra/.env` a mano con esa línea y recrear el backend. Detalle
en [CORREO.md](CORREO.md#varias-casillas-el-equipo-completo).

## Después

- **Correo:** en el admin, *Plantillas de correo* → *Enviar prueba*. Si llega a
  Spam, márcalo como "No es spam". Un remitente `@gmail.com` enviado por
  Brevo no pasa DMARC.
- **PayPal:** el checkout web y la app muestran el selector de pasarela.
- **IA:** en el panel del proveedor, *Mis productos* → *Cargar lista con IA*, con
  `cotizapp-demo/lista-precios-ejemplo.png`.
- **Planificador:** en el admin, *Tareas programadas*; `webhooks` aparece en el
  historial cada minuto.

## Volver atrás

```bash
cd /opt/cotizapp/Proyecto/infra
cp .env.antes-AAAAMMDD-HHMMSS .env
docker compose -f docker-compose.prod.yml up -d --no-build backend
crontab ~/crontab.antes-kan235   # solo si se había activado el planificador
```
