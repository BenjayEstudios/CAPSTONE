# API de órdenes de venta del proveedor

Contrato de los endpoints del 2026-12-12 (revisión para la presentación):
filtros de **Órdenes de venta**, detalle de un pedido, badge y aviso de
nueva orden, anulación de productos con reembolso y correo al comprador por
cada cambio de estado. Los usa el panel web del proveedor (ecommerce) y la
app mobile.

- **Auth:** `Authorization: Bearer <JWT>` de un usuario de una organización
  **proveedor** activa, con permiso `ver_ordenes_propias`.
  - Proveedor en revisión: 403 `PROVEEDOR_EN_REVISION` (KAN-259).
  - Cliente o admin en las rutas `/proveedor/ventas/*`: 403 `SOLO_PROVEEDORES`.
- **Errores:** `{ "error": { "code": "...", "message": "...", "detalle"?: {...} } }`.
  Validación: 400 `VALIDACION`.
- **Fechas:** ISO 8601 en UTC. Montos: enteros en CLP.
- Lógica de reembolso: [`../decisiones/REEMBOLSOS-Y-ANULACIONES.md`](../decisiones/REEMBOLSOS-Y-ANULACIONES.md).

## GET /proveedor/ventas (filtros nuevos, aditivo)

Query, todo opcional y combinable (Y):

| Parámetro | Tipo | Qué filtra |
|---|---|---|
| `estado` | `por_despachar \| en_preparacion \| listo_retiro \| despachado \| entregado \| cancelado` | Estado del envío (como antes). |
| `desde`, `hasta` | `AAAA-MM-DD` | Día de pago (o de creación) en hora de Chile, ambos inclusive. `hasta < desde` = 400. |
| `cliente` | entero | `organizacionId` del comprador (de `facetas.clientes`). |
| `comuna` | texto (≤ 80) | Nombre exacto de la comuna de entrega o del punto de retiro (de `facetas.comunas`). |
| `folio` | texto (≤ 16) | Parte del folio (`CM-91`). |
| `q` | texto (≤ 80) | Folio, nombre del cliente o nombre de un producto del envío. |
| `pagina`, `tamano` | entero | Como antes (tamaño máx. 100). |

Un texto vacío equivale a no filtrar. `conteo` respeta todos los filtros
menos `estado` (los chips muestran cuántas hay en cada estado con el resto de
filtros aplicado).

Respuesta (campos nuevos marcados):

```json
{
  "items": [{
    "envioId": 1, "ordenId": 100, "folio": "CM-100",
    "clienteId": 4,                       // nuevo
    "cliente": "El Fogón", "modalidad": "despacho", "comuna": "Ñuñoa",
    "fecha": "2026-12-11T15:00:00.000Z",
    "lineas": 2,                          // ahora: solo vigentes
    "cajas": 5,                           // ahora: solo vigentes
    "lineasAnuladas": 1,                  // nuevo
    "monto": 18070, "estado": "por_despachar", "ordenEstado": "pagada",
    "siguiente": "en_preparacion"
  }],
  "conteo": { "por_despachar": 2, "entregado": 11 },
  "facetas": {                            // nuevo
    "clientes": [{ "id": 4, "nombre": "El Fogón" }],
    "comunas": ["La Florida", "Ñuñoa"]
  },
  "pagina": 1, "tamano": 50, "total": 13, "totalPaginas": 1
}
```

## GET /proveedor/ventas/resumen

Para el badge de "Órdenes" y de "Mi panel", y para el aviso de nueva orden.
Pensado para consultarse cada 30 a 60 s (el ecommerce usa 45 s y pausa con
la pestaña oculta).

```json
{
  "porDespachar": 2,
  "enPreparacion": 1,
  "pendientes": 3,
  "ultima": { "envioId": 41, "ordenId": 120, "folio": "CM-91043", "cliente": "El Fogón", "fecha": "2026-12-12T13:05:00.000Z" }
}
```

