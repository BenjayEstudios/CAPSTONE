# Cola de trabajos con Redis para los correos y los webhooks (KAN-237)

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
- **Webhooks a proveedores por la cola (outbox + cola)**, segunda parte,
  pedida por Samuel el mismo día. Con `REDIS_URL`:
  - `proveedor_webhook_entrega` sigue siendo la fuente de verdad;
  - cada intento es un job `webhooks:entregar` con el id de la entrega: el
    primero inmediato al pagar y los siguientes retrasados hasta su próximo
    intento, con el mismo calendario (10 intentos, de 1 min a 6 h);
  - `job:webhooks` queda como barrido de respaldo de las huérfanas
    (vencidas hace más de 5 min).

  Sin Redis, igual que antes.
- **Compatibilidad con Redis Cloud:**
  - `rediss://` probado con TLS;
  - aviso al arrancar si `maxmemory-policy` no es `noeviction`;
  - `COLA_PREFIJO` en el compose para compartir la base.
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

**Webhooks: outbox + cola, no reemplazo.** En la primera parte los
webhooks se habían dejado en MySQL, porque ya tenían reintentos durables.
Samuel pidió que también fueran por Redis, para despacharlos al instante.
Se hizo sin duplicar el mecanismo:

- la tabla sigue siendo el estado y el historial;
- Redis solo dice cuándo despachar;
- la toma exclusiva con UPDATE condicional sigue impidiendo el doble envío
  entre el worker y el barrido.

Los intentos se agendan reencolando con retraso, no con el backoff de
BullMQ: el número de intento vive en la fila, y un 500 del proveedor es un
resultado, no una excepción. Detalle en
[COLAS-Y-REINTENTOS.md](../desarrollo/COLAS-Y-REINTENTOS.md#webhooks-outbox--cola).

**Sin botón de reintento en el admin para un webhook fallido:** no hay un
reintento manual del proveedor que reusar, y reenviar sin que el proveedor
arregle su sistema vuelve a fallar. Queda como posible **Reenviar** en el
panel de Integraciones del proveedor.

**La invitación, la recuperación de clave y el correo de prueba siguen
directos.** Las dos primeras llevan credenciales (clave temporal, enlace con
token) que no deben quedar en Redis ni en MySQL. El correo de prueba tiene
que mostrar el error del SMTP en el momento.

## Comportamiento del pago

Sin `REDIS_URL`, el checkout, los pagos y las liquidaciones **no cambian**.
Con `REDIS_URL`, solo cambia cuándo salen los correos de `alPagar`: se
encolan en vez de enviarse dentro del retorno. El resultado del pago, el
DTE y el inventario no cambian. El webhook se despacha por la cola en vez
de en el momento, con el mismo contenido, firma y calendario.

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
- Webhooks (segunda parte):
  - tests nuevos del worker: envío firmado, calendario completo de 10
    intentos, entregada al tercer intento, barrido y worker sobre la misma
    entrega con un solo envío, huérfanas recogidas por el barrido y
    agendadas en la cola, Redis caído y sin Redis;
  - adaptador BullMQ con retraso, `jobId` y aviso de política contra
    `redis:7-alpine`, y TLS (`rediss://`) contra un Redis con certificado
    de una CA propia.
- Prueba real de webhooks con Redis y un receptor local que falla las 2
  primeras veces:
  - intentos a las 13:22:43, 13:23:45 y 13:25:46 (1 y 2 min, más el
    margen), los tres con firma válida, y la entrega quedó `entregada` con 3
    intentos;
  - `job:webhooks` con Redis procesó 0 ("huérfanas");
  - con Redis detenido, el webhook salió en el momento;
  - sin `REDIS_URL`, el webhook salió en el momento como antes;
  - con `maxmemory-policy=volatile-lru`, el arranque registró el aviso.
- En reposo con Redis: 4 conexiones y unos 3,4 comandos por segundo.
- La imagen de producción del backend se construyó y arrancó con Redis.
- Memoria observada de Redis: unos 2 MB usados (pico 2,3 MB) y 9 MB de RSS
  con decenas de trabajos.

## Archivos

- **Segunda parte (webhooks):**
  - application: `aviso-venta.use-cases.ts` y su test;
  - backend: `lib/integracion.ts` (y su test nuevo), `lib/tareas-programadas.ts`
    y `jobs/correr-tarea.ts`;
  - `infrastructure/src/repositories/integracion.repository.ts`
    (`contarPorEstado`);
  - docs: `desarrollo/COLAS-ACTIVAR-Y-PROBAR.md` y
    `arquitectura/COLA-DE-TRABAJOS.md` (nuevos), y
    `desarrollo/API-PARA-PROVEEDORES.md`.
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
