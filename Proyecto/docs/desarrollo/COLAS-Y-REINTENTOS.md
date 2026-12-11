# Colas y reintentos (KAN-237)

Cola de trabajos con Redis + BullMQ para dos cosas:

- los **correos del pago**, para que un correo fallido se reintente solo y,
  si igual no sale, quede registrado para reintentarlo desde el admin;
- el **despacho de los webhooks a proveedores**, para que cada intento salga
  a su hora exacta en vez de esperar al cron.

**Está apagada por defecto:** sin `REDIS_URL` el backend se comporta igual
que antes de KAN-237. Activarla, volver atrás y probar en local está en
[COLAS-ACTIVAR-Y-PROBAR.md](COLAS-ACTIVAR-Y-PROBAR.md).

## Qué cambia con y sin Redis

| | Sin `REDIS_URL` (por defecto) | Con `REDIS_URL` |
|---|---|---|
| Correos del pago (confirmación de compra y aviso a cada proveedor) | Se envían en el momento, dentro del retorno de la pasarela. Si fallan, solo queda en el log | Se encolan y el retorno no espera al SMTP. Cada correo tiene **5 intentos** con backoff exponencial (10 s, 20 s, 40 s, 80 s por defecto). Si agota los 5, queda en `trabajo_fallido` |
| Webhooks `venta.pagada` | Primer envío en el momento; los reintentos los hace `job:webhooks` cada minuto | Un job por intento en la cola `webhooks`, a la hora exacta del calendario. `job:webhooks` solo barre las huérfanas |
| Redis caído con `REDIS_URL` definido | — | El correo y el primer envío del webhook salen directo, como sin Redis. El backend no se cae y vuelve a usar la cola cuando Redis responde |
| `/health-check` | `{ status, timestamp }`, igual que siempre | Agrega `redis: "ok"` o `"caido"`. `status` sigue `"ok"`: si fuera 503, Docker reiniciaría el backend por algo que no le impide funcionar |

## Qué va por la cola y qué no

**Por la cola:**

- los correos que dispara un pago aprobado (`alPagar`, con `app.correoDiferido`);
- los intentos de entrega de los webhooks `venta.pagada`.

**Siguen directos**, con o sin Redis:

- **Correo de prueba** del admin: el admin necesita ver el error del SMTP en
  el momento.
- **Invitación a un usuario**: lleva la **clave temporal** y el admin ve si
  se envió. Encolarla dejaría la clave en Redis y, si se agota, en MySQL.
- **Recuperación de clave**: lleva un enlace con token. Mismo motivo.
- **Evento de prueba del webhook** (panel del proveedor): tiene un solo
  intento y el proveedor espera el resultado en pantalla. Ya sale en el
  momento, no esperaba al cron.

## Webhooks: outbox + cola

`proveedor_webhook_entrega` en MySQL **sigue siendo la fuente de verdad**:
estado, intentos, próximo intento, último código HTTP e historial que ve el
proveedor en su panel. Redis solo dice **cuándo** despachar cada entrega.

1. Al pagar, `encolarAvisoVenta` inserta la entrega (el outbox). Con Redis,
   se encola un job `webhooks:entregar` inmediato con el id de la entrega.
   Si Redis no lo acepta, el primer envío sale en el momento, como antes.
2. El worker llama a `entregarWebhook`: la misma toma exclusiva (UPDATE
   condicional), la misma firma HMAC y el mismo registro del resultado.
3. Si el intento falla, `entregarWebhook` calcula el próximo intento con el
   calendario de siempre (1, 2, 4… minutos, tope 6 h, 10 intentos) y agenda
   un job retrasado hasta esa hora. El id del job es `webhook-<entrega>-<intento>`,
   así que agendar dos veces el mismo intento no crea dos jobs.
4. Al décimo intento fallido la entrega queda `fallida` en su tabla, visible
   para el proveedor. No se copia a `trabajo_fallido`.

