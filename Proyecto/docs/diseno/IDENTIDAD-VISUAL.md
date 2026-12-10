# Identidad visual

## De dónde sale

Los mockups de Fase 1 (`Mockups/CompraMejor *.html`, cuando el producto aún
se llamaba "CompraMejor") comparten una paleta de estética **CMYK**: cian,
magenta y amarillo de proceso sobre fondos casi blancos, con texto casi
negro. Es la base de la identidad de Cotizapp: una herramienta para
comparar precios tiene que verse clara y ordenada, no de feria.

Los mockups son la referencia de **estructura y flujo** de cada pantalla. La
paleta se respeta; los detalles de forma (radios, botones, tarjetas) los
define cada app.

## Paleta

### Tokens de los mockups (web)

| Token | Color | Uso |
|---|---|---|
| `--color-text` | `#201E1D` | Texto principal |
| `--color-bg` | `#F3F2F2` | Fondo |
| `--color-surface` | `#EAE9E9` | Superficies (tarjetas, secciones) |
| `--color-accent` | `#0088B0` | Cian: enlaces, acento |
| `--color-process-yellow` | `#EDBB00` | Amarillo: destacados, insignias |
| magenta | `#D6006C` | Acciones (mockup móvil) |

### Mobile: diseño Laguna

Desde el 2026-11-21, mobile usa el diseño **Laguna** (canvas de diseño,
ronda 2), que se aparta de la paleta CMYK de los mockups: agua (petróleo,
turquesa, aqua) con un acento cálido arena. Historia del cambio en
[cambios/2026-11-21-mobile-diseno-laguna](../cambios/2026-11-21-mobile-diseno-laguna.md).

`apps/mobile/lib/core/theme/app_theme.dart`, clase `AppColors`:

| Nombre | Color | Uso |
|---|---|---|
| `petroleo` | `#0B3C5D` | Encabezados, barra inferior, cifras, texto fuerte |
| `petroleoMedio` | `#0F4C70` | Paso intermedio del degradado |
| `turquesa` | `#13807B` | **Acción principal** (`primary`), botones, enlaces |
| `turquesaClaro` | `#1FA6A0` | Ondas, borde del isotipo, rampa de gráficos |
| `aqua` | `#9BE7DB` | Pestaña activa, chips seleccionados, texto sobre oscuro destacado |
| `arena` | `#F2E3C6` | Acento cálido: "Ahorras hasta", sol, avatar |
| `arenaClara` / `arenaOscura` | `#FBF4E6` / `#E8D3A8` | Degradado del sol |
| `fondo` | `#EAF4F3` | Fondo de pantallas |
| `superficie` | `#D7ECEA` | Contenedores, KPI secundarios |
| `borde` | `#C3E1DE` | Borde de tarjetas |
| `divisor` | `#B9D8D5` | Divisores |
| `bordeInput` | `#5B7F8A` | Borde de campos de texto |
| `texto` | `#0E2433` | Texto principal |
| `textoSuave` | `#3E5A66` | Texto secundario |
| `textoSobreOscuro` | `#D7ECEA` | Texto sobre el degradado y la barra |
| `alerta` / `alertaFondo` | `#8A2A1E` / `#F6DCD5` | Errores, "Atrasado" |
| `aviso` | `#8A5A0B` | Advertencias (diagnóstico de conexión) |
| `exito` | `#1F7A4D` | Estados positivos |
| `estrella` | `#B7791F` | Estrellas de calificación |
| `degradado` | petróleo → petróleoMedio → turquesa | Encabezados, login, splash |

Los gráficos usan un solo tono. La serie semanal de ventas va en rampa por
antigüedad (aqua → turquesa claro → turquesa) con la última barra en
petróleo.

## Formas (mobile)

Material 3:

- **Tarjetas**: blancas (o blancas al 78 % sobre el fondo), con borde
  `borde`, radio 18 y sin elevación.
- **Controles**: inputs blancos con borde `bordeInput` de 1,5 px (turquesa al
  enfocar) y radio 16. Botón principal turquesa de 52 px, radio 16.
- **Encabezados** (`EncabezadoLaguna`): degradado con círculos decorativos y
  ondas al pie que se funden con el fondo. Llevan el sol arena en el resumen
  del distribuidor.
- **Barra inferior**: petróleo con esquinas superiores de radio 22 y la
  pestaña activa en una píldora aqua.
- **Texto**: títulos en peso 800, etiquetas en 700.

## Tipografía

Mobile usa **Manrope** (400–800), empaquetada en
`apps/mobile/assets/fonts/manrope/` con su licencia OFL y declarada en
`pubspec.yaml`, sin `google_fonts`, para que funcione offline. Los mockups de
Fase 1 usaban Source Serif 4.

## Web: tema Laguna (ecommerce y admin-site)

`apps/ecommerce` y `apps/admin-site` comparten el tema **Laguna**: azul marino
profundo, teal, menta muy claro y acentos crema, con ondas y círculos
decorativos, y tipografía **Manrope** (400 a 800). La fuente de verdad es
`apps/admin-site/src/styles.css`; el ecommerce copia los mismos valores en
`apps/ecommerce/src/styles.css`. Esto reemplaza la paleta CMYK de los mockups
en la web (los mockups siguen siendo la referencia de estructura y flujo).

| Token | Valor | Uso |
|---|---|---|
| `--tinta` / `--tinta-clara` | `#0b3d5c` / `#134e72` | Texto, paneles y pie marinos |
| `--color-bg` / `--color-surface` / `--color-card` | `#eef6f5` / `#d9eae7` / `#fafdfd` | Fondo, superficies, tarjetas |
| `--color-primary` | `#138a80` | Acción principal, enlaces |
| `--color-menta` / `--color-crema` | `#99e6da` / `#f3e2c7` | Acentos sobre marino (sol, ondas) |
| `--color-accent-2` | `#c8483a` | Salmón: errores y pendientes (antes magenta) |
| `--color-ok` | `#1f9d6b` | Estados positivos |

Formas: botones y chips en píldora, controles con radio 14, tarjetas con radio
20 (paneles de login y portada, 28), sombra suave `--shadow-card`.

Diferencia deliberada: en el ecommerce `--color-accent` vale `#138a80` (igual
que primary) y no `#1fa79d`, porque se usa como fondo de botones con texto
blanco y el teal claro no da contraste. Las ondas del ecommerce son una
imagen SVG en la variable `--ondas-laguna` (`styles.css`), usada en el pie, la
portada y el panel de las pantallas de cuenta; el isotipo es el mismo SVG del
admin-site, en línea en `app.component.html`.

## Marca en Android

Ícono adaptativo y splash nativo con la marca, sin el logo de Flutter ni el
destello blanco al abrir (`android/app/src/main/res/`). El ícono es el
isotipo Laguna (cuadrado petróleo, dos ondas y un sol arena) sobre fondo
petróleo `#0B3C5D`. Los PNG se generan a partir del mismo trazado que
`LogoCotizapp` en `lib/core/widgets/marca.dart`.
