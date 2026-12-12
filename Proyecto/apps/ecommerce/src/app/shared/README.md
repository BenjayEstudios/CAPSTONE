# shared

Componentes, pipes y directivas de UI reutilizables entre features (ej.
tarjeta de producto, selector de distribuidor, badge de calificación). Sin
lógica de negocio ni llamadas a la API — eso vive en cada feature.

Indicador de carga: `cargando/` (`<app-cargando>`, KAN-260), con el isotipo animado. Cuándo usar cada tamaño en `docs/diseno/IDENTIDAD-VISUAL.md#indicador-de-carga`.

Contraseñas (2026-12-12):

- `campo-clave/` (`<app-campo-clave para="id">`): envuelve un `<input type="password">` y agrega el botón "ojito" para mostrar u ocultar (`type="button"`, `aria-label`, `aria-pressed`, `aria-controls`). Es el mismo componente que `apps/admin-site/src/app/shared/ui/campo-clave` (apps separadas).
- `requisitos-clave/` (`<app-requisitos-clave [clave]>`): lista en vivo los requisitos de la política (`evaluarClave` de `@cotizapp/reglas-cuenta`) con ícono y texto "cumplido/pendiente" para lectores de pantalla.
- `validacion/validadores.ts`: validadores de RUT, teléfono y contraseña sobre las reglas de `packages/domain/src/validaciones/reglas-cuenta.ts` (alias `@cotizapp/reglas-cuenta`).