**Por qué "reencolar con retraso" y no el backoff de BullMQ.** El
calendario y el número de intento viven en la fila. Con `attempts: 10` y un
backoff personalizado, BullMQ llevaría su propio contador de intentos, que
se desincronizaría apenas el barrido haga un intento. Además, BullMQ solo
reintenta cuando el job lanza un error, y un 500 del proveedor es un
resultado que se registra, no una excepción. Reencolando, un job es
exactamente un intento, la fila manda, y el job solo lanza (y BullMQ lo
reintenta) si falla la base.

**Sin doble envío.** El worker y el barrido usan la misma toma: un UPDATE
condicional que pasa la entrega a `enviando` solo si está lista. De dos
procesos, uno solo ve `affectedRows = 1`. Un job que llega cuando la
entrega ya no está lista no hace nada: quien la tomó agenda el siguiente.

**`job:webhooks` como barrido de respaldo:**

- con Redis, solo toma las **huérfanas**, es decir, pendientes cuyo próximo
  intento venció hace más de 5 minutos (`HUERFANA_TRAS_MS`): el job se
  perdió, o Redis estaba caído al agendar. Después agenda en la cola su
  siguiente intento;
- sin Redis, toma todas las vencidas, exactamente como antes;
- sigue corriendo cada minuto (planificador o cron).

**Sin botón de reintento en el admin para un webhook fallido.** No existe
un reintento manual en el panel del proveedor que reusar. Además, un
webhook falla 10 veces en unas 8,5 horas solo si el sistema del proveedor
está caído o mal configurado: reenviar desde el admin, sin que el
proveedor lo arregle, vuelve a fallar. La venta igual está en el panel del
proveedor (Ventas), así que no se pierde. Si hiciera falta, el lugar es un
**Reenviar** en el panel de Integraciones del proveedor, después de que
corrija su URL. El admin sí ve las entregas por estado, incluidas las
fallidas, en Cola de trabajos.

## Cómo funciona

- El puerto `ColaTrabajos` está en domain, con dos colas fijas: `correos`
  y `webhooks`.
- Las reglas están en application:
  - `cola-trabajos.use-cases.ts`: correos y admin;
  - `aviso-venta.use-cases.ts`: `programarEnCola`,
    `manejadorEntregarWebhook` y `despacharEntregasWebhook`.
- BullMQ e ioredis solo están en `infrastructure/src/colas/`.
- Los workers corren dentro del proceso del backend y se detienen en
  `preClose`. Detalle en
  [COLA-DE-TRABAJOS.md](../arquitectura/COLA-DE-TRABAJOS.md).

## Variables

| Variable | Por defecto | Qué hace |
|---|---|---|
| `REDIS_URL` | vacía | `redis://usuario:clave@host:puerto` o `rediss://` (TLS). Vacía = sin cola |
| `COLA_INTENTOS` | `5` | Intentos por correo, el primero incluido. En webhooks solo cubre errores de base: el calendario del webhook es el de su tabla |
| `COLA_BACKOFF_MS` | `10000` | Espera base de los correos: después se duplica |
| `COLA_CONCURRENCIA` | `2` | Trabajos en paralelo por cola |
| `COLA_PREFIJO` | `cotizapp` | Prefijo de las claves en Redis. Distinto por entorno si dos comparten la misma base |

## Ver y reintentar los fallidos

**Admin-site:** Tareas programadas → **Cola de trabajos**. Muestra:

- si hay Redis, los conteos de `correos` y `webhooks`, la memoria y una
  alerta si la política de expulsión no es `noeviction`;
- las entregas de webhooks por estado, leídas de su tabla;
- los correos agotados, con **Reintentar** y **Descartar**.

