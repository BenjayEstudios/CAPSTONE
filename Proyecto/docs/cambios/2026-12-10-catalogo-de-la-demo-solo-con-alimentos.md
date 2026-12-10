# Catálogo de la demo solo con alimentos

**Fecha:** 2026-12-10 · **Épica:** KAN-88 · **Ticket:** KAN-222

## Qué cambió

Por ahora, el catálogo de la demo del 12-12 muestra solo alimentos. Lo que no
es alimento queda fuera del catálogo, pero **no se borra**:

- **Seed** (`pnpm db:seed`): los guantes de nitrilo (ASE-0001, producto 17)
  quedan con `producto.estado = 'archivado'` y su oferta de Los Andes
  (oferta 34) con `estado = 'pausada'`.
- **Datos de QA** (`datos-qa/02-productos-y-ofertas.sql`): los 8 productos de
  "Aseo y desechables" (ASE-1001 a ASE-1008, productos 1067 a 1074) quedan
  archivados. Sus 9 ofertas quedan pausadas: las 8 de Distribuidora Andina más
  la que compite sobre los guantes del seed (oferta 1128).
- **Categoría:** "Aseo y desechables" (id 7) queda con
  `categoria.estado = 'oculta'` desde el seed. `GET /categorias` y
  `/catalogo/resumen` ya no la devuelven, así que no aparece vacía en el menú
  del ecommerce ni en la app. La decidió Samuel; no hizo falta migración,
  porque la columna `estado` ya existía. datos-qa no crea ni toca categorías.
- **Auditoría:** cada ficha archivada deja una fila `editar` en `auditoria_log`
  con el motivo. En el seed es una fila; en datos-qa son los IDs 1030 a 1037.

La lista de categorías que se archivan está en un solo lugar,
`CATEGORIAS_ARCHIVADAS` en `packages/infrastructure/src/db/seed/catalogo.ts`.
Hoy contiene solo la categoría 7. El seed y `datos-qa/generar.ts` la leen.
Para volver a vender esos productos basta con sacar la categoría del conjunto
y recargar.

## Por qué

La demo se centra en el abastecimiento de alimentos y los productos de aseo
desviaban la atención. Archivar en vez de borrar es obligatorio: hay 26 líneas
de 17 órdenes históricas (1 de esas líneas viene del seed) que apuntan a esas
fichas y ofertas, y además liquidaciones, DTE, calificaciones y eventos de
analítica.

## Cómo se mantiene consistente el historial

- **Mismo historial que antes:** las órdenes, liquidaciones, calificaciones y
  la analítica se generan con las ofertas como estaban en su fecha (publicadas).
  Solo cambia el estado final que se escribe en `producto` y `oferta`.
- **Archivos sin cambios:** `03-ordenes.sql` y `04-analitica.sql` salen
  idénticos byte a byte a la versión anterior. `01-organizaciones-y-usuarios.sql`
  tampoco cambia.
- **Seed:** en `seed.ts`, `eventosSinteticos()` sigue considerando publicada la
  oferta de los guantes durante septiembre y octubre, así que los ~2.000
  eventos son los mismos.
- **Carros abiertos:** son de hoy, así que nunca llevan ofertas pausadas. El
  generador lo asegura, aunque hoy ningún carro abierto tenía ofertas de aseo.

## Efecto en el catálogo y en los totales

| | Antes | Ahora |
|---|---|---|
| Seed: productos visibles en el catálogo | 17 | **16** |
| Seed: ofertas publicadas | 31 | **30** |
| Seed: ofertas de Los Andes | 13 (13 publicadas) | 13 (**12** publicadas, los guantes pausados) |
| Seed + datos-qa: productos visibles | 89 | **80** |
| Seed + datos-qa: ofertas publicadas | 156 | **146** |
| Seed + datos-qa: ofertas publicadas de Distribuidora Andina | 16 | **7** (solo bebidas) |
| "Aseo y desechables" en `/catalogo/resumen` y `GET /categorias` | sí, con 1 (seed) / 9 (QA) productos | **no aparece** (oculta) |
| Categorías activas en `GET /categorias` | 15 | **14** |

