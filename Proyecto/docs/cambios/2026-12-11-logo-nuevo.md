# Logo nuevo de Cotizapp en la web

- **Fecha:** 2026-12-11
- **Épicas:** KAN-85 (ecommerce) y KAN-86 (admin-site)
- **Ticket:** sin ticket en Jira; lo pidió Samuel para la presentación del 12-12.
- **Autor:** agente web

## Qué cambió

Samuel eligió un logo nuevo: una hoja de 1536 × 1024 generada por IA, con el
ícono de app, el logo horizontal, la versión monocroma, la de fondo oscuro y
la paleta. Ese logo reemplaza al isotipo Laguna de ondas y sol que usaban
las dos apps web.

### Logo en vectores (`docs/diseno/logo/`)

El logo se redibujó en SVG limpio, a partir de medidas tomadas sobre la hoja:

- **La C** está hecha con dos círculos (el interior va desplazado, así queda
  más gruesa a la izquierda que abajo) y remates oblicuos de esquinas
  redondeadas.
- **El check** forma un ángulo recto a 45°.
- **Las tres líneas de velocidad** están recortadas por un círculo
  concéntrico a la C.
- **Las ruedas** son dos círculos.

Para verificarlo se renderizó el SVG al mismo tamaño que la hoja y se
superpuso al recorte original. Se iteró hasta que las diferencias quedaron
en 1 a 2 px en los bordes. La comparación está en
`cotizapp-demo/logo/capturas/00-comparacion-hoja-vs-svg.png`, fuera del
repo.

**El texto va en Outfit SemiBold pasado a trazados.** No había Poppins ni
Outfit instaladas, así que se bajaron las dos del repositorio oficial
(licencia OFL) y se compararon con la hoja:

| Medida | Hoja | Outfit | Poppins |
|---|---|---|---|
| Ancho de la palabra / altura de mayúscula | 5,5 | 5,6 | 6,4 |
| Altura x / altura de mayúscula | 0,72 | 0,69 | 0,80 |

Outfit calza; Poppins es más ancha. La fuente, su licencia y el generador
quedaron en `docs/diseno/logo/fuente/`.

**Variantes:**

- horizontal;
- horizontal para fondo oscuro;
- monocromo;
- isotipo, normal y blanco;
- ícono de app, redondeado y a sangre;
- favicon: el normal (sin líneas) y el de 16 px (solo la C y el check);
- foreground y monocromo del adaptive icon de Android.

**PNG:** favicon de 16, 32 y 48 px y `favicon.ico`; `apple-touch-icon` de
180 px; ícono de 192, 512 y 1024 px; adaptive icon de 1024 px. El detalle de
cada uno está en [diseno/logo/README.md](../diseno/logo/README.md).

### Ecommerce

- **Cabecera:** el `<svg>` en línea más el texto "Cotizapp" pasan a ser
  `marca/logo-horizontal.svg`.
  - Mide 54 px de alto en escritorio, y "Cotizapp" pesa como el texto de 30
    px de antes.
  - En teléfono mide hasta 156 × 40 px y se achica entero.
  - Bajo 360 px de ancho, un `<picture>` cambia al isotipo solo, porque el
    logo completo, el carro e Ingresar no caben sin desbordar. Se revisó en
    320, 360, 375 y 390 px, sin scroll horizontal.
- **Pie:** el texto "Cotizapp" pasa a ser `marca/logo-horizontal-fondo-oscuro.svg`,
  de 30 px.
- **Ingresar y registro** no tenían logo propio: usan el de la cabecera.
- **`index.html`:**
  - `favicon.ico` (16, 32 y 48 px) y `favicon.svg`;
  - `apple-touch-icon.png`;
  - `theme-color` `#0B3C5D`, que calza con la franja marina superior.

  No hay manifest. El `<title>` no cambia.

### Admin-site

- **`MarcaComponent`** (`shared/ui/marca.component.ts`) muestra el SVG del
  logo horizontal, con la misma API (`nombre`, `claro`, `tamano`):
  - `claro` elige la variante para fondo oscuro;
  - `tamano` es el alto en px.
- **`LogoComponent`** muestra `isotipo.svg`.
- **Lateral y login:** van con la variante oscura a 40 px. El texto parte a
  50 px del borde, así que "Administración" del lateral sigue alineado bajo
  el nombre.
- **Barra superior en teléfono:** usaba la variante clara sobre su fondo
  marino, así que el nombre se veía marino sobre marino. Ahora va con la
  variante oscura.
- **Favicon, `apple-touch-icon` y `theme-color`:** igual que en el ecommerce.

### Archivos en las dos apps

- **`angular.json`:** sirve `favicon.ico`, `apple-touch-icon.png` y la
  carpeta `src/marca/`. La carpeta también se sirve en el target de test,
  para que Karma no responda 404.

## Por qué

- **Archivo y no SVG en línea:** el logo trae el texto en trazados (4,5 KB
  por variante). Como archivo se cachea y no infla el JavaScript.
- **Turquesa claro `#1FA6A0`** para "app", el check y la tercera línea: así
  está en la hoja.
  - Es un logotipo, así que no le aplica el mínimo de contraste de texto.
  - El `#13807B` sigue siendo el color de acción.
- **Arena `#F6D29A`** en vez de `#F2E3C6`, que sobre blanco casi no se ve.
- **Las cuatro variantes horizontales sin la barra divisoria** que la hoja
  muestra en dos de ellas: un solo encuadre (884 × 227) permite cambiar de
  variante sin mover el diseño.
- **Favicon simplificado:** a tamaño de pestaña las líneas de velocidad y
  las ruedas se empastan.

## Pendiente

- **Mobile:** sigue con el isotipo Laguna. Qué archivo usar para
  `flutter_launcher_icons` y para el adaptive icon está en
  [diseno/logo/README.md](../diseno/logo/README.md#dónde-se-usa).
- **Favicon en una pestaña real:** no se vio en una pestaña real, porque la
  extensión de Chrome con que se hicieron las capturas reemplaza el ícono de
  las pestañas que controla. Se revisó con los mismos archivos servidos por
  las apps, en una franja de pestañas simulada, clara y oscura.
- **Shell del admin-site:** se capturó con un mock local de `GET /auth/me`,
  sin backend ni base de datos. El login y el ecommerce se revisaron sin
  backend.

## Archivos

- `docs/diseno/logo/` (nuevo: README, SVG, `png/`, `fuente/`)
- `docs/diseno/README.md`, `docs/diseno/IDENTIDAD-VISUAL.md`
- `apps/ecommerce/angular.json`
- `apps/ecommerce/src/index.html`
- `apps/ecommerce/src/favicon.svg`, `favicon.ico`, `apple-touch-icon.png`
- `apps/ecommerce/src/marca/`
- `apps/ecommerce/src/app/app.component.html`
- `apps/ecommerce/src/app/app.component.css`
- `apps/ecommerce/README.md`
- `apps/admin-site/angular.json`
- `apps/admin-site/src/index.html`
- `apps/admin-site/src/favicon.svg`, `favicon.ico`, `apple-touch-icon.png`
- `apps/admin-site/src/marca/`
- `apps/admin-site/src/app/shared/ui/marca.component.ts`
- `apps/admin-site/src/app/shared/ui/marca.component.spec.ts`
- `apps/admin-site/src/app/features/shell/shell.component.html`
- `apps/admin-site/README.md`
