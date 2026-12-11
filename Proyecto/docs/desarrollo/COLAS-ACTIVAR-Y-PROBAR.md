# Cola de trabajos: activarla, volver atrás y probar (KAN-237)

Qué hace la cola y por qué, en [COLAS-Y-REINTENTOS.md](COLAS-Y-REINTENTOS.md).

## Activarla en QA, paso a paso

**No hace falta para la demo del 12-12.** Hacerlo solo con el OK de
Samuel, después de desplegar la versión con la migración `0009`.

1. **Desplegar** la versión con KAN-237. La migración `0009` crea
   `trabajo_fallido`. Hasta aquí no cambia nada: Redis no se levanta,
   `REDIS_URL` va vacía y los webhooks siguen con `job:webhooks`.
2. **Activar** en el droplet. Agregar a `infra/.env` (con el contenedor; para
   Redis Cloud ver la sección de COLAS-Y-REINTENTOS.md):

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
   docker compose -f docker-compose.prod.yml logs --tail 30 backend | grep -i "redis"
   # "Cola de trabajos con Redis activa" y ningún "Redis tiene maxmemory-policy=..."
   ```

4. **Verificar:**
   - `curl -s https://cotizapp.duckdns.org/api/health-check` debe incluir
     `"redis":"ok"`;
   - en el admin, Tareas programadas → Cola de trabajos muestra las colas
     `correos` y `webhooks` con sus conteos, y la memoria;
   - hacer una compra de prueba: el retorno vuelve igual de rápido, los
     correos aparecen como completados y, si el proveedor tiene webhook,
     la cola `webhooks` suma un completado y la entrega queda `entregada`
     en el panel del proveedor.
5. **`job:webhooks`** puede seguir en el crontab o en el planificador: con
   Redis solo toma las huérfanas. Su resumen en el historial de tareas dice
   "entregas huérfanas procesadas".
6. **Memoria del droplet:** `docker stats --no-stream`. Redis usa unos
   9 MB de RSS en reposo y el compose lo limita a 128 MB
   (`maxmemory 64mb`).

**Volver atrás:**

1. Borrar las dos líneas de `infra/.env` (o dejar `REDIS_URL=` vacía).
2. Recrear el backend con `up -d --no-build backend`.
3. `docker compose -f docker-compose.prod.yml stop redis`.

Los correos fallidos ya registrados siguen en MySQL y se pueden reintentar
sin Redis: se envían en el momento. Los webhooks pendientes también siguen
en su tabla, y `job:webhooks` vuelve a tomarlos todos en el minuto
siguiente.

## En local

```bash
docker compose --profile redis up -d redis        # 127.0.0.1:6381
# backend en el host, con base propia (nunca Aiven):
DATABASE_URL=mysql://cotizapp:cotizapp@localhost:3306/<tu_base> REDIS_URL=redis://localhost:6381 \
  COLA_BACKOFF_MS=1000 WEBHOOK_PERMITIR_RED_LOCAL=true pnpm --filter @cotizapp/backend dev
```

- **Correo fallido:** `MAIL_DRIVER=smtp` con un `SMTP_HOST` que no responda
  (por ejemplo `SMTP_HOST=127.0.0.1 SMTP_PORT=2 SMTP_FROM=demo@cotizapp.test`).
  Cada correo hace 5 intentos y queda en `trabajo_fallido`.
- **Webhook que falla y después llega:**
  1. Configurar el webhook de Los Andes en su panel (Integraciones) a un
     receptor local que responda 500 las dos primeras veces.
  2. Comprar un producto de Los Andes.

  El receptor recibe el intento 1 al pagar, el 2 un minuto después y el 3
  dos minutos después, cuando responde 200. Así se probó el 2026-12-11:
  intentos a las 13:22:43, 13:23:45 y 13:25:46, los tres con firma válida,
  y la entrega quedó `entregada` con 3 intentos.

## Pruebas del adaptador contra Redis real

No corren en CI. Con un Redis local:

```bash
REDIS_URL_PRUEBA=redis://localhost:6381 pnpm --filter @cotizapp/infrastructure exec vitest run src/colas
```

**Con TLS** (`rediss://`), con un Redis con certificado de una CA propia:

```bash
NODE_EXTRA_CA_CERTS=/ruta/ca.crt REDIS_TLS_URL_PRUEBA=rediss://localhost:6392 \
  pnpm --filter @cotizapp/infrastructure exec vitest run src/colas
```

Para levantar ese Redis con TLS:

```bash
redis-server --port 0 --tls-port 6380 --tls-cert-file redis.crt \
  --tls-key-file redis.key --tls-ca-cert-file ca.crt --tls-auth-clients no
```

Sin `NODE_EXTRA_CA_CERTS` la conexión se rechaza por el certificado (se
comprobó), y el backend sigue funcionando sin cola.
