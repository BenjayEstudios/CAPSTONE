# Logo de Cotizapp

Logo elegido por Samuel el 2026-12-11, redibujado en vectores a partir de la
hoja generada por IA (`cotizapp-demo/logo/cotizapp-logo-hoja.png`, fuera del
repo). Los recortes PNG de esa hoja tienen ruido y halo: **no se usan en el
producto**; se usan estos archivos. Identidad y paleta en
[../IDENTIDAD-VISUAL.md](../IDENTIDAD-VISUAL.md#logo).

**El símbolo (isotipo):**

- una **C** gruesa petróleo, abierta a la derecha, con los remates cortados
  en oblicuo;
- un **check** turquesa claro que sale de su interior;
- tres **líneas de velocidad** a la izquierda (arena, aqua y turquesa claro),
  recortadas por un círculo concéntrico a la C;
- dos **ruedas** abajo, como un carro.

**El texto** es "Cotiz" en petróleo y "app" en turquesa claro, en Outfit
SemiBold convertido a trazados: no depende de ninguna fuente instalada.

## Archivos

Todos los SVG tienen `viewBox` y `<title>`. Se pueden escalar a cualquier
tamaño.

| Archivo | Qué es | Cuándo usarlo |
|---|---|---|
| `logo-horizontal.svg` | Isotipo + "Cotizapp", 884 × 227 | Fondos claros: cabecera del ecommerce, documentos, presentación |
| `logo-horizontal-fondo-oscuro.svg` | Igual, con la C, las ruedas y "Cotiz" en blanco | Fondos petróleo u oscuros: pie del ecommerce, lateral, barra móvil y login del admin-site |
| `logo-monocromo.svg` | Todo en petróleo `#0B3C5D` | Impresión a una tinta, sellos, marcas de agua |
| `isotipo.svg` | Solo el símbolo, fondo transparente, 249 × 227 | Donde no cabe el nombre (cabecera del ecommerce bajo 360 px) |
| `isotipo-blanco.svg` | Símbolo con la C y las ruedas en blanco | Sobre fondos oscuros |
| `icono-app.svg` | Cuadrado redondeado petróleo (radio 22,5 %) con el isotipo blanco al 74 % del ancho, como en la hoja | Ícono de app en presentaciones y en Android antiguo |
| `icono-app-cuadrado.svg` | Igual, a sangre (sin esquinas redondeadas) | Tiendas y iOS, que aplican su propia máscara; `apple-touch-icon` |
| `favicon.svg` | Ícono sin las líneas de velocidad | Favicon de la web (32 y 48 px) |
| `favicon-16.svg` | Ícono sin líneas ni ruedas: solo la C y el check, más grandes | Favicon de 16 px |
| `android-adaptive-foreground.svg` | Isotipo blanco sobre transparente, inscrito en el círculo seguro del 66 % del lienzo | Capa delantera del adaptive icon de Android; fondo `#0B3C5D` |
| `android-adaptive-monocromo.svg` | Silueta blanca en la misma posición | Ícono temático de Android 13+ (`monochrome`) |

### PNG e ICO (`png/`)

| Archivo | Tamaño | Uso |
|---|---|---|
| `favicon-16.png`, `favicon-32.png`, `favicon-48.png` | 16, 32, 48 | Favicon; el de 16 sale de `favicon-16.svg` |
| `favicon.ico` | 16 + 32 + 48 | Favicon para navegadores sin SVG |
| `apple-touch-icon.png` | 180 | Acceso directo en iOS |
| `icono-app-192.png`, `icono-app-512.png`, `icono-app-1024.png` | 192, 512, 1024 | Ícono redondeado con transparencia en las esquinas |
| `icono-app-cuadrado-512.png`, `icono-app-cuadrado-1024.png` | 512, 1024 | Ícono a sangre: Play Store (512), App Store e iOS (1024) |
| `android-adaptive-foreground-1024.png` | 1024 | Foreground del adaptive icon |
| `android-adaptive-monocromo-1024.png` | 1024 | Monochrome del adaptive icon |
| `isotipo-512.png`, `logo-horizontal-1200.png`, `logo-horizontal-fondo-oscuro-1200.png` | — | Para documentos y diapositivas que no aceptan SVG |

### Tamaños chicos

- **Bajo 64 px** las líneas de velocidad se empastan. Por eso el favicon
  (`favicon.svg`, 32 y 48 px) va sin ellas.
- **A 16 px** las ruedas quedan como dos puntos grises, así que
  `favicon-16.svg` lleva solo la C y el check, más grandes. Se lee como una C
  blanca con un check turquesa sobre el cuadrado petróleo, tanto en pestañas
  claras como oscuras.
- Desde 180 px (`apple-touch-icon`) se usa el ícono completo.

## Paleta del logo

| Color | Hex | Dónde |
|---|---|---|
| Petróleo | `#0B3C5D` | C, ruedas, "Cotiz", fondo del ícono |
| Turquesa claro | `#1FA6A0` | Check, "app", tercera línea |
| Aqua | `#9BE7DB` | Segunda línea |
| Arena | `#F6D29A` | Primera línea |
| Blanco | `#FFFFFF` | C, ruedas y "Cotiz" sobre fondo oscuro |

**Arena `#F6D29A`, no `#F2E3C6`:** el arena de la paleta Laguna casi
desaparece sobre blanco. La hoja también usa uno más oscuro.

**Turquesa claro `#1FA6A0` y no `#13807B` para "app" y la tercera línea:**
así se ven en la hoja, donde son del mismo turquesa que el check. Sobre
blanco tiene un contraste de 2,9:1; como es un logotipo, no le aplica el
mínimo de WCAG para texto. El turquesa `#13807B` sigue siendo el color de
acción de las interfaces.

## Cómo se generan

No se editan a mano: los genera
[`fuente/generar-logo.cjs`](fuente/generar-logo.cjs).

- **La geometría está medida en píxeles de la hoja.** Para dar con ella se
  midieron los bordes de cada color en el logo horizontal y se iteró
  comparando el render con el recorte: la C, el check, las líneas y las
  ruedas calzan con diferencias de 1 a 2 px.
- **La fuente es Outfit SemiBold** (`fuente/Outfit-SemiBold.ttf`, licencia
  OFL en `fuente/OFL.txt`).
  - Se eligió por las proporciones de la hoja:
    - ancho de la palabra sobre altura de mayúscula: 5,5 en la hoja, 5,6 en
      Outfit y 6,4 en Poppins;
    - altura x sobre mayúscula: 0,72 en la hoja, 0,69 en Outfit y 0,80 en
      Poppins;
    - grosor del palo de la "i": 0,21 en la hoja y 0,20 en Outfit.
  - Para igualar el ancho se aplica un tracking de -0,008 em.
- **El script recibe la carpeta de salida y escribe todo:** los SVG en la
  raíz, y los PNG y el ICO en `png/`.

```bash
mkdir -p /tmp/logo && cd /tmp/logo && npm init -y && npm i opentype.js @resvg/resvg-js png-to-ico
cd <repo>/Proyecto
NODE_PATH=/tmp/logo/node_modules node docs/diseno/logo/fuente/generar-logo.cjs docs/diseno/logo
```

Las dependencias no son del monorepo a propósito: el script se corre solo
cuando cambia el logo.

## Dónde se usa

**Web.** Las apps tienen su propia copia de lo que sirven; si cambia el logo,
se regenera y se vuelve a copiar:

- **`apps/ecommerce/src/`:**
  - `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`;
  - `marca/` (`logo-horizontal.svg`, `logo-horizontal-fondo-oscuro.svg`,
    `isotipo.svg`).
- **`apps/admin-site/src/`:** los mismos archivos.

**Mobile** (desde la versión 1.0.0+5,
[cambio](../../cambios/2026-12-11-logo-nuevo-en-la-app-mobile.md)). La app
también tiene su propia copia; detalle en el
[README de mobile](../../../apps/mobile/README.md#marca):

- **`apps/mobile/assets/marca/`:** `logo-horizontal.svg`,
  `logo-horizontal-fondo-oscuro.svg`, `isotipo.svg` e `isotipo-blanco.svg`.
  Los dibuja `LogoCotizapp` (`lib/core/widgets/marca.dart`) con
  `flutter_svg`:
  - `logo-horizontal-fondo-oscuro.svg`: login y splash de Flutter, sobre el
    degradado petróleo;
  - `isotipo-blanco.svg`: encabezados del Inicio del comprador y del Resumen
    del distribuidor, junto al saludo, donde no cabe el nombre;
  - `logo-horizontal.svg`: pie de la pestaña Cuenta, sobre fondo claro.
- **`apps/mobile/assets/icono/`:** `icono-app-1024.png`,
  `icono-app-cuadrado-1024.png`, `android-adaptive-foreground-1024.png` y
  `android-adaptive-monocromo-1024.png`. Con ellos `flutter_launcher_icons`
  genera el ícono del launcher en `android/app/src/main/res/`:
  - `image_path_android`: `icono-app-1024.png`;
  - `image_path_ios`: `icono-app-cuadrado-1024.png`, con
    `remove_alpha_ios: true` (la app todavía no tiene carpeta `ios/`, así
    que va con `ios: false`);
  - `adaptive_icon_foreground`: `android-adaptive-foreground-1024.png`, con
    `adaptive_icon_foreground_inset: 0`: el isotipo ya está dentro de la zona
    segura y el inset de 16 % que agrega el paquete lo achicaba de más;
  - `adaptive_icon_background`: `"#0B3C5D"`;
  - `adaptive_icon_monochrome`: `android-adaptive-monocromo-1024.png`.
- **Splash nativo:** el isotipo blanco sobre `#0B3C5D`. En Android 12+ lo
  pone el sistema con el ícono adaptativo; en Android 7 a 11,
  `launch_background.xml` con `launch_logo.png`, que es el foreground
  reescalado a 160 dp por densidad.
