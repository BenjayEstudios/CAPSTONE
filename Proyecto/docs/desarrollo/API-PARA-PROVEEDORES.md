# API para proveedores (KAN-228)

Nivel 3 de la escalera de integración de
[INCORPORACION-DE-PROVEEDORES.md](../negocio/INCORPORACION-DE-PROVEEDORES.md):
el sistema del proveedor (ERP, punto de venta, una planilla con macros)
**se conecta a Cotizapp** con un token que emite Cotizapp. Nunca pedimos
claves del sistema del proveedor ni entramos a él. Con la API actualiza cupo,
precio y estado de sus ofertas; con el webhook recibe un aviso por cada venta.

Base: `https://<dominio>/api/integracion/v1` en producción (Nginx pasa `/api`
al backend) y `http://localhost:8000/integracion/v1` en local.

## 1. Obtener el token

1. Entrar al ecommerce con una cuenta del proveedor que tenga
   `publicar_precio_stock` en **total** (el rol `proveedor` del seed lo tiene)
   → **Panel → Integraciones → Crear token**.
2. El token (`ctz_` + 43 caracteres) se muestra **una sola vez**, con botón
   copiar. Cotizapp guarda solo su SHA-256 y el prefijo (`ctz_Ab12Cd34`) para
   reconocerlo; si se pierde, se revoca y se crea otro.
3. Hasta 10 tokens activos por proveedor (uno por sistema). Revocar corta el
   acceso al instante. Crear y revocar quedan en `auditoria_log`.

Se manda en cada request: `Authorization: Bearer ctz_...`. El JWT de una
sesión **no** sirve en `/integracion/v1`, y el token de API no sirve en el
resto de la API.

| Respuesta | Cuándo |
|---|---|
| 401 `TOKEN_INVALIDO` | Sin token, formato distinto de `ctz_...` o token desconocido |
| 401 `TOKEN_REVOCADO` | El token fue revocado |
| 403 `PROVEEDOR_SUSPENDIDO` | La cuenta del proveedor está suspendida |
| 429 `RATE_LIMIT` | Superó el límite; trae `Retry-After` (segundos) |

## 2. Endpoints

Todo ocurre sobre la organización **del token**: no hay forma de nombrar otra
organización, y una oferta ajena responde igual que una inexistente.

```bash
TOKEN=ctz_...   # el que copiaste del panel
API=http://localhost:8000/integracion/v1

# ¿De quién es este token?
curl -s $API/yo -H "Authorization: Bearer $TOKEN"
# {"organizacionId":2,"estado":"activa","token":{"nombre":"ERP bodega","prefijo":"ctz_Ab12Cd34"}}

# Mis ofertas (?estado=borrador|publicada|pausada &q=texto &pagina &tamano<=100, default 50)
curl -s "$API/ofertas?estado=publicada&tamano=100" -H "Authorization: Bearer $TOKEN"
# {"items":[{"ofertaId":1,"productoId":1,"sku":"ACE-0001","ean":null,"producto":"Aceite vegetal maravilla",
#   "formato":"Bidón 5 L","unidadesPorCaja":4,"precioPorCaja":49960,"cajasDisponibles":40,
#   "estado":"publicada","actualizadaEn":"..."}],"total":13,"pagina":1,"tamano":100}

# Actualizar en lote (hasta 100 cambios)
curl -s -X PATCH $API/ofertas -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{
  "ofertas": [
    { "sku": "ACE-0001", "cajasDisponibles": 20, "motivo": "Cupo de diciembre" },
    { "ofertaId": 3, "cajasDisponibles": null },
    { "ean": "7801234567890", "precioPorCaja": 15990, "estado": "publicada" }
  ]}'
```

Cada cambio del lote:

- identifica la oferta con **uno** de `ofertaId`, `sku` o `ean` (los dos
  últimos son del producto del catálogo maestro);
- cambia al menos uno de `cajasDisponibles` (el **cupo Cotizapp**; `null` =
  disponible sin cifra), `precioPorCaja` (entero CLP, precio de una caja) y
  `estado` (`publicada` | `pausada`); `motivo` es opcional (hasta 80).

