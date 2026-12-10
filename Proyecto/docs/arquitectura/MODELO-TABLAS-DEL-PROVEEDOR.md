# Modelo de datos: calificaciones, integración e inventario del proveedor

Parte del [modelo de datos](MODELO-DE-DATOS.md): las tablas que giran en
torno al proveedor y que tienen reglas propias.

## Calificaciones (KAN-142)

Una fila por `orden_envio` entregado (UNIQUE en `orden_envio_id`), puntaje
1-5 con `CHECK`, comentario opcional. Cuelga del envío y no de la orden porque
cada tramo es de un proveedor distinto.

El promedio y la cantidad por proveedor se **calculan con una consulta**
(`AVG`/`COUNT` agrupando por `orden_envio.proveedor_id`), no se guardan como
columnas en `organizacion` — motivo en
[decisiones cerradas](../decisiones/DECISIONES-CERRADAS.md).

Las reglas que cruzan tablas (envío entregado, usuario de la organización
compradora) no caben en un CHECK: las garantiza el `INSERT ... SELECT` de
`DrizzleCalificacionRepository.registrar`. Puerto en `packages/domain`
(`CalificacionRepository`), con `registrar`, `resumenPorProveedor` y
`listarPorProveedor`.

## Integración de proveedores (KAN-228)

Tres tablas para la API con token propio y el aviso de venta por webhook
(uso y contrato en
[../desarrollo/API-PARA-PROVEEDORES.md](../desarrollo/API-PARA-PROVEEDORES.md)):

- **`proveedor_api_token`**: tokens que Cotizapp emite al proveedor. Solo el
  SHA-256 (`token_hash`, UNIQUE: es la búsqueda al autenticar) y un
  `prefijo` visible; el token en claro nunca se guarda. Revocar llena
  `revocado_en`/`revocado_por` (no se borra). `ultimo_uso_en` se escribe a lo
  más una vez por minuto.
- **`proveedor_webhook`**: uno por proveedor (UNIQUE `organizacion_id`): URL
  y secreto de la firma HMAC. El secreto queda legible porque se firma con él.
- **`proveedor_webhook_entrega`**: la cola de envíos (`pendiente` →
  `enviando` → `entregada` | `fallida`, con `intentos` y
  `proximo_intento_en`). `payload` es `mediumtext` y no `json`: MySQL
  normaliza un JSON (reordena claves) y la firma se calcula sobre el texto
  exacto. UNIQUE `(organizacion_id, evento, orden_id)` hace idempotente el
  encolado de una venta (`orden_id` NULL en los eventos de prueba, que no
  chocan entre sí); `ix_*_cola (estado, proximo_intento_en)` es el índice
  del job.

Las tres tienen PK propia (`sql_require_primary_key`). Puertos en
`packages/domain` (`TokenApiRepository`, `WebhookProveedorRepository`),
implementación en `integracion.repository.ts`. La toma de una entrega es un
UPDATE condicional (solo un proceso ve `affectedRows = 1`), y las fechas de la
cola se truncan al segundo antes de guardarlas: un `datetime` sin fracción
**redondea** los milisegundos y una entrega "para ahora" podía quedar medio
segundo en el futuro.

## Inventario del proveedor (KAN-230)

Módulo opcional (plan Empresa en vista previa). El stock va en **cajas**,
como el cupo de la oferta.

- `inventario_stock`: una fila por (`proveedor_id`, `producto_id`), UNIQUE,
  con `cajas` (`int unsigned`: nunca negativo) y `actualizado_en`. Solo
  existe para quien usa el módulo; el primer movimiento crea la fila en 0.
- `inventario_movimiento`: solo inserción. `tipo` (`entrada`, `venta_local`,
  `venta_cotizapp`, `ajuste`), `cantidad` **con signo** (un ajuste guarda la
  diferencia contra lo contado), `cajas_resultantes`, `nota`, `orden_id`
  (venta Cotizapp) y `usuario_id` (NULL = el sistema). Índice
  `(proveedor_id, creado_en)` para el historial. El UNIQUE
  `(orden_id, tipo, proveedor_id, producto_id)` impide descontar dos veces
  la venta de una orden; con `orden_id` NULL no restringe.

`DrizzleInventarioRepository.registrarMovimiento` hace todo en una
transacción: crea la fila de stock si falta, la bloquea (`FOR UPDATE`), aplica
la variación que calcula el caso de uso, inserta el movimiento y su fila de
`auditoria_log`. El stock **no reemplaza** al cupo
(`oferta.cajas_disponibles`): "igualar cupo" copia a la oferta el stock libre,
que es el stock menos las cajas de órdenes `pendiente_pago` (siguen en
bodega, pero ya están comprometidas).

