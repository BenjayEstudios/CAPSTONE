# Pagos, courier e integración con proveedores

Lo que conecta Cotizapp con sistemas de terceros: la pasarela de pago, el
courier y la API para los sistemas de los proveedores, más lo que se engancha
al pago aprobado. Se separó de [ARQUITECTURA.md](ARQUITECTURA.md) el
2026-12-10, cuando ese archivo pasó de 200 líneas; el patrón general (capas,
backend, apps, infraestructura) sigue allá.

## Pagos

Consumida solo desde `apps/backend` detrás del puerto `PasarelaPago`
(`packages/domain/src/services`), con un adaptador por pasarela en
`packages/infrastructure/src/pagos` y selector en
`apps/backend/src/lib/pasarela.ts`. `PASARELA` elige una sola;
`PASARELAS=webpay,paypal` (KAN-233) habilita varias a la vez y el comprador
elige (ver "Pasarela elegible" abajo):

- `paypal` — `PayPal` (Orders API v2, sandbox). Es la que se usa mientras no
  exista cuenta empresa de Webpay. PayPal no acepta CLP: se cobra en USD con
  `PAYPAL_CLP_POR_USD`; el monto en pesos viaja en `custom_id` y es el que se
  compara con el total de la orden. El navegador va a la URL de aprobación con
  un GET (`metodo: "GET"` en la respuesta de `POST /ordenes/:id/pago`) y vuelve
  a `GET /pagos/paypal/retorno`.
- `webpay` — `WebpayPlus` de Transbank (API REST v1.2), formulario POST con
  `token_ws` y retorno a `/pagos/webpay/retorno`.
- `simulada` — aprueba sin pasarela (pruebas e2e; no en producción).

Los datos de tarjeta se ingresan en la pasarela: nunca tocan el backend
propio. Flujo (KAN-95), descrito para Webpay (con PayPal cambia solo el paso
de ida y la URL de retorno, que se traduce a la misma forma):

1. `POST /carro/confirmar` crea la orden `pendiente_pago` (un envío por
   distribuidor) y descuenta stock.
2. `POST /ordenes/:id/pago` crea la transacción por el total y guarda el
   token en `orden.referencia_pasarela`; el navegador envía `token_ws` a
   Webpay con un formulario POST.
3. Webpay devuelve al comprador a `GET|POST /pagos/webpay/retorno` (público),
   que confirma (commit), deja la orden `pagada` / `pagado` o `fallido`,
   emite la boleta o factura y las guías (`emitirDocumentosOrden`) y redirige
   a `ECOMMERCE_URL/checkout/resultado`.

Desde la app mobile (2026-12-08) el flujo es el mismo, con dos diferencias:

- La app manda `urlRetorno: "cotizapp://app/..."`. El backend solo lo usa
  para marcar la `return_url` con `?origen=app`; nunca redirige a lo que
  manda el cliente.
- Como la app solo abre URLs con GET, para Webpay abre
  `GET /pagos/webpay/ir?token_ws=`, una página del backend que hace el POST
  del formulario (`PasarelaPago.urlFormulario`). El retorno con
  `origen=app` responde una página con el resultado y el botón "Volver a
  Cotizapp" (`cotizapp://app/comprador/pedidos/<id>/pago`) en vez del
  redirect al ecommerce.

### Pasarela elegible (KAN-233)

- **Configuración:** `PASARELAS` es una lista separada por comas en orden de
  preferencia; la primera es la por defecto. Si no está, la única es
  `PASARELA` (el comportamiento de siempre). `env.ts` valida códigos
  conocidos, sin repetir, credenciales de PayPal si la lista la incluye y que
  `simulada` no llegue a producción. `crearPasarelasPago` arma un adaptador
  por pasarela; Fastify los decora en `pasarelasPago` y la primera también en
  `pasarelaPago`.
- **Checkout:** `GET /pagos/metodos` (público) responde
  `{ metodos: [{ codigo, nombre }], porDefecto }` con los nombres visibles
  del dominio (`NOMBRE_PASARELA`: "Webpay Plus", "PayPal", "Pago de prueba").
  El ecommerce y la app muestran el selector solo si hay más de una; si no,
  o si la lectura falla, no mandan nada y se usa la por defecto.
- **Inicio:** `POST /ordenes/:id/pago` acepta `pasarela`. Un código
  desconocido es 400 `VALIDACION`; uno conocido pero no habilitado, 400
  `PASARELA_NO_HABILITADA` (en `iniciarPago`). Cada pasarela vuelve a su
  ruta: PayPal a `/pagos/paypal/retorno`; Webpay y la simulada a
  `/pagos/webpay/retorno`, con `?origen=app` si el pago viene de la app.
