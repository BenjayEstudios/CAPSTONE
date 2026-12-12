# shared

Componentes, pipes y directivas de UI reutilizables entre features (ej.
tarjeta de producto, selector de distribuidor, badge de calificación). Sin
lógica de negocio ni llamadas a la API — eso vive en cada feature.

Indicador de carga: `cargando/` (`<app-cargando>`, KAN-260), con el isotipo animado. Cuándo usar cada tamaño en `docs/diseno/IDENTIDAD-VISUAL.md#indicador-de-carga`.

Contraseñas (2026-12-12):

- `campo-clave/` (`<app-campo-clave para="id">`): envuelve un `<input type="password">` y agrega el botón "ojito" para mostrar u ocultar (`type="button"`, `aria-label`, `aria-pressed`, `aria-controls`). Es el mismo componente que `apps/admin-site/src/app/shared/ui/campo-clave` (apps separadas).
- `requisitos-clave/` (`<app-requisitos-clave [clave]>`): lista en vivo los requisitos de la política (`evaluarClave` de `@cotizapp/reglas-cuenta`) con ícono y texto "cumplido/pendiente" para lectores de pantalla.
- `validacion/validadores.ts`: validadores de RUT, teléfono y contraseña sobre las reglas de `packages/domain/src/validaciones/reglas-cuenta.ts` (alias `@cotizapp/reglas-cuenta`).
Desde el 2026-12-12 (tienda y catálogo, detalle en el README del ecommerce):
- `icono/` (`<app-icono nombre="carro" />`): íconos de línea en SVG en línea, decorativos (`aria-hidden`).
- `carrusel/` (`<app-carrusel titulo="…">`): fila deslizable con scroll-snap, Anterior y Siguiente, sin autoplay.
- `tarjeta-producto/` (`<app-tarjeta-producto [producto]="p" />`): tarjeta de la tienda y del catálogo, con la foto entera (contain).
- `panel-categorias/` (`<app-panel-categorias [seleccionada]="id" />`): panel vertical de categorías; bajo 900 px, botón y panel lateral modal.
**Excepción a "sin llamadas a la API":** `panel-categorias` y `tarjeta-producto` leen el resumen del catálogo (categorías y conteos) del `CatalogoService` de `core/`, que lo pide una sola vez y lo comparte (`cargarResumen`). No hacen llamadas propias.
