# Datos de prueba para la base de QA

**Fecha:** 2026-11-20 · **Épica:** KAN-88 · **Ticket:** —

QA (el MySQL del droplet `cotizapp-dev`) tenía solo el seed de demo: 3
proveedores activos, 17 productos y 11 órdenes. Para probar y hacer demos
con algo que parezca un marketplace con movimiento, se le cargaron datos
extra desde `packages/infrastructure/datos-qa/`:

| Tabla | Antes (seed) | Después |
|---|---|---|
| organizacion | 7 | 17 (+5 proveedores, +5 compradores) |
| usuario | 9 | 19 |
| producto | 17 | 92 |
| oferta | 34 | 167 |
| orden | 11 | 53 |
| orden_envio / orden_linea | 21 / 44 | 102 / 253 |
| liquidacion | 16 | 66 |
| calificacion | 16 | 69 |
| documento_tributario | 23 | 113 |
| evento_analitico | 2.002 | 6.256 |

Las órdenes nuevas van del 21-ago al 18-nov de 2026 y cubren todos los
estados (entregadas, despachadas, en preparación, pagada, pendientes de pago
con y sin pago fallido, y una reembolsada con su nota de crédito). Cada
proveedor activo tiene calificaciones, con promedios entre 3,8 y 4,6. Hay
un proveedor en revisión con documentos pendientes y casos abiertos de
moderación (alta pendiente, precio fuera de rango), para probar el panel de
administración.

## Cómo

- Cuatro archivos SQL (`01-organizaciones-y-usuarios`,
  `02-productos-y-ofertas`, `03-ordenes`, `04-analitica`), cada uno en una
  transacción, solo `INSERT ... ON DUPLICATE KEY UPDATE`, con IDs fijos
  desde 1000 (eventos desde 10000). Idempotentes: se aplicaron dos veces y
  los conteos no cambiaron en la segunda pasada.
- Los genera `datos-qa/generar.ts` (`pnpm datos-qa:generar`), determinista,
  con las mismas reglas de montos que el seed. Se generan en vez de
  escribirse a mano para que órdenes, envíos, líneas, liquidaciones y DTE
  cuadren entre sí.
- Antes de aplicar: respaldo en el droplet
  (`~/respaldos/antes-datos-qa-2026-11-20-1540.sql.gz`) y ensayo completo en
  un MySQL 8.4 temporal (migraciones + seed + los cuatro archivos dos
  veces).
- Verificado en QA: 11 chequeos de coherencia en 0 (montos de órdenes,
  envíos, líneas y liquidaciones; calificaciones solo de envíos entregados y
  del comprador; sin cortes repetidos; sin fechas futuras ni eventos en
  `pmax`), y la API devuelve los 92 productos (`/api/productos`) y las 15
  categorías.

**Por qué**: con 17 productos y 3 proveedores el comparador, los paneles y
las búsquedas no se pueden probar ni mostrar con realismo.

**Toca**: `packages/infrastructure/datos-qa/` (nuevo: `generar.ts`, los
cuatro `.sql` y `README.md`), `packages/infrastructure/package.json` (script
`datos-qa:generar`), `docs/desarrollo/OPERAR-LA-BASE.md` (subsección "Datos
extra de QA").
