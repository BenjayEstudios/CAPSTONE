# Modo fake de la app solo con alimentos

**Fecha:** 2026-12-10 · **Épica:** KAN-87 · **Ticket:** KAN-222

## Qué cambió

La app en modo fake (`USE_FAKES=true`) replica lo que el backend hizo en el
seed ([Catálogo de la demo solo con alimentos](2026-12-10-catalogo-de-la-demo-solo-con-alimentos.md)):

- **Categoría oculta:** `SeedCategoria` tiene ahora `estado` (`'activa'` u
  `'oculta'`, como la columna `categoria.estado`). "Aseo y desechables"
  (id 7) queda `'oculta'`. El datasource fake de `GET /categorias` no la
  devuelve, igual que la API, así que no aparece en el inicio, los filtros ni
  el listado.
- **Producto archivado:** `SeedProducto` tiene ahora `estado` (`'publicado'` o
  `'archivado'`, como `producto.estado`). Los guantes de nitrilo (producto 17,
  ASE-0001) quedan `'archivado'`. `seedProductoVisible()` aplica la misma
  regla que `catalogo.repository.ts`: producto publicado en una categoría
  activa, y su categoría padre activa si la tiene. El listado, la búsqueda y
  el filtro por categoría lo dejan fuera, y la ficha `/catalogo/productos/17`
  responde 404.
- **Oferta pausada:** la oferta 34 (guantes de Los Andes) queda `'pausada'`.
  En "Mis ofertas", Los Andes ve 13 ofertas: 12 publicadas y la de los guantes
  pausada. Las reglas de reanudar no cambian. Si el distribuidor la reanuda,
  el catálogo la sigue ocultando porque el producto está archivado, igual que
  en el backend.

## Historia sin cambios

`eventosSinteticos()` es un port exacto del generador de `seed.ts`. Allí, las
ofertas "publicadas en el periodo" incluyen las de productos archivados
después. El port hace lo mismo
(`o.estado == 'publicada' || seedProducto(o.productoId).estado == 'archivado'`).
Por eso los eventos de septiembre y octubre son los mismos: 1.996 eventos, la
misma huella y 18 clics a la oferta 34. Sin ese ajuste, el generador
consumiría otros números al azar y toda la serie cambiaría. Las órdenes
históricas (`seed_operacion.dart`) no miran el estado de la oferta, así que
siguen igual, con la línea de guantes de CM-10005.

## Archivos

- `apps/mobile/lib/core/fake/seed.dart`: `estado` en categorías y productos,
  la oferta 34 pausada, y `seedCategoria`, `seedProducto` y
  `seedProductoVisible`.
- `apps/mobile/lib/core/fake/eventos_sinteticos.dart`: ofertas publicadas en
  el periodo.
- `apps/mobile/lib/features/catalogo/data/catalogo_fake_datasource.dart`:
  categorías activas, y productos visibles en el listado y la ficha.
- Tests:
  - `test/features/catalogo/catalogo_repository_test.dart`: 14 categorías y
    16 productos, y tests nuevos de la categoría oculta y del producto
    archivado.
  - `test/features/catalogo/catalogo_flujo_test.dart`: 16 y 14 productos, y
    la categoría oculta no se ve en el inicio ni en los filtros.
  - `test/features/ofertas/ofertas_fake_test.dart` y
    `test/features/ofertas/ofertas_flujo_test.dart`: 12 publicadas y 1
    pausada de 13.
- `apps/mobile/README.md`: nota en la demo y conteo del paso 15b.