- `porDespachar` es el número del badge ("por preparar").
- `ultima` es `null` si nunca vendió. Hay una orden nueva cuando
  `ultima.envioId` es mayor que el último que vio el cliente; la primera
  consulta solo fija la referencia, no avisa.
- No cuenta órdenes reembolsadas ni sin pagar.

## GET /proveedor/ventas/:envioId

Detalle completo de la parte del proveedor en una orden. `:envioId` es el
`envioId` de la lista. Un envío de otro proveedor o inexistente: 404
`ENVIO_NO_ENCONTRADO`.

```json
{
  "envioId": 1, "ordenId": 100, "folio": "CM-100",
  "estado": "en_preparacion", "ordenEstado": "en_preparacion", "estadoPago": "pagado",
  "modalidad": "despacho", "plazoHoras": 48,
  "creadaEn": "...", "pagadoEn": "...", "actualizadoEn": "...", "requiereFactura": false,
  "siguiente": "despachado",
  "puedeAnular": true,
  "cliente": {
    "organizacionId": 4, "nombre": "El Fogón", "razonSocial": "El Fogón SpA", "rut": "76111222-8",
    "email": "compras@fogon.cl", "telefono": "+56 2 2274 5566",
    "contacto": { "nombre": "Ana Rojas", "email": "ana@fogon.cl", "telefono": null }
  },
  "direccionEntrega": { "calle": "Av. Irarrázaval", "numero": "1234", "complemento": null, "referencia": null, "comunaNombre": "Ñuñoa", "regionNombre": "Región Metropolitana" },
  "puntoRetiro": null,
  "courier": null,
  "lineas": [
    { "id": 11, "ofertaId": 5, "productoId": 9, "nombreProducto": "Aceite maravilla", "formato": "Bidón 5 L",
      "precioUnitario": 18990, "cantidad": 3, "totalLinea": 56970, "anulada": null },
    { "id": 12, "ofertaId": 6, "productoId": 10, "nombreProducto": "Arroz grado 1", "formato": "Bolsa 1 kg",
      "precioUnitario": 12490, "cantidad": 1, "totalLinea": 12490,
      "anulada": { "en": "...", "motivo": "sin_stock", "motivoTexto": "Sin stock", "detalle": null } }
  ],
  "montos": {
    "productos": 56970,          // subtotal vigente (sin lo anulado)
    "anulado": 12490,
    "despacho": 4990,
    "despachoDevuelto": 0,       // = despacho si se anuló todo
    "comisionPct": "8.00",
    "comision": 4558,
    "recibes": 57402,            // productos + despacho - comisión; 0 si el envío se canceló
    "liquidacion": null          // { "id": 7, "estado": "pendiente" | "pagada" } cuando ya se liquidó
  },
  "documentos": [
    { "id": 1, "tipoDte": 39, "tipoNombre": "BOLETA ELECTRONICA", "folio": 10, "total": null, "emitidoEn": "...", "pdfUrl": null },
    { "id": 2, "tipoDte": 52, "tipoNombre": "GUIA DE DESPACHO ELECTRONICA", "folio": 3, "total": 61960, "emitidoEn": "...", "pdfUrl": "/documentos-tributarios/2/pdf" },
    { "id": 5, "tipoDte": 61, "tipoNombre": "NOTA DE CREDITO ELECTRONICA", "folio": 1, "total": 12490, "emitidoEn": "...", "pdfUrl": "/documentos-tributarios/5/pdf" }
  ],
  "historial": [
    { "fecha": "...", "tipo": "creada", "texto": "Orden creada", "usuario": null },
    { "fecha": "...", "tipo": "pagada", "texto": "Pago aprobado: te llegó la orden", "usuario": null },
    { "fecha": "...", "tipo": "estado", "estado": "en_preparacion", "texto": "En preparación", "usuario": "Pedro Soto" },
    { "fecha": "...", "tipo": "anulacion", "texto": "Anulaste 1 producto (Sin stock) · se devuelven $12.490", "usuario": "Pedro Soto" },
    { "fecha": "...", "tipo": "correo", "texto": "Avisamos al comprador por correo (productos anulados)", "usuario": "Pedro Soto" }
  ],
  "calificacion": null           // { "puntaje": 1..5, "comentario": "...", "creadaEn": "..." } si el comprador calificó
}
```

