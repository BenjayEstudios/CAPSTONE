# Reembolsos y anulaciones

Cómo se devuelve dinero en Cotizapp y qué pasa cuando un proveedor no puede
entregar parte de un pedido. Decidido el 2026-12-12 (revisión de Samuel para
la presentación). El cambio que lo implementa está en
[`../cambios/2026-12-12-ordenes-del-proveedor.md`](../cambios/2026-12-12-ordenes-del-proveedor.md)
y el contrato de la API en
[`../desarrollo/API-ORDENES-PROVEEDOR.md`](../desarrollo/API-ORDENES-PROVEEDOR.md).

## Cómo funcionaba el reembolso antes (KAN-120, KAN-148, KAN-233)

- **Solo el admin reembolsaba**, desde **Reembolsos** del admin-site
  (`POST /ordenes/:id/reembolsos`, permiso `emitir_reembolso` total), por un
  monto total o parcial y con un motivo.
- **Cada reembolso es una nota de crédito** (DTE 61, simulado) contra la
  boleta o factura de la orden. No hay tabla de reembolsos: lo reembolsado es
  la suma de las notas de crédito de la orden.
- **Después de guardar la nota, se devuelve el dinero** por la pasarela con
  que se pagó (Webpay, PayPal o la simulada). Si la pasarela falla, la nota
  queda y la devolución queda en `error` para reintentarla a mano; el
  resultado va a `auditoria_log` (`devolucion_pasarela`).
- **Reembolso total** (lo acumulado llega a `orden.total`): la orden pasa a
  `reembolsada` y el pago a `reembolsado`. Uno parcial no cambia el estado.
- **Cada reembolso abre un caso de moderación** `reembolso` (KAN-155).
- **No tocaba envíos ni liquidaciones.** Además, un proveedor podía pasar su
  envío a `cancelado` por `PATCH /ordenes/envios/:id/estado` sin que el
  comprador recibiera nada de vuelta.

## Decisión: anular productos por motivo

El proveedor puede anular **una o más líneas completas** de su parte del
pedido, con un motivo:

| Motivo | Cuándo |
|---|---|
| `sin_stock` | No le queda el producto. |
| `producto_danado` | Lo que tiene no está en condiciones. |
| `error_precio` | El precio publicado estaba mal. |
| `otro` | Cualquier otra cosa; exige un detalle (hasta 200 caracteres). |

### Cuándo se puede

- **Solo antes de que el pedido salga:** envío `por_despachar` o
  `en_preparacion`. Después (despachado, listo para retiro, entregado) ya no:
  eso es una devolución de producto, que queda fuera del MVP.
- **Solo con la orden pagada** y no reembolsada entera.
- **Líneas completas**, no cantidades parciales: es lo más simple de explicar
  al comprador y de cuadrar con el DTE. Anular 2 de 5 cajas queda pendiente.

### Qué pasa, en orden

1. **Una transacción** que bloquea envío y orden marca las líneas
   (`orden_linea.anulada_en`, `motivo_anulacion`, `detalle_anulacion`; la
   línea se conserva con su cantidad y total), recalcula el envío y la orden,
   y deja `anular_lineas` en `auditoria_log`. El recálculo:
   - **Envío:** `subtotal` = suma de las líneas vigentes y `comision_monto` =
     `round(subtotal × comision_pct / 100)`, la misma fórmula del checkout.
   - **Envío sin líneas vigentes:** pasa a `cancelado`.
   - **Orden:** `comision_total` baja en la diferencia y el estado se
     recalcula con la regla de siempre (`estadoOrdenDesdeEnvios`).
   - **`orden.subtotal` y `orden.total`** no cambian: son lo que se cobró. Lo
     devuelto se lee de las notas de crédito.
2. **Reembolso parcial por el flujo existente** (`crearReembolso`):
   - Se emite la nota de crédito y se devuelve el dinero en la pasarela del
     pago, se abre el caso de moderación y se audita, como cualquier
     reembolso.
   - **Monto:** el total de las líneas anuladas, más el costo de despacho del
     envío si se anularon todas sus líneas (ya no hay nada que despachar).
   - **La nota queda ligada al envío** (`documento_tributario.orden_envio_id`):
     el proveedor la ve en el detalle y la descarga, y su PDF lista solo las
     líneas anuladas.
3. **Correo al comprador** (plantilla `productos_anulados`): qué se anuló, el
   motivo, el total a devolver y el botón «Ver mi pedido». Se audita
   (`correo_productos_anulados`).

**Cada paso posterior es independiente y nunca deshace el anterior.**

- Si el reembolso falla, la anulación queda guardada, se audita
  `reembolso_anulacion_pendiente` y la respuesta lo dice: el admin lo
  completa desde **Reembolsos** con el monto indicado.
- Si el correo falla, se audita con `resultado: "error"`.

### Liquidación del proveedor

La liquidación semanal toma solo envíos **entregados**, y paga
`(subtotal + despacho) − comisión`. Como la anulación ocurre antes del
despacho y baja `subtotal` y `comision_monto` del envío, la liquidación
futura ya sale con el monto correcto. No hay que tocar liquidaciones
existentes ni hacer contra-asientos. Un envío cancelado (anulado entero) no
se liquida.

### Stock

La anulación **no devuelve stock** a la oferta ni al inventario. Con
`sin_stock` o `producto_danado` no corresponde; con `error_precio` el
proveedor ajusta precio y stock en **Mis productos**. Queda anotado para
revisar si se pide.

### El proveedor ya no cancela sin reembolso

`PATCH /ordenes/envios/:id/estado` con `cancelado` responde 409
`USAR_ANULACION` cuando lo pide un proveedor. Cancelar su parte es anular
todas sus líneas, que sí reembolsa. El admin conserva la transición directa
para casos de soporte. Ningún cliente (web ni app) usaba esa transición.

## Cambios de estado: aviso al comprador

Cada cambio de estado de la parte de un proveedor (`en_preparacion`,
`despachado`, `listo_retiro`, `entregado`, `cancelado`) manda un correo al
comprador con el estado actual (plantilla `estado_pedido`: avance, entrega,
productos y código del courier si lo hay).

- **Va después del cambio:** si el correo falla, el cambio queda igual y se
  audita (`correo_estado_envio`).
- **Si la orden tiene varios proveedores**, el comprador recibe un correo por
  cada proveedor que avanza; el texto lo explica.

## Pendiente (fuera del MVP)

- Anular cantidades parciales de una línea.
- Devoluciones después de la entrega (producto que llegó mal), con retiro y
  nota de crédito.
- **Penalización al proveedor** por anular (por ejemplo, descontar en la
  liquidación o afectar su calificación). La nota de Samuel sobre contratos
  de reserva ("reembolso de un tercio por la reserva del producto") necesita
  una decisión de negocio antes de implementarse.
- Devolver el stock al anular con `error_precio`.