Se aplican **las mismas reglas que la edición en el panel**
(`aplicarCambiosOferta`): publicar exige proveedor activo
(`PROVEEDOR_NO_ACTIVO`), una publicada no puede quedar sobre el tope de
precio por unidad (`PRECIO_SOBRE_TOPE`), un precio sobre el tope en una
pausada abre el caso de moderación, y cada cambio de precio o cupo va a
`oferta_precio_historial` con el motivo y el prefijo del token
(`Cupo de diciembre (API ctz_Ab12Cd34)`). Además cada oferta cambiada deja
una fila en `auditoria_log` (`entidad = oferta`, `datos_despues.origen =
api_integracion`, con el id y prefijo del token). El autor que queda
registrado es quien creó el token.

Cada cambio es independiente: uno que falla no deshace los demás. La
respuesta es 200 con el resultado de cada uno, en el mismo orden:

```json
{ "actualizadas": 2, "fallidas": 1, "resultados": [
  { "indice": 0, "ok": true, "oferta": { "ofertaId": 1, "cajasDisponibles": 20, "...": "..." }, "revisionPrecio": null },
  { "indice": 1, "ok": true, "oferta": { "...": "..." }, "revisionPrecio": null },
  { "indice": 2, "ok": false, "error": { "code": "OFERTA_NO_ENCONTRADA", "message": "No tienes una oferta con ese identificador" } } ] }
```

Un body mal formado (sin `ofertas`, vacío o con más de 100) es 400
`VALIDACION` para todo el lote. Crear ofertas nuevas no está en la API: se
hace en el panel o por Excel (KAN-227).

## 3. Webhook: aviso de cada venta

En **Panel → Integraciones** se guarda la URL (https) y Cotizapp genera el
secreto (`whsec_...`), que se puede ver, copiar y regenerar. "Enviar evento de
prueba" manda un evento `prueba` en el momento y muestra si llegó.

Cuando una orden con productos del proveedor queda **pagada**, se encola un
POST `venta.pagada` por proveedor con webhook activo. Cabeceras:

| Cabecera | Valor |
|---|---|
| `X-Cotizapp-Evento` | `venta.pagada` o `prueba` |
| `X-Cotizapp-Firma` | `sha256=` + HMAC-SHA256 (hex) del cuerpo exacto con el secreto |
| `X-Cotizapp-Entrega` | id de la entrega (igual en todos sus reintentos) |
| `X-Cotizapp-Intento` | 1, 2, 3... |

```json
{ "id": "evt_Y1JIAsRZa5Y1tN-5", "evento": "venta.pagada", "creadoEn": "2026-12-10T12:17:11.329Z",
  "datos": { "ordenId": 12, "folio": "CM-90012", "envioId": 22, "pagadaEn": "2026-12-10T12:17:11.000Z",
    "modalidad": "despacho", "comuna": "Providencia", "region": "Metropolitana de Santiago", "plazoHoras": 24,
    "lineas": [ { "productoId": 1, "sku": "ACE-0001", "ean": null, "producto": "Aceite vegetal maravilla",
      "formato": "Bidón 5 L", "ofertaId": 1, "cajas": 2, "precioPorCaja": 49960, "total": 99920 } ],
    "subtotal": 99920, "costoDespacho": 4990, "moneda": "CLP" } }
```

**Qué datos van y por qué.** Solo lo necesario para descontar stock y
preparar el despacho: folio, sus propias líneas (no las de otros
proveedores de la misma orden), subtotal, costo de despacho y **comuna y
región** de despacho (o del punto de retiro). No van nombre, correo,
teléfono, RUT ni dirección exacta del comprador: son datos personales (Ley
19.628, y la 21.719 que la reemplaza) y el webhook sale a un sistema que
Cotizapp no controla, con reintentos durante horas. La dirección completa y
el contacto los ve el proveedor en **Panel → Órdenes**, con su sesión, como
hasta ahora.

**Verificar la firma** (Node; calcular sobre el cuerpo crudo, antes de
parsear el JSON):

