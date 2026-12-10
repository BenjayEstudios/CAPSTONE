# Índices compuestos de `evento_analitico` y `orden` (migración 0004)

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** — (índices de KAN-143)

## Qué cambió

Las consultas de analítica (KAN-143) se diseñaron con índices compuestos
revisados con `EXPLAIN ANALYZE` (`packages/infrastructure/docs/CONSULTAS_ANALITICA.md`),
pero esos índices quedaron fuera de la consolidación de `0000` y nunca
volvieron: ni el schema de Drizzle ni las migraciones `0000`–`0003` los
tenían. La base solo tenía índices simples, y el test de `EXPLAIN` de
`test/analitica.repository.test.ts` fallaba.

`migrations/0004_indices_evento_analitico.sql`, generada con
`pnpm db:generate` y reordenada a mano:

```sql
CREATE INDEX `ix_evento_analitico_tipo_evento` ON `evento_analitico` (`tipo_evento`,`creado_en`);
CREATE INDEX `ix_evento_analitico_producto_id` ON `evento_analitico` (`producto_id`,`tipo_evento`,`creado_en`);
CREATE INDEX `ix_evento_analitico_oferta_id` ON `evento_analitico` (`oferta_id`,`creado_en`,`convirtio`);
CREATE INDEX `ix_orden_estado_pago` ON `orden` (`estado_pago`,`creada_en`);
DROP INDEX `evento_analitico_tipo_evento_idx` ON `evento_analitico`;
DROP INDEX `evento_analitico_producto_id_idx` ON `evento_analitico`;
DROP INDEX `evento_analitico_oferta_id_idx` ON `evento_analitico`;
DROP INDEX `orden_estado_pago_idx` ON `orden`;
```

| Índice | Lo usan |
|---|---|
| `ix_evento_analitico_producto_id` | Vistas del embudo del proveedor (`embudoPorProducto`): conteo solo con el índice |
| `ix_evento_analitico_oferta_id` | Clics y conversiones del embudo (solo con el índice, `convirtio` va dentro) y clics por oferta |
| `ix_evento_analitico_tipo_evento` | `terminosSinResultados`, `resumenBusquedas` y la marca de conversión de KAN-220: range scan por tipo y fecha |
| `ix_orden_estado_pago` | Ventas pagadas de un rango (`kpisPlataforma`, dashboard): range scan en rangos cortos |

También:

- El schema de Drizzle (`evento-analitico.schema.ts`, `orden.schema.ts`)
  declara los índices nuevos, así que un `db:generate` futuro no los borra.
- `DataBase/init/01-schema.sql`: las mismas líneas de índices, para el MySQL
  de Docker con un volumen vacío.
- El test de `EXPLAIN` suma los clics por oferta y las ventas por
  `ix_orden_estado_pago`. Ahora pasa entero.
- Comentarios de `analitica.repository.ts` con el nombre real del índice de
  envíos (`orden_envio_proveedor_estado_idx`); `CONSULTAS_ANALITICA.md` y
  `MODELO-DE-DATOS.md` apuntan a `0004`.

**Aplicada solo en la MySQL local de Docker** con
`env -u DATABASE_URL pnpm db:migrate` (el default de `drizzle.config.ts` es
`mysql://cotizapp:cotizapp@localhost:3306/cotizapp`). `__drizzle_migrations`
quedó con 5 filas y las 8 particiones de `evento_analitico` siguen ahí. En QA
y producción la aplica el migrador del deploy.

## Por qué así

- **Se crean primero y se borran después.** drizzle-kit generaba los `DROP`
  antes que los `CREATE`; en un deploy eso deja las consultas sin índice
  mientras se construyen los nuevos.
- **Se borran los simples.** Cada uno es prefijo de un compuesto
  (`tipo_evento`, `producto_id`, `oferta_id`, `estado_pago`), y ninguno
  respalda una FK: `evento_analitico` no tiene FKs por estar particionada
  (`0001`), y `orden.estado_pago` no es FK. Mantenerlos solo encarece cada
  insert de evento. Se mantienen `evento_analitico_creado_en_idx` (conteos
  por día que filtran solo por fecha) y `evento_analitico_sesion_id_idx`.
- **Válido sobre la tabla particionada.** Un índice secundario no único no
  necesita la columna de partición; InnoDB lo crea en cada partición. El
  `EXPLAIN` lo confirma: la consulta sigue podando particiones (`p202610`).
- **`oferta_id` sin `tipo_evento`.** Solo `click_oferta` llena `oferta_id`;
  con `(oferta_id, creado_en, convirtio)` el conteo de clics es un rango por
  fecha y el de conversiones se responde con el mismo índice.
- **Nombres `ix_*`**, como los esperaban el código, el test y el documento
  de planes.

## Archivos

- `packages/infrastructure/migrations/0004_indices_evento_analitico.sql`, `meta/0004_snapshot.json`, `meta/_journal.json`
- `packages/infrastructure/src/db/schema/evento-analitico.schema.ts`, `orden.schema.ts`
- `packages/infrastructure/src/repositories/analitica.repository.ts`, `conversiones.ts` (comentarios)
- `packages/infrastructure/test/analitica.repository.test.ts`
- `packages/infrastructure/docs/CONSULTAS_ANALITICA.md`, `docs/arquitectura/MODELO-DE-DATOS.md`, `CLAUDE.md`
- `DataBase/init/01-schema.sql`

## Pendiente

- `DataBase/init/01-schema.sql` sigue desactualizado en lo demás (sin
  particiones, con las FKs que `0001` borra, PK de `evento_analitico` sin
  `creado_en`). Solo se alinearon sus índices.
- `orden.repository.ts` y `calificacion.repository.ts` todavía nombran
  `ix_orden_envio_proveedor_estado` en comentarios; el índice real es
  `orden_envio_proveedor_estado_idx`, con las mismas columnas. No se tocaron
  para no chocar con otros cambios en curso.
