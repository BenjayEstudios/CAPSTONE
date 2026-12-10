# API para proveedores con token propio y aviso de cada venta

**Fecha:** 2026-12-10 · **Épica:** KAN-88 · **Ticket:** KAN-228

## Qué cambió

El nivel 3 de la escalera de integración de
[INCORPORACION-DE-PROVEEDORES.md](../negocio/INCORPORACION-DE-PROVEEDORES.md)
pasa de propuesta a sistema funcionando:

- **Tokens de API emitidos por Cotizapp.** En el panel del proveedor
  (ecommerce, pestaña nueva **Integraciones**) se crean, listan y revocan
  tokens `ctz_...`. El token completo se muestra una sola vez; la base guarda
  solo su SHA-256 y un prefijo visible. Crear y revocar quedan en
  `auditoria_log`. Requiere `publicar_precio_stock` en nivel total.
- **API de integración `/integracion/v1`**, autenticada con el token (no con
  el JWT): `GET /yo`, `GET /ofertas` (con SKU y EAN) y `PATCH /ofertas` en
  lote (hasta 100) para cupo (`cajasDisponibles`, null = sin cifra), precio
  por caja y estado (publicada | pausada), identificando cada oferta por id,
  SKU o EAN. Límite de 120 solicitudes por minuto por token.
- **Aviso de venta por webhook.** El proveedor configura una URL https y
  recibe un secreto. Cuando una orden con productos suyos queda pagada se
  encola un `venta.pagada` firmado (`X-Cotizapp-Firma: sha256=<HMAC>`), se
  intenta enviar al momento y el job nuevo `job:webhooks` reintenta con
  backoff exponencial hasta 10 intentos. El panel muestra las últimas
  entregas y permite enviar un evento de prueba.
- Guía para el informático del proveedor:
  [API-PARA-PROVEEDORES.md](../desarrollo/API-PARA-PROVEEDORES.md), y una
  carpeta nueva en la colección de Postman.

## Por qué así

- **El token lo emite Cotizapp.** Es la condición de la estrategia de
  incorporación: nunca pedimos claves del ERP del proveedor ni entramos a
  su sistema; él decide qué publica. Guardar solo el hash hace que una fuga
  de la base no entregue tokens usables.
- **Las mismas reglas que el panel.** `actualizarOferta` se partió en
  `aplicarCambiosOferta` (tope de precio por unidad, proveedor activo para
  publicar, historial, caso de moderación), que usan el `PATCH /ofertas/:id`
  y la API. El comportamiento del panel no cambió (sus tests siguen
  iguales). La API agrega una fila de `auditoria_log` por oferta con el
  token que hizo el cambio, y el autor en el historial es quien creó el
  token.
- **Lote con resultado por cambio.** Un ERP manda su lista completa; que una
  línea mal identificada tumbe las otras 99 obligaría a reintentar todo. Cada
  cambio se aplica solo y la respuesta dice cuál falló y por qué.
- **El pago no depende del webhook.** El enganche es uno solo: en `alPagar`
  del retorno de la pasarela, después de los correos, `avisarVentaPagada`
  encola (un INSERT) y lanza el primer envío sin esperarlo; nunca lanza. Se
  probó con el receptor caído: el retorno respondió 303 aprobado en 61 ms.
  Checkout, pasarelas, correos y liquidaciones no cambiaron.
- **Sin datos personales del comprador en el webhook.** Va solo lo que
  sirve para descontar stock y despachar: folio, las líneas de ESE
  proveedor (no las de otros de la misma orden), subtotal, despacho y comuna
  y región. El webhook sale a un sistema que no controlamos, con reintentos
  durante horas; nombre, contacto y dirección exacta los ve el proveedor en
  su panel con su sesión (Ley 19.628 y su reemplazo, la 21.719).
- **Cola en la base, no en memoria.** Sobrevive a un reinicio y el job
  puede correr en paralelo con el backend: cada entrega se toma con un
  UPDATE condicional, y la que quedó a medias se retoma a los 5 minutos. El
  cuerpo se guarda como texto (no JSON) porque la firma se calcula sobre los
  bytes exactos.
- **SSRF.** La URL la escribe el proveedor: el emisor solo llama a https,
  rechaza hosts que resuelven a la red local y no sigue redirecciones.
  `WEBHOOK_PERMITIR_RED_LOCAL=true` lo relaja para desarrollo y está
  prohibido con `NODE_ENV=production`.

## Cambios de API

Nuevos (todos aditivos):

| Método y ruta | Auth | Qué hace |
|---|---|---|
| `GET/POST /proveedor/integracion/tokens` | JWT + `publicar_precio_stock` total | Listar / crear token (201 con el token una vez, `no-store`) |
| `DELETE /proveedor/integracion/tokens/:id` | idem | Revocar (204; ajeno o ya revocado 404) |
| `GET/PUT /proveedor/integracion/webhook` | idem | Ver / configurar URL y activo |
| `POST /proveedor/integracion/webhook/secreto` | idem | Regenerar el secreto |
| `POST /proveedor/integracion/webhook/prueba` | idem | Enviar un evento `prueba` y devolver la entrega |
| `GET /proveedor/integracion/webhook/entregas` | idem | Últimas 20 entregas |
| `GET /integracion/v1/yo` | token `ctz_` | Organización del token |
| `GET /integracion/v1/ofertas` | token | Ofertas con SKU/EAN |
| `PATCH /integracion/v1/ofertas` | token | Cupo, precio y estado en lote |

