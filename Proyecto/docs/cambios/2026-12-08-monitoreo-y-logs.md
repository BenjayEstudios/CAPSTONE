# Monitoreo y logs

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** KAN-163

**Qué cambió**

- **Rotación de logs** en `infra/docker-compose.prod.yml`: un ancla
  `x-logging` (`json-file`, `max-size: 10m`, `max-file: 3`) en los cuatro
  servicios. Antes los logs de Docker crecían sin tope en el disco de 25 GB.
- **Backend en JSON en producción** (`apps/backend/src/lib/logger.ts`):
  - Fastify tenía `logger: false`. Ahora `opcionesLoggerFastify(env)` activa
    pino cuando el formato es `json`: una línea por request (entrada y
    respuesta con tiempo), URL sin query string (el retorno de Webpay trae
    `token_ws`) y nivel `LOG_LEVEL` (default `info`).
  - El logger propio escribe una línea JSON por evento, serializa los
    `Error` y respeta `LOG_LEVEL`.
  - `LOG_FORMAT` y `LOG_LEVEL` ya estaban en `.env.example` y el código no
    las leía; ahora las lee `env.ts`. Sin `LOG_FORMAT`, el formato es `json`
    con `NODE_ENV=production` y `pretty` en el resto, así que desarrollo y
    tests quedan como antes, sin ruido.
  - `GET /health-check` va con `logLevel: "warn"`: lo consulta el
    healthcheck de Docker cada 10 s.
  - El compose de prod pasa `LOG_LEVEL`.
- **`infra/deploy/vigilar.sh`** (cron cada 5 min):
  - revisa el health-check por el dominio público, los contenedores del
    stack (corriendo y no `unhealthy`), disco, RAM, swap, días del
    certificado HTTPS y reinicio pendiente;
  - aviso por webhook (Slack, Discord, Google Chat o ntfy.sh), **apagado**
    por defecto. Solo avisa cuando cambia el estado y lo repite cada 6 h. La
    URL del webhook no aparece en el `ps`;
  - prueba del aviso con `--probar-aviso`.
- `crontab.ejemplo` suma `vigilar.sh` y la corrida mensual de
  `db:particiones` dentro del backend. Esto deja lista la opción "cron en el
  droplet" de la decisión abierta 8, que sigue abierta hasta que se instale.
- Monitor externo gratuito documentado (UptimeRobot, Better Stack;
  Healthchecks.io como latido del respaldo), sin crear cuentas.
- `docs/arquitectura/ARQUITECTURA.md`: logs, cabeceras de seguridad y
  operación del droplet (respaldos, hardening, vigilancia).

**Por qué**: no había forma de enterarse de una caída sin entrar al droplet,
los logs no tenían tope ni formato, y el backend no logueaba requests.

**Verificación**

- `src/lib/logger.test.ts`:
  - formato por ambiente y validación de `LOG_LEVEL`;
  - Fastify apagado fuera de producción;
  - en producción, JSON nivel 30 con `responseTime`, sin query string, sin
    el token y sin log del health-check;
  - el logger propio en JSON con `Error` serializado.
- `docker compose -f infra/docker-compose.prod.yml config` con un `.env` de
  prueba: `logging` en los cuatro servicios y solo `nginx` con puertos.
- `vigilar.sh` en local, con un health-check, un webhook y un servidor TLS
  falsos (certificado de 5 días): chequeos OK y MAL, avisos JSON y de texto,
  sin repetir si el estado no cambia, con repetición tras las horas
  configuradas y aviso de recuperación.

**Toca**: `apps/backend/src/lib/logger.ts` y `logger.test.ts`,
`apps/backend/src/config/env.ts`, `apps/backend/src/server/app.ts`,
`apps/backend/src/routes/health-check/index.ts`,
`apps/backend/.env.example`, `apps/backend/README.md`,
`infra/docker-compose.prod.yml`, `infra/.env.example`,
`infra/deploy/vigilar.sh` (nuevo), `infra/deploy/crontab.ejemplo`,
`infra/deploy/README.md`, `infra/README.md`,
`docs/arquitectura/ARQUITECTURA.md`,
`docs/decisiones/DECISIONES-ABIERTAS.md`.
