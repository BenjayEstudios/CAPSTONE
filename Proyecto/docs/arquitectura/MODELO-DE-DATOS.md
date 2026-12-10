# Modelo de datos

MySQL 8.4 con Drizzle ORM. La fuente de verdad del modelo es el DBML en
[`DataBase/dbDiagram.sql`](../../DataBase/dbDiagram.sql) (con su imagen en
`DataBase/DBdiagram.png`); el schema de Drizzle lo traduce 1:1.

## Tablas

27 tablas, un archivo por tabla en
`packages/infrastructure/src/db/schema/<tabla>.schema.ts`. Las principales:
`organizacion`, `usuario`, `rol`, `categoria`, `producto`, `oferta` (precio
por volumen/cantidad, no unitario), `carro`, `orden`, `orden_linea`,
`orden_envio`, `documento_tributario`, `liquidacion` (reparto simulado por
distribuidor), `proveedor_documento`, `proveedor_cobertura`,
`evento_analitico`, `auditoria_log`, `moderacion_caso`, `calificacion`, las
de integración de proveedores (`proveedor_api_token`, `proveedor_webhook`,
`proveedor_webhook_entrega`, KAN-228) y las del inventario del proveedor
(`inventario_stock`, `inventario_movimiento`, KAN-230); ver más abajo.

Patrón: enums inline con `mysqlEnum`, FKs vía
`.references(() => otraTabla.columna)`. `categoria` es el ejemplo documentado.

La referencia circular `usuario.rol_id` ↔ `rol.permisos_actualizado_por` se
resuelve con un import circular entre `usuario.schema.ts` y `rol.schema.ts`
más la anotación `(): AnyMySqlColumn => ...` en el lado de `rol` (TypeScript
no infiere el tipo solo con el callback lazy en un ciclo).

## Migraciones

`pnpm --filter @cotizapp/infrastructure db:generate` genera el SQL a partir
del schema; `db:migrate` lo aplica contra `DATABASE_URL`.

| Migración | Qué hace | Ticket |
|---|---|---|
| `0000_schema_inicial.sql` | Todo el modelo (consolidación del 24-oct de las migraciones anteriores) | KAN-139 |
| `0001_kan140_indices_restricciones_particiones.sql` | CHECK de `orden_envio`, FULLTEXT de `producto.nombre` y particionado mensual de `evento_analitico` (lo que la consolidación dejó fuera) | KAN-140 |
| `0002_usuario_mfa_secreto.sql` | Secreto TOTP del usuario (2FA) | KAN-144 |
| `0003_indices_busqueda_usuarios.sql` | Índices y FULLTEXT del listado de usuarios y del selector de organizaciones | KAN-151 |
| `0004_indices_evento_analitico.sql` | Índices compuestos de analítica: `evento_analitico` `ix_*_tipo_evento (tipo_evento, creado_en)`, `ix_*_producto_id (producto_id, tipo_evento, creado_en)`, `ix_*_oferta_id (oferta_id, creado_en, convirtio)` y `orden.ix_orden_estado_pago (estado_pago, creada_en)`; borra los simples que cubren | KAN-88 (de KAN-143) |
| `0005_kan228_api_proveedores.sql` | Tablas de la API para proveedores: `proveedor_api_token`, `proveedor_webhook` y `proveedor_webhook_entrega` (ver abajo) | KAN-228 |
| `0006_kan230_inventario.sql` | Tablas `inventario_stock` y `inventario_movimiento` del módulo de inventario del proveedor (solo `CREATE TABLE`, FKs e índices). Se generó como `0005` en paralelo con KAN-228 y al integrarlas se renumeró a `0006`, regenerada con `db:generate` sobre los schemas de ambas | KAN-230 |

Los índices compuestos de analítica (KAN-143, ver más abajo) quedaron fuera
de la consolidación de `0000`; se recuperaron en `0004` (2026-12-08).

`0001` lleva DDL escrito a mano que drizzle-kit no genera ni conoce. Por eso **no se usa `drizzle-kit push`**: al comparar el schema
contra la base, borraría el FULLTEXT y las particiones. `generate` no los
toca.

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

## Cliente de base de datos

`DbClient` acepta un `Pool` o una conexión única (los tests usan una
conexión dentro de una transacción). Para los `SELECT` escritos con
`` sql`...` `` hay un helper `consultar()`.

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

## Tests de repositorios

`packages/infrastructure/test/`: integración contra el MySQL local **con el
seed cargado**. Cada test corre en una transacción que se revierte, así que
no ensucia datos. Se niegan a correr contra un host no local. En CI (sin
MySQL) se saltan; en local fallan diciendo por qué. `restricciones.test.ts`
cubre lo de KAN-140 y `analitica.repository.test.ts` lo de KAN-143 (montos
contra las órdenes del seed calculadas a mano, y con `EXPLAIN` que las
consultas usen los índices compuestos y poden particiones). `integracion.repository.test.ts` cubre la cola del webhook de KAN-228 (idempotencia, toma exclusiva, cuerpo exacto). `check-types` también revisa `test/`.
