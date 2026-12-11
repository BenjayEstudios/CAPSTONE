# Cola de trabajos (KAN-237)

Opcional, detrás de `REDIS_URL`. La operación, las variables, la decisión
sobre los webhooks y la comparación con Redis Cloud están en
[COLAS-Y-REINTENTOS.md](../desarrollo/COLAS-Y-REINTENTOS.md).

## Piezas

- **Puerto `ColaTrabajos`** (domain, `services/cola-trabajos.ts`):
  - métodos `encolar`, `iniciar(procesador)`, `estado`, `disponible` y
    `cerrar`;
  - un trabajo tiene `cola`, `nombre`, `datos` y, opcionales,
    `trabajoFallidoId`, `retrasoMs` e `idUnico`;
  - hay dos colas fijas (`COLAS_TRABAJO`): `correos` (`enviar`) y
    `webhooks` (`entregar`).

  Ni domain ni application importan BullMQ ni ioredis.
- **`ColaTrabajosBullMQ`** (infrastructure, patrón del motor de cmv-reguard):
  - una conexión para las colas y el PING con `enableOfflineQueue: false`:
    si Redis no está, encolar falla al instante y quien llama usa el
    respaldo;
  - otra conexión para los workers con `maxRetriesPerRequest: null`;
  - las dos con `retryStrategy` infinita (tope 10 s) y un listener de
    `error` que registra a lo más una vez por minuto: un Redis caído no
    tumba el proceso;
  - `attempts` y `backoff: exponential` (`COLA_INTENTOS`, `COLA_BACKOFF_MS`),
    `removeOnComplete`/`removeOnFail` con `count` (100 y 200) y
    `concurrency` (`COLA_CONCURRENCIA`);
  - `retrasoMs` se traduce a `delay` e `idUnico` a `jobId`;
  - `rediss://` activa TLS (ioredis);
  - al conectar lee `maxmemory_policy` de `INFO memory` y avisa en el log si
    no es `noeviction`.
- **`ColaTrabajosEnMemoria`**: sin Redis, síncrona y de un intento (solo
  la usa el reintento manual de un correo); en los tests simula los
  reintentos y respeta `idUnico`.
- **Cableado** (`apps/backend/src/lib/colas.ts` y `server/app.ts`): los
  workers corren dentro del proceso del backend, como el planificador de
  tareas, y se detienen en `preClose`, antes de cerrar MySQL. Los scripts
  `job:*` arman la cola solo para agendar, sin workers
  (`crearColaParaScript`).

## Correos

- `correoEnCola` (application) es el `ServicioCorreo` de `alPagar`: encola y,
  si la cola no lo acepta, envía directo.
- El correo encolado lleva su `plantilla`, así que el texto se arma al
  enviarlo, con la plantilla vigente.
- **Agotados:** `crearProcesadorTrabajos` escribe `trabajo_fallido` en el
  último intento fallido, antes de devolverle el error a BullMQ.
- Un reintento manual lleva `trabajoFallidoId`. Si vuelve a fallar,
  actualiza esa fila en vez de crear otra: es el
  `markJobFailureFailedAgain` de cmv-reguard.

## Webhooks: outbox + cola

- **`proveedor_webhook_entrega` es el outbox y la fuente de verdad:**
  estado, intentos, `proximo_intento_en` e historial del proveedor.
- **Despacho** (`aviso-venta.use-cases.ts`):
  - `DepsAvisoVenta.programar` existe solo con Redis
    (`programarEnCola`). Encola `webhooks:entregar` con `{ entregaId }`,
    `idUnico = webhook-<entrega>-<intento>` y `retrasoMs` = próximo intento
    − ahora + 1,5 s de margen;
  - `despacharEntregasWebhook`, al pagar: un job inmediato por entrega. Si
    encolar falla, o no hay `programar`, el envío sale en el momento, como
    en KAN-228;
  - `entregarWebhook`: después de registrar un resultado `pendiente`, llama
    a `programar` con la hora que calculó `backoffWebhook`. Es el mismo
    calendario de siempre, aplicado igual por el worker y por el barrido;
  - `manejadorEntregarWebhook`: el worker; un job es un intento.
- **Toma exclusiva:** `tomar` es un UPDATE condicional
  (`pendiente|enviando` y `proximo_intento_en <= ahora`). Worker y barrido
  pasan por ahí, así que nunca envían la misma entrega dos veces.
- **Barrido** (`procesarEntregasWebhook`, `job:webhooks`): con Redis recibe
  `soloHuerfanasMs = HUERFANA_TRAS_MS` (5 min) y solo toma lo vencido hace
  más de eso; sin Redis, todo lo vencido.
- **Por qué reencolar con retraso y no `attempts` + backoff de BullMQ:**
  el número de intento vive en la fila, y el barrido también intenta. Un
  contador de BullMQ se desincronizaría. Además, un 4xx o 5xx del
  proveedor es un resultado que se registra, no una excepción.
- **Evento `prueba`:** sigue síncrono (un intento, el proveedor espera el
  resultado).
- **Agotados:** quedan `fallida` en su tabla y no pasan por
  `trabajo_fallido`.