- **Con qué pasarela se sigue:** no hay columna nueva. El retorno,
  `GET /pagos/webpay/ir` y la devolución de un reembolso usan la pasarela que
  inició el pago de la orden, deducida de la forma de `referencia_pasarela`
  (`pasarelaDeOrden`: 64 hex = Webpay, 17 caracteres = PayPal,
  `sim-<uuid>` = simulada). Si no se reconoce, la de la ruta (o la por
  defecto). En el reembolso (`devolverConPasarelaDelPago`), si la pasarela
  que cobró ya no está habilitada y hay varias, la devolución queda `error`
  para hacerla a mano; con una sola habilitada se usa esa, como antes.
- **Producción:** `infra/docker-compose.prod.yml` pasa `PASARELAS` (default
  `webpay`) y las variables de PayPal desde `infra/.env`. Activarlo en QA:
  [../desarrollo/PAYPAL-EN-QA.md](../desarrollo/PAYPAL-EN-QA.md).

Ambiente por `WEBPAY_ENTORNO` (`integracion` usa las credenciales públicas
de prueba) o `PAYPAL_ENTORNO` (`sandbox`). El reparto (split) entre distribuidores es simulado en la base
propia — no hay split nativo de la pasarela — y se refleja en `liquidacion`.
Un reembolso devuelve el dinero por la pasarela con que se pagó la orden
(`PasarelaPago.devolver`: Webpay anula o reversa, PayPal devuelve la captura)
después de confirmar la nota de crédito y el estado de la orden; si la
pasarela falla, el reembolso queda y la devolución se marca `error` para
hacerla a mano. El resultado se guarda en `auditoria_log`
(`devolucion_pasarela`) y el admin-site lo muestra en el historial (KAN-148).

## Courier (KAN-215)

Mismo patrón que la pasarela: puerto `ServicioCourier` en
`packages/domain/src/services` (`cotizar`, `crearEnvio`, `seguimiento`),
adaptadores en `packages/infrastructure/src/courier` y selector
`COURIER_DRIVER` en `apps/backend/src/lib/courier.ts`:

- `simulado` (default) — `CourierSimulado`, determinista, el de la demo.
- `enviame` — `Enviame`, el agregador que incluye Blue Express (`BLX`).
  Escrito sobre la API documentada, sin probar contra la red; se activa con
  `ENVIAME_API_KEY`.

El despacho sigue siendo del proveedor (su flota, su tarifa). El courier
agrega una cotización referencial (`GET /despachos/cotizar`), crea el envío
al pasar a `despachado` y da seguimiento (`GET /ordenes/envios/:id/seguimiento`).
Los envíos del courier se guardan en `auditoria_log` (sin tabla propia por
ahora). Decisión y alcance: [LOGISTICA-BLUE-EXPRESS.md](../negocio/LOGISTICA-BLUE-EXPRESS.md).

## API para proveedores (KAN-228)

Segunda puerta de entrada, solo para sistemas de proveedores:
`/integracion/v1` se autentica con un **token de API** que Cotizapp emite
desde el panel (`requireTokenProveedor` en `src/plugins/auth.ts`, busca por
SHA-256 y fija `request.integracion` con la organización del token), no con
el JWT, y tiene límite por token (`crearLimitadorTasa` con `clave`). Edita
ofertas con las mismas reglas que el panel (`aplicarCambiosOferta`, ver
"Edición de ofertas" abajo). El aviso
de venta usa el mismo patrón de puerto que la pasarela: `EmisorWebhook` en
`packages/domain/src/services`, `EmisorWebhookFetch` en
`packages/infrastructure/src/webhook`, encolado al aprobar el pago (después
de los correos, sin lanzar) y reintentos en `job:webhooks`. Contrato en
[../desarrollo/API-PARA-PROVEEDORES.md](../desarrollo/API-PARA-PROVEEDORES.md).

## Edición de ofertas: una sola copia de las reglas

Cuatro entradas cambian ofertas existentes: el panel (`PATCH /ofertas/:id`),
la importación desde Excel (`POST /ofertas/importar`, KAN-227), la API
(`PATCH /integracion/v1/ofertas`, KAN-228) e "Igualar cupo" del inventario
(KAN-230). Todas pasan por los mismos dos pasos de
`packages/application/src/use-cases/ofertas.use-cases.ts`:

1. `prepararCambiosValidados`: las reglas, sin escribir nada (publicar exige
   proveedor activo, tope de precio por unidad, historial de precio y stock).
   Así la simulación de la importación valida exactamente lo que aplicaría.
