# Script para cargar los secretos de QA

- **Fecha:** 2026-12-11
- **Épica:** KAN-88
- **Tickets:** KAN-233, KAN-234, KAN-235, KAN-236, KAN-237

## Qué cambió

Nuevo `infra/deploy/cargar-secretos.sh`, que se corre a mano en el droplet. Carga en `infra/.env`:

- el correo: Brevo por el 2525;
- PayPal sandbox;
- la clave de Anthropic;
- Redis;
- el webhook de aviso de `vigilar.sh`;
- el planificador.

Además lee las claves sin eco, respalda el `.env`, escribe los valores de forma literal para Compose, valida el compose, recrea el backend y, al activar el planificador, quita los jobs del crontab. Guía en `docs/desarrollo/CARGAR-SECRETOS-QA.md`.

## Por qué

Las funciones del 11-12 necesitan credenciales de terceros. Editar el `.env` a mano tenía tres riesgos:

- **Claves rotas:** un `$` en una clave termina interpolado por Compose.
- **Planificador mal activado:** se olvidan las líneas del crontab o se quitan antes de que corra el planificador.
- **Secretos expuestos:** las claves pasan por el chat o quedan en la pantalla.

El script resuelve los tres, y las claves van directo del proveedor al droplet.

Al revisar `vigilar.sh` apareció un hallazgo: en QA, `VIGILAR_WEBHOOK_URL` está vacía. La vigilancia revisa cada 5 minutos, pero no avisa a nadie. El script incluye esa sección.

Se probó con un `.env` y un compose de prueba:

- una clave con `$1`, comillas, `#`, espacio y `\` queda literal según `docker compose config`;
- sin el compose nuevo, el script se detiene;
- el crontab no se toca si no se recrea el backend.

## Archivos

- `infra/deploy/cargar-secretos.sh` (nuevo)
- `infra/deploy/README.md`
- `docs/desarrollo/CARGAR-SECRETOS-QA.md` (nuevo)
- `docs/desarrollo/README.md`
- `docs/cambios/README.md`