**API** (permiso `gestionar_tareas`: leer con `parcial`, actuar con
`total`): `GET /cola-trabajos`, `GET /cola-trabajos/fallidos?estado=`,
`POST /cola-trabajos/fallidos/:id/reintentar` (202 con Redis, 200 sin) y
`POST .../:id/descartar`. Ejemplos y errores en el
[README del backend](../../apps/backend/README.md#cola-de-trabajos-con-redis-kan-237).

## Redis gestionado (Redis Cloud) vs contenedor en el droplet

Datos verificados el 2026-12-11 en la documentación pública de Redis
([planes Essentials](https://redis.io/docs/latest/operate/rc/subscriptions/view-essentials-subscription/essentials-plan-details/),
[TLS](https://redis.io/docs/latest/operate/rc/security/database-security/tls-ssl/),
[expulsión](https://redis.io/docs/latest/operate/rc/databases/configuration/data-eviction-policies/)):

| | Redis Cloud Essentials gratis | Contenedor en el droplet (perfil `redis`) |
|---|---|---|
| Memoria | 30 MB | `maxmemory 64mb` (`mem_limit 128m`) |
| Conexiones | 30 por base | sin límite práctico |
| Throughput | 100 ops/s (con solicitudes de 1 KiB) | el del droplet |
| Ancho de banda | 5 GB al mes | local, no se cuenta |
| TLS | **No disponible en el plan gratis**: la clave viaja en claro por internet. Sí en los de pago | No hace falta: red interna de Docker, sin puerto publicado |
| Política de expulsión | Por defecto `volatile-lru`: **hay que cambiarla** a *No eviction* en la configuración de la base | `noeviction` en el compose |
| Respaldos y alta disponibilidad | Solo en los planes pagados, según la página. La persistencia del plan gratis no la pude verificar | AOF en el volumen `cotizapp-redis-data`, sin réplica |
| Latencia | **No medida.** Depende de la región; el droplet está en NYC1. Hay que elegir la región más cercana al crear la base | Medida en local: ~0,1 ms promedio |
| Costo | Gratis | Incluido en el droplet |

Lo que usa Cotizapp, medido en local con el backend en reposo:

- 4 conexiones por backend;
- unos 3,4 comandos por segundo;
- 1,7 a 2,5 MB de memoria con decenas de trabajos.

Cabe en el plan gratis, pero un barrido grande o muchos correos juntos se
acercan a las 100 ops/s; no lo medí bajo carga. No verifiqué si el plan
gratis permite `INFO`: si no, el backend avisa al arrancar que no pudo leer
la política.

**Recomendación:** para QA, el contenedor. Queda en la red interna, sin
clave en claro por internet, y ya tiene `noeviction`. Redis Cloud gratis
sirve para probar sin tocar el droplet, con el riesgo de la clave sin TLS.

**Cambiar a Redis Cloud:**

1. Crear la base y poner **Data eviction policy = No eviction**.
2. En `infra/.env`, dejar solo `REDIS_URL` (sin `COMPOSE_PROFILES=redis`)
   con el endpoint público de la base: `redis://default:<clave>@<host>:<puerto>`,
   o `rediss://` en un plan con TLS.
3. Con TLS, si la conexión falla por el certificado, montar el
   `redis_ca.pem` de la consola en el contenedor y apuntar
   `NODE_EXTRA_CA_CERTS` a él. Probado en local con una CA propia; contra
   Redis Cloud real no está probado.
4. Usar un `COLA_PREFIJO` por entorno si la base se comparte.
5. Recrear el backend. Si la política no es `noeviction`, el log del
   arranque dice `Redis tiene maxmemory-policy=...`.

## Límites conocidos

- **Si el proceso muere a mitad de un intento:**
  - un correo puede no quedar en `trabajo_fallido` si era su último
    intento;
  - un webhook queda en `enviando` y lo retoma el barrido.
- **"Al menos una vez":** un correo o un webhook puede llegar dos veces si
  el destino lo aceptó pero la respuesta no volvió a tiempo. El proveedor
  deduplica por `id` del evento.
- **Con `noeviction` y la memoria llena,** Redis rechaza trabajos nuevos y
  todo sale directo, como sin Redis. Con la retención acotada no debería
  pasar.
