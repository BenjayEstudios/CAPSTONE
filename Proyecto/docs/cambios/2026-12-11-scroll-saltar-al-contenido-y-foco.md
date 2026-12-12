# Scroll al cambiar de página, "Saltar al contenido" y foco visible

**Fecha:** 2026-12-11 · **Épica:** KAN-85 (ecommerce web) · **Ticket:** KAN-249 ·
**Rama:** `dev-benjaycosas`

## Antes

- El router no manejaba el scroll (`app.config.ts`). Al abrir un producto
  desde abajo del catálogo, o al pasar del carro al checkout, la página nueva
  quedaba abajo.
- No había enlace para saltar al contenido.
- El foco visible (`styles.css`) no cubría `select` ni `textarea`.

## Qué cambió

- **`core/navegacion/desplazamiento.ts`** (nuevo): `DesplazamientoAlNavegar`
  escucha los eventos `Scroll` del router. Para que el router los emita sin
  mover nada por su cuenta, se configura
  `withInMemoryScrolling({ scrollPositionRestoration: "disabled" })`, y
  `provideDesplazamientoAlNavegar()` lo arranca:
  - **otro path** (catálogo → ficha, carro → checkout): sube al inicio;
  - **mismo path con otros query params** (filtros, orden, paginación): no
    se mueve;
  - **Atrás/Adelante**: vuelve a la posición guardada. Como el catálogo
    carga por HTTP, si la página todavía no alcanza esa altura reintenta cada
    100 ms, hasta 2 s, y lo cancela si el usuario navega a otra página;
  - **con fragmento** (`#ancla`): va al ancla;
  - deja `history.scrollRestoration = "manual"`, para que el navegador no
    restaure por su cuenta y pelee con el router.
- **"Saltar al contenido"**: es el primer elemento de la página. Queda oculto
  hasta recibir el foco con Tab y lleva el foco a
  `<main id="contenido" tabindex="-1">`. Se maneja con un clic que no pasa
  por el router: un `href="#contenido"` solo cambiaría la URL sin mover el
  foco.
- **Foco visible**: `:focus-visible` ahora cubre también `select`, `textarea`
  y `summary`.

## Por qué

Llegar a la ficha a mitad de página desorienta, y perder la posición del
catálogo al volver obliga a buscar de nuevo. Con teclado o lector de
pantalla, saltar la cabecera (buscador y barra de categorías) ahorra decenas
de Tab en cada página.

## Pruebas

- `core/navegacion/desplazamiento.spec.ts` (Karma, 6 casos): `rutaSinQuery`;
  la restauración del navegador queda en manual; otra página sube y los query
  params no mueven; Atrás restaura reintentando; el reintento se cancela al
  navegar; ancla y primera navegación.
- `app.component.spec.ts`: "Saltar al contenido" es lo primero enfocable y
  lleva el foco al `<main>` sin cambiar la URL.
- El evento `Scroll` del router no se emite en TestBed (lo activa el arranque
  de la app), así que el recorrido real se probó en el navegador:
  - catálogo con scroll en 1200 → ficha: abre en 0;
  - Atrás: vuelve a 1200;
  - cambiar el orden del catálogo: se queda donde estaba;
  - carro → "Continuar al pago": el checkout abre en 0;
  - en la portada, el primer Tab muestra "Saltar al contenido", Enter lleva
    el foco al `<main>` sin cambiar la URL y el siguiente Tab ya está en el
    contenido.
- Suite completa del ecommerce: 231 pruebas en verde; `ng lint` y
  `tsc --noEmit` sin errores.

## Archivos

- `apps/ecommerce/src/app/core/navegacion/desplazamiento.ts` y
  `desplazamiento.spec.ts` (nuevos).
- `apps/ecommerce/src/app/app.config.ts`: `withInMemoryScrolling` y
  `provideDesplazamientoAlNavegar()`.
- `apps/ecommerce/src/app/app.component.{html,ts,css}` y
  `app.component.spec.ts`: enlace, `saltarAlContenido` y `<main id="contenido">`.
- `apps/ecommerce/src/styles.css`: foco visible.
- `apps/ecommerce/README.md`: sección Navegación y accesibilidad.
