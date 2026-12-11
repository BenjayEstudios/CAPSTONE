# Colas y reintentos (KAN-237)

Cola de trabajos con Redis + BullMQ para que un correo fallido se reintente
solo y, si igual no sale, quede registrado para reintentarlo desde el admin.
**Está apagada por defecto:** sin `REDIS_URL` el backend se comporta igual
que antes de KAN-237.

## Qué cambia con y sin Redis

| | Sin `REDIS_URL` (por defecto) | Con `REDIS_URL` |
|---|---|---|
| Correos del pago (confirmación de compra y aviso a cada proveedor) | Se envían en el momento, dentro del retorno de la pasarela. Si fallan, solo queda en el log | Se encolan y el retorno no espera al SMTP. Cada correo tiene **5 intentos** con backoff exponencial (10 s, 20 s, 40 s, 80 s por defecto). Si agota los 5, queda en `trabajo_fallido` |
| Redis caído con `REDIS_URL` definido | — | El correo se envía directo, como sin Redis. El backend no se cae y vuelve a usar la cola cuando Redis responde |
| `/health-check` | `{ status, timestamp }`, igual que siempre | Agrega `redis: "ok"` o `"caido"`. `status` sigue `"ok"`: si fuera 503, Docker reiniciaría el backend por algo que no le impide funcionar |
| Webhooks a proveedores (KAN-228) | Tabla `proveedor_webhook_entrega` + `job:webhooks` | **Igual.** No pasan por Redis (ver abajo) |

## Qué va por la cola y qué no

**Por la cola:** solo los correos que dispara un pago aprobado (`alPagar` en
`routes/pagos/index.ts`, que usa `app.correoDiferido`). Son los que más
importan y los únicos donde el usuario no está esperando una respuesta del
correo.

**Siguen directos** (`app.servicioCorreo`), con o sin Redis:

- **Correo de prueba** del admin (Plantillas de correo): el admin necesita
  ver en el momento el error del SMTP.
- **Invitación a un usuario**: lleva la **clave temporal** y el admin ve si
  se envió (`correoEnviado`). Encolarla dejaría la clave guardada en Redis
  y, si se agota, en MySQL.
- **Recuperación de clave**: lleva un enlace con token. Mismo motivo; si no
  llega, el usuario pide otro.

## Por qué los webhooks no pasan por Redis

Los webhooks `venta.pagada` a proveedores (KAN-228) **ya tienen reintentos
durables** en MySQL: `proveedor_webhook_entrega` guarda cada entrega con su
estado, número de intento y próximo intento; `job:webhooks` (cada minuto,
desde el planificador o el cron) reintenta con backoff exponencial de 1
minuto a 6 horas hasta 10 intentos, retoma las entregas abandonadas y toma
cada una con un UPDATE condicional para no enviarla dos veces. El proveedor
ve el historial de entregas en su panel.

Moverlos a BullMQ sería **duplicar el mecanismo** sin ganar nada:

- perderían el historial que ve el proveedor, o habría que mantener la
  tabla y la cola sincronizadas;
- los reintentos de webhooks duran horas: en MySQL sobreviven a cualquier
  reinicio y quedan en los respaldos; en Redis dependerían del AOF y de un
  servicio que hoy es opcional;
- funcionarían distinto con y sin Redis, y hoy funcionan igual en todos los
  entornos.

Por eso los agotados de webhooks siguen en `proveedor_webhook_entrega`
(estado `fallida`) y **no** se copian a `trabajo_fallido`. Si algún día
hiciera falta menos latencia que "cada minuto", el camino es que la cola
solo despierte a `entregarWebhook` con el id de la entrega, sin mover el
estado fuera de MySQL.

## Cómo funciona