2. `guardarCambiosOferta`: escribe el cambio, su historial y, si se pasa, una
   fila de `auditoria_log`, en la misma transacción; después abre o reutiliza
   el caso de moderación si el precio quedó sobre el tope.

`actualizarOferta` (panel e "Igualar cupo", con `opciones.auditoria`),
`prepararCambiosOferta` (la importación, que valida el cuerpo con el mismo
schema del panel) y `aplicarCambiosOferta` (la API, que valida su propio
cuerpo y agrega auditoría con el prefijo del token) son composiciones de esos
dos pasos. Las ofertas nuevas siguen el mismo patrón con
`prepararNuevaOferta` / `guardarNuevaOferta`.

La carga de la lista de precios con IA (`POST /ofertas/importar-ia`, KAN-236)
no es una quinta copia: el puerto `ExtractorListaPrecios`
(`packages/domain/src/services`; adaptadores Claude y falso en
`packages/infrastructure/src/ia`, elegidos en `apps/backend/src/lib/ia.ts`)
solo lee filas, y `importarOfertasIA` las asocia al catálogo y las entrega a
`importarOfertas` de KAN-227 como una planilla más.

## Lo que se engancha al pago aprobado

`confirmarRetornoPago` (`packages/application/src/use-cases/pagos.use-cases.ts`)
marca la orden pagada y después llama, solo la primera vez que el pago se
aplica, a tres ganchos independientes, cada uno en su propio `try/catch`: un
fallo de cualquiera se registra en el log y **nunca** cambia el resultado del
pago ni impide los demás.

- `alAprobar`: boleta o factura y guías de despacho simuladas (KAN-153).
- `alPagar`: correos al comprador y a cada proveedor (KAN-156) y, después,
  el aviso `venta.pagada` por webhook a los proveedores con integración
  (KAN-228, `apps/backend/src/lib/integracion.ts`; encola y no espera la red).
  Los correos salen por `app.correoDiferido`: sin `REDIS_URL` es el
  servicio directo de siempre; con `REDIS_URL` se encolan en Redis y el
  retorno no espera al SMTP ([cola de trabajos](#cola-de-trabajos-kan-237)).
- `alDescontarInventario`: registra `venta_cotizapp` en el inventario de los
  proveedores que usan el módulo (KAN-230, `registrarVentasCotizapp`); el
  UNIQUE de `inventario_movimiento` impide descontar dos veces una orden.

## Cola de trabajos (KAN-237)

Opcional, detrás de `REDIS_URL`. Hoy solo la usan los correos del pago;
operación, API y la decisión sobre los webhooks en
[COLAS-Y-REINTENTOS.md](../desarrollo/COLAS-Y-REINTENTOS.md).

- **Puerto `ColaTrabajos`** (domain): `encolar`, `iniciar(procesador)`,
  `estado`, `disponible` y `cerrar`. Ni domain ni application importan
  BullMQ ni ioredis.
- **`ColaTrabajosBullMQ`** (infrastructure, patrón del motor de cmv-reguard):
  - una conexión para las colas y el PING con `enableOfflineQueue: false`:
    si Redis no está, encolar falla al instante y el correo sale directo
    (`correoEnCola` en application);
  - otra para los workers con `maxRetriesPerRequest: null`;
  - las dos con `retryStrategy` infinita (tope 10 s) y un listener de
    `error` que registra a lo más una vez por minuto: un Redis caído no
    tumba el proceso;
  - `attempts` y `backoff: exponential` (`COLA_INTENTOS`, `COLA_BACKOFF_MS`),
    `removeOnComplete`/`removeOnFail` con `count` (100 y 200) y
    `concurrency` (`COLA_CONCURRENCIA`).
- **`ColaTrabajosEnMemoria`**: sin Redis, síncrona y de un intento (solo la
  usa el reintento manual); en los tests simula los reintentos.
- **Agotados:** `crearProcesadorTrabajos` escribe `trabajo_fallido` en el
  último intento fallido, antes de devolverle el error a BullMQ. Un
  reintento manual lleva `trabajoFallidoId` y, si vuelve a fallar, actualiza
  esa fila en vez de crear otra (el `markJobFailureFailedAgain` de
  cmv-reguard).
- **El correo encolado lleva su `plantilla`:** el texto se arma al enviarlo,
  con la plantilla vigente.
- **Los webhooks no pasan por la cola:** ya tienen reintentos durables en
  `proveedor_webhook_entrega` + `job:webhooks`; moverlos duplicaría el
  mecanismo.
