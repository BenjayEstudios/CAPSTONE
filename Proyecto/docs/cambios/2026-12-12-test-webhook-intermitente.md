# Test del emisor de webhooks determinista (fallaba a veces en CI)

- **Fecha:** 2026-12-12
- **Épica:** KAN-88 (plataforma)
- **Ticket:** KAN-228 (webhooks a proveedores). Solo cambia el test.
- **Autor:** agente backend

## El síntoma

`packages/infrastructure/src/webhook/emisor-webhook-fetch.test.ts` fallaba
de vez en cuando en CI y pasaba al reintentar:

- "POST con el cuerpo exacto y las cabeceras; 2xx = ok" recibía
  `{ ok: false, codigoHttp: null }` en vez de `{ ok: true, codigoHttp: 204 }`;
- otras veces, el error era `"Sin respuesta en 200 ms"`.

## La causa

Todo el bloque "servidor local" usaba un solo emisor con
`timeoutMs: 200`. Ese test es el **primer `fetch` del proceso**, y el
`fetch` de Node (undici) se inicializa en frío en esa primera llamada. Con la
CPU libre tarda unos 16 ms. En un runner de CI chico, con varios archivos de
test en paralelo y la cobertura instrumentando el código, pasa de los 200 ms.
El `AbortController` corta, y el emisor devuelve, como corresponde,
`{ ok: false, codigoHttp: null, error: "Sin respuesta en 200 ms" }`. El
emisor estaba bien: el test confundía "el servidor respondió 2xx" con "el
servidor respondió 2xx en menos de 200 ms en cualquier máquina".

No era el puerto ni el `listen` (el `beforeAll` ya esperaba el callback de
`listen`), ni keep-alive.

**Medición** (Node 22.21, 24 procesos a la vez fijados a 2 CPU con
`taskset -c 0,1`, para imitar un runner de 2 vCPU con carga):

| Llamada | Mínimo | Mediana | Máximo |
|---|---|---|---|
| 1.er `fetch` (frío) | 257 ms | 274 ms | 304 ms |
| 2.º `fetch` | 3 ms | 33 ms | 36 ms |

En esas mismas condiciones, el test original **falló 24 de 24 veces**,
siempre con `"Sin respuesta en 200 ms"` en el primer envío.

El test del timeout tenía el problema inverso, más leve: `/lento` respondía
a los 500 ms y el emisor cortaba a los 200. Era una carrera de relojes con
300 ms de margen.

## La corrección

Solo cambia el test; el emisor no se tocó.

- **Los envíos que deben responder** (2xx, 503, 302 y conexión rechazada)
  usan el emisor con el **timeout de producción** (10 s, el por defecto de
  `EmisorWebhookFetch`). Un servidor local que responde no puede agotarlo, y
  la cobertura de las aserciones es la misma: cuerpo exacto, cabeceras,
  `Content-Type`, 2xx = ok, no 2xx = fallo, el 3xx no se sigue, conexión
  rechazada = `Error de conexion`. El `describe` sube su timeout de vitest a
  20 s para que, si algo se colgara, el error sea el del emisor y no el de
  vitest.
- **El timeout se prueba aparte**, con un emisor de `timeoutMs: 100` contra
  `/colgado`, una ruta que **nunca responde**: el servidor guarda la
  respuesta abierta hasta el `afterAll`. El corte es el único desenlace
  posible, sin carrera de relojes, por lenta que esté la máquina. Además se
  comprueba que el corte no llega antes de tiempo: lo transcurrido es
  ≥ 95 ms (5 ms de holgura por el redondeo de los timers).
- **`afterAll`** destruye las respuestas colgadas y llama a
  `closeAllConnections()` antes de `close()`, para que el cierre del servidor
  no espere conexiones abiertas.

## Cómo se probó

Las mismas condiciones que reproducían la falla:

- **3 rondas de 24 corridas simultáneas** del archivo, fijadas a 2 CPU:
  **72 de 72 en verde** (antes, 24 de 24 en rojo).
- **50 corridas seguidas** con 8 procesos ocupando las mismas 2 CPU:
  **50 de 50 en verde**. Duración del archivo: mínimo 1,37 s, mediana 1,53 s
  y máximo 1,85 s.
- **La suite completa de `@cotizapp/infrastructure` con cobertura**, como la
  corre la CI, fijada a 2 CPU, contra una base local sembrada: 3 corridas,
  251 de 251 en verde cada vez.
- `pnpm lint` y `pnpm check-types` en `Proyecto/` en verde. Tests: domain
  57, application 628, infrastructure 251 y backend 281, todos en verde.

## Archivos

- **`packages/infrastructure/src/webhook/emisor-webhook-fetch.test.ts`:** el
  bloque "EmisorWebhookFetch.enviar (servidor local)".
- **Esta entrada** y su fila en `cambios/README.md`.