- `tipo` del historial: `creada | pagada | estado | anulacion | courier | correo | calificacion`.
- Documentos: la boleta o factura es de toda la orden; si la orden tiene
  otros proveedores, `total` y `pdfUrl` van en `null`. La guía y las notas de
  crédito de las anulaciones son del envío y se descargan con el mismo JWT
  (`GET /documentos-tributarios/:id/pdf` ahora acepta notas de crédito ligadas
  a un envío del proveedor).
- El cambio de estado sigue siendo `PATCH /ordenes/envios/:id/estado`, con
  `siguiente` como destino.

## POST /proveedor/ventas/:envioId/anular

Anula una o más líneas de la parte del proveedor antes de despacharla.

Body:

```json
{ "lineas": [12], "motivo": "sin_stock", "detalle": "opcional, ≤ 200; obligatorio si motivo = otro" }
```

`motivo`: `sin_stock | producto_danado | error_precio | otro`.

Respuesta 201:

```json
{
  "envioId": 1, "ordenId": 100, "folio": "CM-100",
  "estado": "en_preparacion",          // "cancelado" si no le quedan líneas
  "ordenEstado": "en_preparacion",
  "lineasAnuladas": [12],
  "monto": 12490,                      // lo que se devuelve: líneas + despacho si se anuló todo
  "despachoDevuelto": 0,
  "subtotal": 56970,                   // nuevo subtotal del envío
  "comision": 4558,                    // nueva comisión del envío
  "reembolso": {
    "resultado": "ok",                 // "ok" | "error" | "omitido" (monto 0)
    "notaCredito": { "id": 5, "folio": 1, "total": 12490 },
    "devolucionPasarela": "ok"         // "ok" | "error" | "no_integrada"
    // con resultado "error": notaCredito null, devolucionPasarela null y "error": "<mensaje>"
  },
  "correo": "ok"                        // "ok" | "error" | "omitido"
}
```

La anulación queda guardada aunque el reembolso o el correo fallen; en ese
caso el admin completa el reembolso desde **Reembolsos** del admin-site.

Errores:

| Código HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `VALIDACION` | Sin líneas, motivo desconocido, `otro` sin detalle, detalle > 200. |
| 400 | `LINEA_INVALIDA` | Alguna línea no es de este envío (`detalle.lineas`). |
| 404 | `ENVIO_NO_ENCONTRADO` | El envío no existe o es de otro proveedor. |
| 409 | `LINEA_YA_ANULADA` | Alguna línea ya estaba anulada (`detalle.lineas`). |
| 409 | `ENVIO_NO_ANULABLE` | El envío ya salió (despachado, listo para retiro, entregado o cancelado). |
| 409 | `ORDEN_NO_PAGADA` | La orden no está pagada. |
| 409 | `ORDEN_REEMBOLSADA` | La orden ya se reembolsó entera. |

## PATCH /ordenes/envios/:id/estado (cambios)

- Después de cambiar el estado se envía un correo al comprador con el estado
  actual (plantilla `estado_pedido`). La respuesta suma
  `"correoComprador": "ok" | "error" | "omitido"`; un correo fallido no
  cambia el resultado del cambio de estado y queda en `auditoria_log`
  (operación `correo_estado_envio`).
- Un **proveedor** ya no puede pasar su envío a `cancelado` por esta ruta:
  409 `USAR_ANULACION` (debe anular sus productos, que reembolsa al
  comprador). El admin sí puede.

## Calificaciones

Sin cambios de contrato: `GET /calificaciones/recibidas` (KAN-200) sigue
siendo la fuente de la pestaña **Calificaciones**; cada ítem trae
`ordenEnvioId`, que es el `envioId` del detalle
(`GET /proveedor/ventas/:envioId`). El detalle trae la calificación del envío
en `calificacion`.
