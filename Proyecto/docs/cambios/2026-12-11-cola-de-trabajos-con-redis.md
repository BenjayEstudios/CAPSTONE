# Cola de trabajos con Redis para los correos (KAN-237)

**Fecha:** 2026-12-11 · **Épica:** KAN-88 · **Ticket:** KAN-237 · **Rama:**
`kan-redis-colas` (desde `dev-smy` 730640b, con KAN-233 a KAN-236)

## Qué cambió

- **Cola de trabajos con Redis + BullMQ**, detrás de `REDIS_URL`. Sin esa
  variable (el valor por defecto en local, en el CI y en el compose de
  producción) todo funciona exactamente como antes.
- **Correos del pago por la cola.** Con `REDIS_URL`, la confirmación de
  compra y el aviso a cada proveedor (`alPagar`) se encolan:
  - el retorno de la pasarela ya no espera al SMTP;
  - cada correo tiene 5 intentos con backoff exponencial (`COLA_INTENTOS`,
    `COLA_BACKOFF_MS`, por defecto 10 s, 20 s, 40 s y 80 s);
  - si Redis no acepta el trabajo, el correo se envía directo, como antes.
- **Tabla `trabajo_fallido`** (migración `0009`): los trabajos que agotan
  sus intentos, con sus datos exactos. Un reintento que vuelve a fallar
  actualiza la misma fila.
- **Endpoints de admin** (permiso `gestionar_tareas`, el de Tareas
  programadas):
  - `GET /cola-trabajos`
  - `GET /cola-trabajos/fallidos`
  - `POST /cola-trabajos/fallidos/:id/reintentar`
  - `POST /cola-trabajos/fallidos/:id/descartar`
- **Admin-site:** sección **Cola de trabajos** en Tareas programadas.
  Muestra el estado de Redis, los conteos, la memoria y los fallidos, con
  Reintentar y Descartar.
- **`/health-check`** agrega `redis: "ok" | "caido"` solo con `REDIS_URL`.
  `status` sigue `"ok"` aunque Redis caiga.
- **Compose:** servicio `redis:7-alpine` en producción y en desarrollo,
  detrás del perfil `redis`:
  - sin puerto publicado en producción;
  - `maxmemory 64mb`, `noeviction` y `appendonly`;
  - healthcheck y `mem_limit 128m`.

  El backend recibe `REDIS_URL` vacía por defecto. El deploy no cambia
  hasta poner `COMPOSE_PROFILES=redis` y `REDIS_URL=redis://redis:6379` en
  `infra/.env`.

## Por qué

Hasta ahora un correo que fallaba (SMTP caído, puerto bloqueado,
credenciales vencidas) solo quedaba en el log: nadie se enteraba y no había
cómo reenviarlo. Además, el retorno del pago esperaba al SMTP. El patrón es
el del motor de cmv-reguard: ioredis con reconexión y `on('error')`, BullMQ
con `attempts: 5` y backoff exponencial, retención acotada en Redis y los
agotados en una tabla con reproceso.

**Apagado por defecto** porque la presentación es el 12-12: activarlo es una
decisión de operación, no del deploy.

