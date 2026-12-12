# Modelo de datos

MySQL 8.4 con Drizzle ORM. La fuente de verdad del modelo es el DBML en
[`DataBase/dbDiagram.sql`](../../DataBase/dbDiagram.sql) (con su imagen en
`DataBase/DBdiagram.png`); el schema de Drizzle lo traduce 1:1.

## Dónde está cada parte

Este archivo tiene las tablas, las migraciones, el cliente de base de datos y
los tests de repositorios. El resto está partido por tema:

| Archivo | Qué contiene |
|---|---|
| [MODELO-INDICES-Y-ANALITICA.md](MODELO-INDICES-Y-ANALITICA.md) | Índices y restricciones especiales (KAN-140), precio por caja (KAN-212), `evento_analitico` particionada y las consultas de analítica de los paneles (KAN-143, KAN-220). |
| [MODELO-TABLAS-DEL-PROVEEDOR.md](MODELO-TABLAS-DEL-PROVEEDOR.md) | Calificaciones (KAN-142), integración de proveedores con token y webhook (KAN-228) e inventario del proveedor (KAN-230). |

## Tablas

32 tablas, un archivo por tabla en
`packages/infrastructure/src/db/schema/<tabla>.schema.ts`. Las principales:
`organizacion`, `usuario`, `rol`, `categoria`, `producto`, `oferta` (precio
por volumen/cantidad, no unitario), `carro`, `orden`, `orden_linea`,
`orden_envio`, `documento_tributario`, `liquidacion` (reparto simulado por
distribuidor), `proveedor_documento`, `proveedor_cobertura`,
`evento_analitico`, `auditoria_log`, `moderacion_caso`, `calificacion`, las
de integración de proveedores (`proveedor_api_token`, `proveedor_webhook`,
`proveedor_webhook_entrega`, KAN-228) y las del inventario del proveedor
(`inventario_stock`, `inventario_movimiento`, KAN-230), `plantilla_correo`
(plantillas de correo administrables, KAN-234) y las de tareas programadas
(`tarea_programada`, `tarea_ejecucion`, KAN-235), `liquidacion_corrida` (nóminas
de pago de liquidaciones, 2026-12-12) y `liquidacion_solicitud` (solicitudes de
depósito anticipado con aprobación del admin, 2026-12-12).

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
| `0005_kan228_api_proveedores.sql` | Tablas de la API para proveedores: `proveedor_api_token`, `proveedor_webhook` y `proveedor_webhook_entrega` ([detalle](MODELO-TABLAS-DEL-PROVEEDOR.md#integración-de-proveedores-kan-228)) | KAN-228 |
| `0006_kan230_inventario.sql` | Tablas `inventario_stock` y `inventario_movimiento` del módulo de inventario del proveedor (solo `CREATE TABLE`, FKs e índices). Se generó como `0005` en paralelo con KAN-228 y al integrarlas se renumeró a `0006`, regenerada con `db:generate` sobre los schemas de ambas | KAN-230 |
| `0007_kan234_plantillas_correo.sql` | Tabla `plantilla_correo` (solo `CREATE TABLE`, unique de `clave` y FK de `actualizado_por`). Los datos los carga el seed; sin filas el sistema sigue enviando el texto del código | KAN-234 |
| `0008_kan235_tareas_programadas.sql` | Tablas `tarea_programada` y `tarea_ejecucion` ([detalle](#tareas-programadas-kan-235)). A mano: inserta las 4 tareas con los horarios del cron y agrega el permiso `gestionar_tareas` a la matriz `rol.permisos` (`total` para `admin_general`, `ninguno` para el resto, solo donde aún no está). Se generó como `0007` en paralelo con KAN-234; al integrarlas el 11-12 quedó como `0008`, regenerada con `db:generate` sobre los schemas de ambas y con el SQL a mano agregado al final tal cual | KAN-235 |
| `0009_docs_y_liquidaciones_anticipadas.sql` | `proveedor_documento.tipo`: `inicio_actividades` reemplaza a `carpeta_tributaria` (a mano: amplía el enum, pasa las filas conservando su revisión y quita el valor viejo); `organizacion.tipo_cuenta_bancaria`; `liquidacion.tipo`, `comision_anticipo` y `corrida_id`; tabla `liquidacion_corrida` ([detalle](#documentos-del-proveedor-y-nómina-de-pago-2026-12-12)). A mano: nueva descripción de la tarea `liquidaciones` | KAN-259 (revisión 12-12) |
| `0010_anulacion_lineas.sql` | `orden_linea`: `anulada_en` (datetime), `motivo_anulacion` (enum `sin_stock`, `producto_danado`, `error_precio`, `otro`) y `detalle_anulacion` (varchar 200), todas NULL: el proveedor anula productos de su envío antes de despacharlo. Se generó como `0009_anulacion_lineas` en su rama y en la integración del 12-12 se regeneró como `0010` con `db:generate` sobre el schema integrado (mismo SQL, sin SQL a mano) | KAN-245 (órdenes del proveedor, 12-12) |
| `0011_anticipo_solicitudes.sql` | Tabla `liquidacion_solicitud` (PK, FKs a `organizacion`, `usuario` y `liquidacion`, índices `(proveedor_id, estado)` y `(estado, solicitada_en)`) y `orden_envio.solicitud_anticipo_id` (FK e índice). Solo lo que genera `db:generate`, sin SQL a mano ([detalle](#solicitudes-de-depósito-anticipado-2026-12-12)) | Revisión 12-12 (anticipo con selección y aprobación) |

Los índices compuestos de analítica
([KAN-143](MODELO-INDICES-Y-ANALITICA.md#analítica-de-los-paneles-kan-143)) quedaron fuera
de la consolidación de `0000`; se recuperaron en `0004` (2026-12-08).

`0001` lleva DDL escrito a mano que drizzle-kit no genera ni conoce. Por eso **no se usa `drizzle-kit push`**: al comparar el schema
contra la base, borraría el FULLTEXT y las particiones. `generate` no los
toca.

## Cliente de base de datos

`DbClient` acepta un `Pool` o una conexión única (los tests usan una
conexión dentro de una transacción). Para los `SELECT` escritos con
`` sql`...` `` hay un helper `consultar()`.

## Tests de repositorios

`packages/infrastructure/test/`: integración contra el MySQL local **con el
seed cargado**. Cada test corre en una transacción que se revierte, así que
no ensucia datos. Se niegan a correr contra un host no local. En CI (sin
MySQL) se saltan; en local fallan diciendo por qué. `restricciones.test.ts`
cubre lo de KAN-140 y `analitica.repository.test.ts` lo de KAN-143 (montos
contra las órdenes del seed calculadas a mano, y con `EXPLAIN` que las
consultas usen los índices compuestos y poden particiones). `integracion.repository.test.ts` cubre la cola del webhook de KAN-228 (idempotencia, toma exclusiva, cuerpo exacto) y `tarea-programada.repository.test.ts` el candado de KAN-235 (incluida una prueba con dos conexiones reales a la vez, fuera de la transacción, que restaura la fila al terminar). `check-types` también revisa `test/`.

## Integración de proveedores (KAN-228)

Movido a
[MODELO-TABLAS-DEL-PROVEEDOR.md](MODELO-TABLAS-DEL-PROVEEDOR.md#integración-de-proveedores-kan-228).
Este encabezado se deja porque las entradas de `cambios/` enlazan a esta
ancla.

## Inventario del proveedor (KAN-230)

Movido a
[MODELO-TABLAS-DEL-PROVEEDOR.md](MODELO-TABLAS-DEL-PROVEEDOR.md#inventario-del-proveedor-kan-230).
Este encabezado se deja porque las entradas de `cambios/` enlazan a esta
ancla.

## Plantillas de correo (KAN-234)

`plantilla_correo` guarda una fila por correo que envía el sistema
(`clave` única = el evento). El catálogo de claves, sus variables y el
contenido original está en código (`CATALOGO_PLANTILLAS_CORREO` en
`packages/domain/src/dtos/plantilla-correo.dto.ts`); de ahí salen el seed y
"Restaurar". Al enviar, `conPlantillasCorreo` (application) busca la fila
**activa** de la clave y arma asunto, HTML y texto reemplazando
`{{variable}}` (escapando HTML en el cuerpo). Si no hay fila, está inactiva
o la base falla, usa el contenido por defecto del catálogo, así que la tabla
puede estar vacía sin que se pierdan correos (el texto de
`use-cases/correos.ts` queda como último respaldo si el armado fallara).
`cuerpo_html` es **HTML parcial**: el diseño común (encabezado con el logo,
tarjeta de 600 px, pie) se agrega al enviar y no se guarda. En `variables`,
las marcadas `bloque: true` (detalle de la compra, botones, datos de acceso)
las arma el sistema; ver
[CORREO.md](../desarrollo/CORREO.md#diseño-de-los-correos). Cada edición desde el admin
deja su fila en `auditoria_log` (`entidad = plantilla_correo`, en la misma
transacción) y cada correo de prueba la suya (`entidad = correo_prueba`).

## Tareas programadas (KAN-235)

- **`tarea_programada`**: una fila por job del backend, con clave fija
  (`webhooks`, `liquidaciones`, `vigencia-documentos`, `particiones`).
  - El admin edita `expresion_cron` (5 campos), `zona_horaria` (IANA, por
    defecto `America/Santiago`) y `activa`.
  - El planificador guarda `proxima_ejecucion` y el estado de la última
    ejecución: `ultima_ejecucion`, `ultimo_resultado` (`ok` o `error`),
    `ultima_duracion_ms` y `ultimo_resumen`.
  - **Candado:** `en_ejecucion` y `bloqueada_desde` (`datetime(3)`). Se toma
    con un UPDATE condicional (`en_ejecucion = 0` o candado de más de 30
    min), así que de dos intentos simultáneos gana uno solo.
  - Al terminar, se libera solo si `bloqueada_desde` sigue siendo el propio.
  - Las 4 filas las inserta la migración `0008` (`INSERT IGNORE`), y el seed
    también.
- **`tarea_ejecucion`**: historial de ejecuciones.
  - Columnas: `tarea_id`, `inicio`/`fin` (`datetime(3)`), `estado`
    (`en_curso`, `ok`, `error`), `origen` (`planificador`, `manual`, `cron`),
    `usuario_id` (solo las manuales), `duracion_ms`, `resumen` (500) y
    `error` (truncado a 1000).
  - Nace `en_curso` en la misma transacción que toma el candado.
  - Se guardan las últimas 500 por tarea.
  - Índice `(tarea_id, id)` para el historial por tarea.

Operación y API en
[TAREAS-PROGRAMADAS.md](../desarrollo/TAREAS-PROGRAMADAS.md).

## Documentos del proveedor y nómina de pago (2026-12-12)

- **`proveedor_documento.tipo`**: `inicio_actividades`, `resolucion_sanitaria`,
  `vigencia`. El inicio de actividades (SII) reemplazó a la carpeta
  tributaria; la migración pasó las filas viejas conservando su revisión.
  Nombres y textos de ayuda: `CATALOGO_DOCUMENTOS_PROVEEDOR` en domain.
- **`organizacion.tipo_cuenta_bancaria`** (`corriente`, `vista`, `ahorro`,
  `rut`): junto con `banco` y `cuenta_bancaria`, lo que pide la nómina.
- **`liquidacion`**: `tipo` (`semanal` | `anticipada`), `comision_anticipo`
  (ya descontada: `monto_neto = monto_bruto − comision − comision_anticipo`)
  y `corrida_id`. Índice `(proveedor_id, tipo, estado)` para la regla de una
  anticipada abierta a la vez.
- **`liquidacion_corrida`**: cada ejecución que generó liquidaciones (la
  tarea, "Generar" del admin o un depósito anticipado), con el registro del
  correo a `LIQUIDACIONES_CORREO_BANCO`. El Excel no se guarda: se arma al
  descargarlo con las liquidaciones de la corrida y los datos bancarios
  vigentes. Formato en
  [NOMINA-DE-PAGO.md](../desarrollo/NOMINA-DE-PAGO.md); regla del anticipo en
  [LIQUIDACION-ANTICIPADA.md](../decisiones/LIQUIDACION-ANTICIPADA.md).

## Solicitudes de depósito anticipado (2026-12-12)

- **`liquidacion_solicitud`**: el proveedor pide adelantar las entregas que
  elige; queda `pendiente` hasta que el admin la **aprueba** (se crea la
  liquidación `anticipada` y se guarda en `liquidacion_id`) o la **rechaza**
  (`motivo_rechazo`). El proveedor puede **cancelarla** mientras está
  pendiente. Los montos y `envios` (JSON) son la foto del momento de la
  solicitud; al aprobar se recalcula sobre las mismas entregas.
- **`orden_envio.solicitud_anticipo_id`**: la reserva. Mientras la solicitud
  está pendiente, la entrega no entra en la liquidación semanal ni en otra
  solicitud (`pendientes` y `enviosPendientes` filtran `IS NULL`). Al rechazar
  o cancelar se pone en NULL; al aprobar queda (la entrega ya tiene
  `liquidacion_id`). Reservar, liberar o liquidar nunca cambia
  `actualizado_en`, que es la fecha de entrega.
- Auditoría en `auditoria_log` con `entidad = 'liquidacion_solicitud'`:
  `crear` (solicitar), `aprobar`, `editar` (rechazar o cancelar, con el estado
  en `datos_despues`). Regla completa en
  [LIQUIDACION-ANTICIPADA.md](../decisiones/LIQUIDACION-ANTICIPADA.md).
