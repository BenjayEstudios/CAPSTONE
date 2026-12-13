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
portada y el panel de las pantallas de cuenta. El logo es el de la sección
[Logo](#logo), servido como archivo desde `src/marca/` en las dos apps.

**Ancho y fotos (2026-12-12, [cambio](../cambios/2026-12-12-ux-tienda-del-comprador.md)).**
El contenido del ecommerce llega hasta 1680 px, con márgenes de 16 a 48 px, y
las grillas suman columnas. Las fotos de producto se ven enteras
(`object-fit: contain` sobre blanco, en un cuadrado fijo), nunca recortadas.
Los paneles laterales (carro y categorías en teléfono) son `<dialog>` modales
con cabecera petróleo y botón de cerrar redondo de 44 px.

## Logo

Desde el 2026-12-11 ([cambio](../cambios/2026-12-11-logo-nuevo.md)), el logo
de Cotizapp reemplaza al isotipo Laguna de ondas y sol. Archivos, tamaños y
cuándo usar cada variante en [logo/](logo/README.md).

**El isotipo** es:

- una C gruesa petróleo, abierta a la derecha;
- un check turquesa claro que sale de su interior;
- tres líneas de velocidad (arena, aqua y turquesa claro);
- dos ruedas de carro.

Junta las tres ideas del producto: **c**otizar, elegir bien y comprar en un
carro.

**El texto** es "Cotiz" en petróleo y "app" en turquesa claro, en Outfit
SemiBold pasado a trazados.

| Color | Hex | En el logo |
|---|---|---|
| Petróleo | `#0B3C5D` | C, ruedas, "Cotiz", fondo del ícono de app |
| Turquesa claro | `#1FA6A0` | Check, "app", tercera línea |
| Aqua | `#9BE7DB` | Segunda línea |
| Arena | `#F6D29A` | Primera línea; más oscura que el `arena` de la paleta (`#F2E3C6`) para que se lea sobre blanco |

Son los mismos colores de la paleta Laguna. El turquesa `#13807B` sigue
siendo el color de acción de las interfaces; en el logo va el turquesa claro,
como en la hoja de diseño.

**Reglas de uso:**

- **Fondo claro:** `logo-horizontal.svg`.
- **Fondo petróleo u oscuro:** `logo-horizontal-fondo-oscuro.svg`, con la C,
  las ruedas y "Cotiz" en blanco.
- **A una tinta:** `logo-monocromo.svg`.
- **Tamaños chicos:**
  - bajo 64 px el ícono va sin líneas de velocidad;
  - a 16 px tampoco lleva ruedas: solo la C y el check.
- **Web:** en la cabecera del ecommerce va a 54 px de alto (40 en teléfono),
  y bajo 360 px de ancho de pantalla queda solo el isotipo.

## Indicador de carga

Desde el 2026-12-11 (KAN-260, [cambio](../cambios/2026-12-11-loading-con-el-isotipo.md))
la web espera con el isotipo: **la C que gira**. Las líneas de velocidad y las
ruedas quedan quietas, la C gira 360° en 1,2 s sobre el centro de su arco
exterior (162, 94.5 del viewBox, para que no "baile") y el check late
(escala 0,85 a 1). Con `prefers-reduced-motion: reduce` el logo queda quieto.

Es el componente `<app-cargando>`, igual en las dos apps
(`ecommerce/src/app/shared/cargando/` y `admin-site/src/app/shared/ui/`), con
el SVG en línea (sin pedir archivos a la red):

| Uso | Cómo | Qué se ve |
|---|---|---|
| Carga de una página o sección | `<app-cargando texto="Cargando el catálogo…" />` | Isotipo completo a 72 px, texto debajo, centrado. `role="status"`; sin texto anuncia "Cargando…" solo a lectores de pantalla. |
| Línea de estado chica (fila abierta, panel lateral) | `<app-cargando tamano="mini" texto="Cargando los envíos…" />` | Ícono de 20 px con el texto al lado. |
| Botón en espera | `@if (guardando()) { <app-cargando tamano="mini" sobreOscuro /> Guardando… }` | Ícono de 20 px junto a la etiqueta; decorativo (`aria-hidden`), porque la etiqueta ya dice qué pasa. |

- **`sobreOscuro`:** la C y las ruedas en blanco, para fondos petróleo y
  botones turquesa (`btn-primary`). En el mini sobre oscuro el check va en
  aqua `#9BE7DB`, porque el turquesa claro casi no se ve sobre el botón.
- **El mini** va sin líneas de velocidad, por la regla de tamaños chicos del
  logo.
- **Los textos** dicen qué se carga ("Buscando productos…", "Cargando
  órdenes…"), no un "Cargando…" genérico.
- **No reemplaza** el atenuado de una lista que se recarga con datos ya
  visibles (`.atenuado`, `.tabla-wrap.cargando`): eso se queda.

## Marca en Android

Ícono adaptativo y splash nativo con la marca, sin el logo de Flutter ni el
destello blanco al abrir (`android/app/src/main/res/`). Desde la versión
1.0.0+5 (2026-12-11) es el logo nuevo: el isotipo blanco sobre petróleo
`#0B3C5D`, con su versión monocroma para los íconos temáticos de Android 13+,
generado con `flutter_launcher_icons` desde [logo/png/](logo/README.md#png-e-ico-png).
Dentro de la app, `LogoCotizapp` (`lib/core/widgets/marca.dart`) dibuja los
mismos SVG que la web ([dónde va cada uno](logo/README.md#dónde-se-usa)).