**Los webhooks a proveedores (KAN-228) no se movieron a Redis.** Ya tienen
reintentos durables en `proveedor_webhook_entrega` + `job:webhooks` (10
intentos, backoff de 1 min a 6 h, toma exclusiva, historial visible para el
proveedor). Moverlos duplicaría el mecanismo y los haría depender de un
servicio opcional. Detalle en
[COLAS-Y-REINTENTOS.md](../desarrollo/COLAS-Y-REINTENTOS.md#por-qué-los-webhooks-no-pasan-por-redis).

**La invitación, la recuperación de clave y el correo de prueba siguen
directos.** Las dos primeras llevan credenciales (clave temporal, enlace con
token) que no deben quedar en Redis ni en MySQL. El correo de prueba tiene
que mostrar el error del SMTP en el momento.

## Comportamiento del pago

Sin `REDIS_URL`, el checkout, los pagos y las liquidaciones **no cambian**.
Con `REDIS_URL`, solo cambia cuándo salen los correos de `alPagar`: se
encolan en vez de enviarse dentro del retorno. El resultado del pago, el
DTE, el webhook y el inventario no cambian.

## Cómo se probó

- Tests:
  - lint y `check-types` de todo el monorepo;
  - domain (7), application (522), infrastructure (218 contra una base
    local propia sembrada; 2 saltadas sin Redis), backend (228) y
    admin-site (205).
  - Nuevos: el procesador y los casos de uso, los dos adaptadores (el de
    BullMQ contra un `redis:7-alpine` real con `REDIS_URL_PRUEBA`), el
    repositorio y las rutas de punta a punta: correo fallido → 5 intentos
    → fallido → reintento → resuelto.
- Prueba real con el backend en `:8137`, `redis:7-alpine` en Docker y SMTP
  inválido:
  - una compra con la pasarela simulada: el retorno tardó 0,09 s, cada
    correo hizo 5 intentos (1, 2, 4 y 8 s) y quedaron 2 filas `pendiente`;
  - reintentar desde el endpoint → 202 `reencolado` → 5 intentos más → la
    misma fila de vuelta en `pendiente`, con `reintentosManuales: 1` y fila
    en auditoría;
  - con Redis detenido: `health-check` con `"redis":"caido"`, la compra
    funcionó y los correos salieron directo; al volver Redis se reconectó
    solo y los trabajos pendientes siguieron;
  - backend reiniciado con `MAIL_DRIVER=consola`: los trabajos que estaban
    esperando su reintento se completaron, y los 2 fallidos, reintentados,
    quedaron `resuelto` (correos en el directorio de salida);
  - sin `REDIS_URL`: `health-check` sin el campo `redis`, correos directos
    y fallos solo en el log, como antes.
- La imagen de producción del backend se construyó y arrancó con Redis.
- Memoria observada de Redis: unos 2 MB usados (pico 2,3 MB) y 9 MB de RSS
  con decenas de trabajos.

## Archivos

- **domain:**
  - `entities/trabajo-fallido.entity.ts`;
  - `services/cola-trabajos.ts` (puerto);
  - `repositories/trabajo-fallido.repository.ts`;
  - `dtos/cola-trabajos.dto.ts`.
- **application:** `use-cases/cola-trabajos.use-cases.ts` y su test.
- **infrastructure:**
  - `colas/cola-bullmq.ts`, `colas/cola-memoria.ts` y sus tests;
  - `db/schema/trabajo-fallido.schema.ts`;
  - `repositories/trabajo-fallido.repository.ts` y
    `test/trabajo-fallido.repository.test.ts`;
  - `migrations/0009_kan237_trabajo_fallido.sql`;
  - dependencias `bullmq` e `ioredis`.
- **backend:**
  - `lib/colas.ts`;
  - `routes/cola-trabajos/` (rutas y test);
  - `routes/health-check/index.ts`, `routes/pagos/index.ts` y
    `server/app.ts`;
  - `config/env.ts` (`REDIS_URL`, `COLA_*`) y `types/fastify.d.ts`.
- **admin-site:** `features/tareas-programadas/cola-trabajos.*` y
  `core/models/cola-trabajos.models.ts`.
- **Infra:** `infra/docker-compose.prod.yml`, `infra/.env.example` y
  `docker-compose.yml`.
- **Base:** `DataBase/dbDiagram.sql` y `DataBase/init/` (regenerado con
  `--probar`).
- **Docs:**
  - `desarrollo/COLAS-Y-REINTENTOS.md`, `desarrollo/CORREO.md`;
  - `arquitectura/` (modelo de datos, pagos y escalado);
  - la épica KAN-88;
  - los README de los paquetes.
