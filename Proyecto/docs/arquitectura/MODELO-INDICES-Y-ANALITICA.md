# Modelo de datos: índices, búsqueda y analítica

Parte del [modelo de datos](MODELO-DE-DATOS.md): las restricciones e índices
que no son de una sola tabla, la tabla de eventos particionada y las
consultas de analítica de los paneles.

## Índices y restricciones especiales (KAN-140)

- **Buscador**: `producto.nombre` tiene FULLTEXT
  (`ix_producto_nombre_fulltext`). La collation `utf8mb4_0900_ai_ci` lo hace
  insensible a tildes y mayúsculas. No hay stemming ("quesos" no encuentra
  "Queso"): el buscador debería usar `MATCH ... AGAINST('ques*' IN BOOLEAN MODE)`.
- **Destino del envío**: `CHECK ck_orden_envio_destino` en `orden_envio` —
  retiro exige `punto_retiro_id` sin dirección; despacho exige
  `direccion_entrega_id` sin punto de retiro.
- **Precio por caja (KAN-212)**: `oferta.precio_unitario` es el precio de UNA
  caja; `cantidad` (carro, `orden_linea`) y `minimo_compra` van en cajas. El
  precio por unidad (`precio_unitario / unidades_por_caja`, NULL o 0 = 1) es el
  que se compara entre proveedores y con `producto.precio_referencia`, que es
  por unidad de venta (el formato), no por caja.
- **Comparador**: `ix_oferta_comparador (producto_id, precio_unitario)`,
  verificado con EXPLAIN (ref por producto, orden por precio sin filesort).

## `evento_analitico` particionada

Una sola tabla para vistas de producto, clics a oferta y búsquedas
(reemplaza a tres tablas). Particionada por mes en `creado_en`
(`PARTITION BY RANGE COLUMNS`), una partición `pAAAAMM` por mes más `pmax`
(MAXVALUE) de resguardo para que un insert nunca falle.

InnoDB no admite FKs en tablas particionadas y exige la columna de partición
en toda PK/UNIQUE. Por eso:

- la PK es `(id, creado_en)`;
- `producto_id`, `oferta_id`, `usuario_id` y `comuna_id` son referencias
  lógicas **sin FK**: el backend valida que existan al registrar el evento.

Se acepta porque es telemetría de solo inserción y producto/oferta nunca se
borran (se archivan o pausan). A cambio, las consultas por rango de fechas
leen solo esas particiones (pruning, verificado con EXPLAIN) y la retención
es un `DROP PARTITION` en vez de un `DELETE` masivo.

Las particiones de los meses siguientes las crea `pnpm db:particiones` (ver
[../desarrollo/OPERAR-LA-BASE.md](../desarrollo/OPERAR-LA-BASE.md)).


## Analítica de los paneles (KAN-143)

`DrizzleAnaliticaRepository` (puerto `AnaliticaRepository` en
`packages/domain`): `ventasPorSemana`, `ventasPorProducto` y
`embudoPorProducto` para el panel proveedor; `kpisPlataforma` y
`terminosSinResultados` para el admin. Reglas comunes:

- Rangos `[desde, hasta)` como instantes (la aplicación los arma desde la
  medianoche de Chile); las semanas de `ventasPorSemana` son lunes-domingo en
  hora de Chile (el SQL agrupa por hora UTC y el repositorio pasa cada hora a
  su día de Chile, desde el 2026-12-09). Un `Date`
  pasado en `` sql`...` `` lo formatea mysql2 en hora local; el repositorio lo
  pasa como texto UTC, que es como Drizzle guarda los `datetime`.
- Venta = envío no cancelado de una orden con `estado_pago = 'pagado'`,
  fechado por `orden.creada_en`.
- Embudo: vistas de la ficha (compartida) → clicks y conversiones en la
  oferta de ese proveedor.
- Conversión (KAN-220): un `click_oferta` con `convirtio = 1`. La ingesta
  pública siempre lo guarda en 0; lo pone en 1 el backend cuando se aprueba
  el pago de una orden (`marcarConversionesDeOrden`, llamado desde
  `DrizzleOrdenRepository.registrarResultadoPago`): el último clic de cada
  oferta comprada, de la misma persona (su `usuario_id`, o una sesión anónima
  en la que después entró a su cuenta), entre 7 días antes de crear la orden y
  el pago. `kpisPlataforma` y `embudoPorProducto` cuentan esas marcas;
  `GET /dashboard/kpis` y `GET /dashboard/catalogo` exponen los KPIs y las
  búsquedas sin resultado.

SQL escrito a mano y revisado con `EXPLAIN ANALYZE` sobre datos de volumen
(40 mil órdenes, 800 mil eventos). De ahí salieron los índices compuestos de
`0004_indices_evento_analitico`: `evento_analitico (producto_id, tipo_evento, creado_en)`,
`(oferta_id, creado_en, convirtio)`, `(tipo_evento, creado_en)` y
`orden (estado_pago, creada_en)`. Los planes, los tiempos antes/después y el
script para repetir la prueba están en
`packages/infrastructure/docs/CONSULTAS_ANALITICA.md`. Si se cambia una
consulta, hay que volver a revisar su plan.