Puerto `ColaTrabajos` en domain y reglas en
`application/use-cases/cola-trabajos.use-cases.ts` (procesador, `correoEnCola`
y casos de uso del admin); BullMQ e ioredis solo en
`infrastructure/src/colas/`. Workers dentro del proceso del backend, como el
planificador de tareas; se detienen en `preClose`, antes de cerrar MySQL.
Detalle de las decisiones (conexiones, retención, agotados) en
[PAGOS-COURIER-E-INTEGRACIONES.md](../arquitectura/PAGOS-COURIER-E-INTEGRACIONES.md#cola-de-trabajos-kan-237).

## Variables

| Variable | Por defecto | Qué hace |
|---|---|---|
| `REDIS_URL` | vacía | `redis://host:6379` o `rediss://` (TLS). Vacía = sin cola |
| `COLA_INTENTOS` | `5` | Intentos por trabajo, el primero incluido |
| `COLA_BACKOFF_MS` | `10000` | Espera base: después se duplica (10 s, 20 s, 40 s, 80 s) |
| `COLA_CONCURRENCIA` | `2` | Correos en paralelo |
| `COLA_PREFIJO` | `cotizapp` | Prefijo de las claves en Redis |

## Ver y reintentar los fallidos

**Admin-site:** Tareas programadas → sección **Cola de trabajos** (debajo
del historial). Muestra si hay Redis, los conteos de la cola, la memoria
usada y los fallidos por estado, con **Reintentar** y **Descartar**.

**API** (permiso `gestionar_tareas`: leer con `parcial`, actuar con `total`):

```bash
# Estado: modo (redis|memoria), conexión, conteos por cola, memoria y fallidos por estado
curl -s https://cotizapp.duckdns.org/api/cola-trabajos -H "Authorization: Bearer $TOKEN"
# {"modo":"redis","conectada":true,"colas":[{"cola":"correos","esperando":0,"enProceso":0,
#   "reintentando":0,"completados":4,"fallidos":3}],"memoria":{"usadaBytes":2184424,
#   "maximaBytes":67108864},"error":null,"fallidos":{"pendiente":2}}

# Fallidos (estado=pendiente|reencolado|resuelto|descartado, pagina, tamano)
curl -s "https://cotizapp.duckdns.org/api/cola-trabajos/fallidos?estado=pendiente" -H "Authorization: Bearer $TOKEN"

# Reintentar: 202 con Redis (queda "reencolado" y el worker lo deja "resuelto"
# o de vuelta en "pendiente"); 200 sin Redis (se envía en el momento).
curl -s -X POST https://cotizapp.duckdns.org/api/cola-trabajos/fallidos/9/reintentar -H "Authorization: Bearer $TOKEN"

# Descartar (solo un pendiente)
curl -s -X POST https://cotizapp.duckdns.org/api/cola-trabajos/fallidos/9/descartar -H "Authorization: Bearer $TOKEN"
```

Errores:

| Código | HTTP | Cuándo |
|---|---|---|
| `TRABAJO_FALLIDO_NO_ENCONTRADO` | 404 | No existe |
| `TRABAJO_NO_REINTENTABLE` | 409 | Ya resuelto o ya en la cola. Un `reencolado` de más de una hora se da por perdido y se puede reintentar |
| `TRABAJO_NO_DESCARTABLE` | 409 | Solo se descarta un pendiente |
| `TRABAJO_DESCONOCIDO` | 409 | El backend ya no sabe procesar esa cola o trabajo |
| `COLA_NO_DISPONIBLE` | 503 | Redis no aceptó el trabajo. La fila vuelve a su estado |

Reintentar y descartar dejan una fila en Auditoría (entidad
`trabajo_fallido`).

## Activarlo en QA, paso a paso

**No es necesario para la demo del 12-12.** Hacerlo solo con el OK de
Samuel, después de desplegar la versión con la migración `0009`.

1. **Desplegar** la versión con KAN-237. La migración `0009` crea
   `trabajo_fallido`. Hasta aquí no cambia nada: Redis no se levanta y
   `REDIS_URL` va vacía.
2. **Activar** en el droplet. Agregar a `infra/.env`:

   ```bash
   COMPOSE_PROFILES=redis
   REDIS_URL=redis://redis:6379
   ```

3. **Levantar Redis y recrear el backend:**

   ```bash
   cd infra
   docker compose -f docker-compose.prod.yml config --quiet
   docker compose -f docker-compose.prod.yml up -d redis
   docker compose -f docker-compose.prod.yml ps redis      # healthy
   docker compose -f docker-compose.prod.yml up -d --no-build backend
   docker compose -f docker-compose.prod.yml logs --tail 30 backend | grep -i "cola de trabajos"
   # "Cola de trabajos con Redis activa"
   ```

4. **Verificar:**
   - `curl -s https://cotizapp.duckdns.org/api/health-check` debe incluir
     `"redis":"ok"`;
   - en el admin, Tareas programadas → Cola de trabajos dice los conteos y
     la memoria;
   - hacer una compra de prueba: el retorno vuelve igual de rápido y los
     correos aparecen como completados (o en la casilla de
     `MAIL_REDIRIGIR_A`).
5. **Memoria del droplet:** `docker stats --no-stream`. Redis usa unos
   10 MB de RSS en reposo y el compose lo limita a 128 MB
   (`maxmemory 64mb`).

**Volver atrás:** borrar las dos líneas de `infra/.env` (o dejar
`REDIS_URL=` vacía), recrear el backend con `up -d --no-build backend` y
`docker compose -f docker-compose.prod.yml stop redis`. Los fallidos ya
registrados siguen en MySQL y se pueden reintentar sin Redis: se envían en
el momento.

## En local

```bash
docker compose --profile redis up -d redis        # 127.0.0.1:6381
# backend en el host, con base propia (nunca Aiven):
DATABASE_URL=mysql://cotizapp:cotizapp@localhost:3306/<tu_base> REDIS_URL=redis://localhost:6381 \
  COLA_BACKOFF_MS=1000 pnpm --filter @cotizapp/backend dev
```

Para ver un fallido, `MAIL_DRIVER=smtp` con un `SMTP_HOST` que no responda
(por ejemplo `SMTP_HOST=127.0.0.1 SMTP_PORT=2 SMTP_FROM=demo@cotizapp.test`):
cada correo hace 5 intentos y queda en `trabajo_fallido`.

Pruebas del adaptador contra un Redis real (no corren en CI):

```bash
REDIS_URL_PRUEBA=redis://localhost:6381 pnpm --filter @cotizapp/infrastructure exec vitest run src/colas
```

## Límites conocidos

- **Un solo backend:** los workers corren en el mismo proceso. Con varias
  copias del backend también funciona: BullMQ reparte los trabajos y no los
  duplica.
- **Si el proceso muere a mitad de un intento,** BullMQ retoma el trabajo
  como "stalled". Si eso pasa en el último intento, el fallo puede no
  quedar en `trabajo_fallido`; sí queda en los fallidos de Redis, que
  conservan hasta 200.
- **Un correo puede salir dos veces** si el SMTP lo aceptó pero la
  respuesta no llegó (timeout). Es el comportamiento normal de "al menos
  una vez".
- **Con `noeviction` y la memoria llena,** Redis rechaza trabajos nuevos y
  el correo sale directo. Con la retención acotada no debería pasar:
  observado, unos 2 MB con decenas de trabajos.