`OfertaProveedorDto.producto` suma `ean` (opcional, aditivo).
`OfertaRepository` suma `buscarDeProveedorPorCodigo` y un parámetro opcional
`auditoria` en `actualizar`. Variables de entorno nuevas, todas con default:
`INTEGRACION_RATE_LIMIT_MAX` (120), `INTEGRACION_RATE_LIMIT_WINDOW_SEC` (60),
`WEBHOOK_TIMEOUT_MS` (10000), `WEBHOOK_PERMITIR_RED_LOCAL` (false).

## Migración

`0005_kan228_api_proveedores.sql`: crea `proveedor_api_token`,
`proveedor_webhook` y `proveedor_webhook_entrega` (todas con PK, sin tocar
tablas existentes). Detalle en
[MODELO-DE-DATOS.md](../arquitectura/MODELO-DE-DATOS.md#integración-de-proveedores-kan-228).
Se generó en paralelo con otra `0005` (KAN-230): quien integre renumera y
ajusta el journal. `DataBase/init/01-schema.sql` y `02-seed.sql` **no** se
regeneraron en este cambio: hay que correr
`packages/infrastructure/scripts/generar-schema-init.sh` al integrar.

**Al integrar (rama `integracion-kan227-230`):** esta quedó como `0005` y la
de inventario (KAN-230) pasó a `0006`; `DataBase/init/01-schema.sql` y
`02-seed.sql` se regeneraron con las dos. Además, `aplicarCambiosOferta` dejó
de tener las reglas adentro: ahora es la composición de
`prepararCambiosValidados` (las reglas, sin escribir, compartidas con la
importación desde Excel de KAN-227) y `guardarCambiosOferta` (escribe con el
historial y la fila de auditoría opcional, que también usa "Igualar cupo" de
KAN-230). La firma y el comportamiento no cambiaron.

## Cómo se probó

- Tests: casos de uso (`integracion.use-cases.test.ts`,
  `aviso-venta.use-cases.test.ts`: tokens, autenticación, lote, aislamiento,
  firma, backoff, abandono, job), rutas (`routes/integracion/integracion.test.ts`:
  401/403, revocado, aislamiento entre organizaciones, límite por token),
  repositorios contra MySQL (`test/integracion.repository.test.ts`), emisor
  contra un servidor HTTP local y el spec Karma de la página.
- Prueba real en una base local con migraciones y seed, backend con
  `PASARELA=simulada`: token creado como Los Andes, cupo actualizado por
  curl, webhook a un receptor local, compra de El Fogón con Los Andes y
  Valle Central (llegó un solo aviso, con la línea de Los Andes, firma
  válida), compra con el receptor caído (pago aprobado, entrega pendiente,
  `job:webhooks` la entregó al segundo intento) y token revocado (401).
- Se encontró y corrigió en el camino: un `datetime` sin fracción redondea
  los milisegundos, y una entrega encolada "para ahora" podía quedar medio
  segundo en el futuro y saltarse el envío inmediato. Las fechas de la cola
  se truncan al segundo; hay un test que lo cubre.

## Archivos

- `packages/domain/src/dtos/integracion.dto.ts`, `repositories/integracion.repository.ts`, `services/emisor-webhook.ts`; `dtos/oferta.dto.ts` y `repositories/oferta.repository.ts` (ean, búsqueda por código, auditoría opcional).
- `packages/application/src/use-cases/integracion.use-cases.ts`, `aviso-venta.use-cases.ts` (+ tests); `ofertas.use-cases.ts` (`aplicarCambiosOferta`).
- `packages/infrastructure/src/db/schema/proveedor-{api-token,webhook,webhook-entrega}.schema.ts`, `repositories/integracion.repository.ts`, `webhook/emisor-webhook-fetch.ts` (+ test), `repositories/oferta.repository.ts`, `migrations/0005_kan228_api_proveedores.sql` y su snapshot, `test/integracion.repository.test.ts`.
- `apps/backend/src/routes/integracion/` (nuevo), `plugins/auth.ts`, `lib/integracion.ts` (nuevo), `lib/rate-limit.ts`, `routes/pagos/index.ts`, `jobs/webhooks.ts` (nuevo), `config/env.ts`, `server/app.ts`, `types/fastify.d.ts`, `routes/index.ts`, `package.json`.
- `apps/ecommerce/src/app/features/proveedor/integraciones.*` (nuevo), `core/proveedor/integraciones.service.ts` (nuevo), `panel-proveedor.component.ts`, `app.routes.ts`.
- `DataBase/dbDiagram.sql`; docs: `desarrollo/API-PARA-PROVEEDORES.md` (nuevo), `desarrollo/README.md`, `desarrollo/postman/`, `arquitectura/MODELO-DE-DATOS.md`, `arquitectura/ARQUITECTURA.md`, `negocio/INCORPORACION-DE-PROVEEDORES.md`, READMEs de `apps/backend`, `apps/ecommerce` y los tres paquetes, `CLAUDE.md`.

## Pendiente

- Programar `job:webhooks` cada minuto en el droplet (Infraestructura).
- Regenerar `DataBase/init/` y renumerar la migración al integrar con KAN-230.
- La página Integraciones se probó con Karma y el build de producción, no
  abriéndola en un navegador.
- Fuera de alcance: crear ofertas por la API, más eventos (envío despachado,
  reembolso), rotación automática de secretos y protección contra DNS
  rebinding.