- **Ecommerce:** no muestra "Aseo y desechables". La cabecera, el inicio, el
  catálogo y las sugerencias de búsqueda filtran las categorías con
  `productos > 0` de `/catalogo/resumen`.
- **App mobile:** arma sus categorías con `GET /categorias`, que devuelve las
  categorías activas aunque estén vacías. Con la categoría oculta, ya no
  aparece. El fake de la app (`apps/mobile/lib/core/fake/seed.dart`) tiene que
  replicarlo.
- **Ficha y búsqueda:** `GET /catalogo/productos/17` (y 1067 a 1074) responde
  404 `PRODUCTO_NO_ENCONTRADO`. Las búsquedas "guantes" y "detergente" no
  devuelven resultados.
- **Panel del proveedor:** la oferta sigue visible en "Mis ofertas" del
  proveedor, como pausada. Las reglas actuales le permiten reanudarla, pero
  aunque lo haga el catálogo la sigue ocultando, porque filtra por
  `producto.estado = 'publicado'`. Crear una oferta nueva sobre un producto
  archivado ya estaba prohibido (`PRODUCTO_NO_DISPONIBLE`).

No cambia el checkout, los pagos ni las liquidaciones.

## Fotos que no son de Open Food Facts (`fotos:off --aplicar`)

Las fotos de la demo (Jumbo.cl y Unsplash) se cargan con el mismo script que
las de Open Food Facts. Antes, `--aplicar` ponía a cualquier fila la fuente
"Open Food Facts", la licencia CC BY-SA y su enlace, así que estas fotos
habrían quedado con una atribución falsa. Ahora:

- **Fuente:** `revision.csv` tiene una columna opcional `fuente`. Si falta,
  se usa "Open Food Facts" solo cuando la fila es de OFF, es decir, cuando
  trae `off_codigo` o su página está en `openfoodfacts.org`. Una fila que no
  es de OFF y viene sin fuente no se sube.
- **Licencia:** la de la fila. "CC BY-SA 3.0" queda solo como respaldo para
  OFF, y `licenciaUrl` va solo si la licencia es CC BY-SA.
- **`urlFuente`:** la `pagina_off` de la fila.
- **`aplicadas.csv`:** ahora registra también la fuente.

Detalle en `docs/desarrollo/FOTOS-DE-PRODUCTOS.md`. El frontend, que muestra
`atribucion.fuente` tal cual y el enlace solo si hay `licenciaUrl`, lo cambia
el agente web.

## Archivos

- `packages/infrastructure/src/db/seed/catalogo.ts`: `CATEGORIAS_ARCHIVADAS`
  y `estadoProducto()`.
- `packages/infrastructure/src/db/seed/seed.ts`: oferta pausada, auditoría y
  analítica con el estado del periodo.
- `packages/infrastructure/datos-qa/generar.ts` y
  `datos-qa/02-productos-y-ofertas.sql` (regenerado).
- `packages/infrastructure/datos-qa/README.md` y
  `packages/infrastructure/README.md`.
- `packages/infrastructure/test/catalogo.repository.test.ts`: total de 17 a 16
  y un test nuevo para el producto archivado y su categoría oculta.
- `packages/infrastructure/scripts/fotos-off/cli.ts` y `fotos-off.test.ts`:
  atribución por fila, con tests de una fila de OFF y una de demo.
- `docs/desarrollo/FOTOS-DE-PRODUCTOS.md`.
- `DataBase/init/02-seed.sql`, regenerado con
  `generar-schema-init.sh --probar`.

## Para aplicarlo en QA

Lo hace el agente infra: recargar el seed y aplicar de nuevo los cuatro
archivos de `datos-qa/`. Como `02` es idempotente (`ON DUPLICATE KEY UPDATE`),
aplicarlo sobre una base que ya tenía los datos de QA basta para archivar los
productos de datos-qa. Los guantes del seed solo cambian al recargar el seed o
con un `UPDATE` equivalente.