```js
import { createHmac, timingSafeEqual } from "node:crypto";

function firmaValida(secreto, cuerpoCrudo, cabecera) {
  const esperada = Buffer.from("sha256=" + createHmac("sha256", secreto).update(cuerpoCrudo).digest("hex"));
  const recibida = Buffer.from(cabecera ?? "");
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
}
// Express: app.post("/cotizapp/ventas", express.raw({ type: "application/json" }), (req, res) => {
//   if (!firmaValida(process.env.COTIZAPP_SECRETO, req.body, req.get("X-Cotizapp-Firma"))) return res.sendStatus(401);
//   const evento = JSON.parse(req.body);   // descartar si evento.id ya se proceso
//   res.sendStatus(200);                   // responder rapido y procesar despues
// });
```

**Entrega y reintentos.** Cuenta como entregada una respuesta **2xx** en
menos de 10 s (`WEBHOOK_TIMEOUT_MS`). No se siguen redirecciones (un 3xx es
fallo). Se intenta una vez al pagar, sin hacer esperar al comprador; si
falla, se reintenta (con la cola de Redis, KAN-237, a la hora exacta; si
no, el job `job:webhooks` cada minuto) con espera exponencial: 1, 2, 4, 8,
16, 32, 64, 128, 256 minutos (tope 6 h por espera), **10 intentos** (unas
8,5 h en total); después la entrega queda `fallida` y se ve en el panel. El
evento `prueba` tiene un solo intento. Puede llegar dos veces el mismo
evento (por ejemplo, si el sistema respondió tarde): deduplicar por `id`.

Un fallo del webhook nunca afecta el pago: el aviso se encola después de
confirmar la orden y el envío no se espera.

## 4. Límites

| Límite | Valor | Dónde se cambia |
|---|---|---|
| Solicitudes por token | 120 por minuto | `INTEGRACION_RATE_LIMIT_MAX`, `INTEGRACION_RATE_LIMIT_WINDOW_SEC` |
| Solicitudes por IP a `/integracion/v1` | 600 por minuto | código (`routes/integracion/api-v1.ts`) |
| Cambios por lote | 100 (body hasta 256 KB) | `MAX_OFERTAS_POR_LOTE` |
| Tokens activos | 10 por proveedor | `MAX_TOKENS_ACTIVOS` |
| Timeout del webhook | 10 s | `WEBHOOK_TIMEOUT_MS` |

Los contadores de solicitudes viven en memoria de cada instancia del
backend (igual que el resto del rate limit, ver `lib/rate-limit.ts`).

## 5. Operación y seguridad

- **Job**: sin scheduler; programarlo cada minuto por cron en el droplet:
  `* * * * * cd /app && pnpm --filter=@cotizapp/backend job:webhooks`.
  Imprime `{"procesadas","entregadas","reprogramadas","fallidas","errores"}`.
  Se puede correr en paralelo con el backend: cada entrega se toma con un
  UPDATE condicional y nunca se envía dos veces a la vez; una que quedó a
  medias (proceso caído) se retoma a los 5 minutos. Con `REDIS_URL`
  (KAN-237) los intentos los despacha la cola `webhooks` y este job solo
  barre las huérfanas (vencidas hace más de 5 minutos): ver
  [COLAS-Y-REINTENTOS.md](COLAS-Y-REINTENTOS.md#webhooks-outbox--cola).
- **SSRF**: la URL la escribe el proveedor, así que el backend solo llama a
  `https://` y rechaza hosts que resuelven a direcciones privadas, loopback o
  link-local (169.254.169.254). Queda una ventana entre resolver y conectar
  (DNS rebinding) que no se cubre; aceptado para el alcance actual.
- **Desarrollo**: `WEBHOOK_PERMITIR_RED_LOCAL=true` acepta `http://` y la red
  local para probar con un receptor en el mismo computador. El backend no
  arranca con esa variable si `NODE_ENV=production`.
- El secreto del webhook se guarda legible (hay que firmar con él); el token
  de API no (solo su hash). Ninguno de los dos va a `auditoria_log`.

Colección de Postman: carpeta **Integraciones del proveedor (KAN-228)** en
[postman/](postman/README.md). Historia del cambio:
[2026-12-10-api-para-proveedores-con-token](../cambios/2026-12-10-api-para-proveedores-con-token.md).
