# shared

Componentes, pipes y directivas de UI reutilizables entre features (ej.
tablas con paginación, badges de estado, formularios de moderación). Sin
lógica de negocio ni llamadas a la API — eso vive en cada feature.

Indicador de carga: `ui/cargando.component.ts` (`<app-cargando>`, KAN-260), con el isotipo animado. Cuándo usar cada tamaño en `docs/diseno/IDENTIDAD-VISUAL.md#indicador-de-carga`.

Formularios de cuenta (2026-12-12):

- `ui/campo-clave.component.ts` (`<app-campo-clave para="id">`) envuelve un `<input type="password">` y le agrega el botón ojito para mostrar u ocultar la contraseña. Va en todo campo de contraseña.
- `ui/requisitos-clave.component.ts` (`<app-requisitos-clave [clave]>`) es el indicador en vivo de la política de contraseña.
- `validacion/validadores.ts` tiene los validadores de RUT, teléfono y contraseña. Las reglas vienen de `@cotizapp/reglas-cuenta` (`packages/domain/src/validaciones/reglas-cuenta.ts`) y no se copian.
