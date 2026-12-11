# Logo nuevo de Cotizapp en la app mobile (1.0.0+5)

- **Fecha:** 2026-12-11
- **Épica:** KAN-87 (app mobile)
- **Ticket:** sin ticket en Jira; lo pidió Samuel para la presentación del
  12-12. La web lo recibió en la
  [entrada del logo nuevo](2026-12-11-logo-nuevo.md).
- **Autor:** agente mobile

## Qué cambió

La app dejó el isotipo Laguna (cuadrado petróleo con dos ondas y un sol) y
usa el logo elegido por Samuel: la C petróleo con el check turquesa, las
líneas de velocidad y las ruedas. Son los mismos archivos que la web, de
[`docs/diseno/logo/`](../diseno/logo/README.md).

### Ícono del launcher

- Lo genera `flutter_launcher_icons` 0.14.4 (nueva dependencia de
  desarrollo), con la configuración al final de `pubspec.yaml` y los PNG
  copiados a `apps/mobile/assets/icono/`:
  - **Android 7:** `ic_launcher.png`, el ícono redondeado.
  - **Android 8+:** el adaptive icon, con el foreground sobre `#0B3C5D`.
  - **Android 13+:** la versión monocroma, para los íconos temáticos.
- **`adaptive_icon_foreground_inset: 0`:** el paquete agrega por defecto un
  inset de 16 %, pero el foreground ya viene inscrito en la zona segura (el
  isotipo ocupa el 49 % del lienzo). Con el inset el símbolo quedaba chico.
- **Archivos viejos:** se borraron los `mipmap-*/ic_launcher_foreground.png`
  y `drawable/ic_launcher_background.xml`. El fondo pasa al color
  `ic_launcher_background` de `values/colors.xml`, y los foreground nuevos
  van en `drawable-*dpi/`.
- **iOS:** la app no tiene carpeta `ios/`, así que va con `ios: false`. La
  configuración (`icono-app-cuadrado-1024.png` con `remove_alpha_ios: true`)
  queda lista para cuando se cree.

### Splash nativo

- **Android 12+:** el sistema dibuja el ícono adaptativo (ya con el logo
  nuevo) sobre el fondo `tinta` (`#0B3C5D`) de `values-v31/styles.xml`.
- **Android 7 a 11:** `launch_background.xml` (en `drawable` y
  `drawable-v21`) tenía solo el color. Ahora lleva al centro
  `drawable-*dpi/launch_logo.png`: el foreground reescalado a 160 dp por
  densidad, el mismo tamaño con que lo muestra Android 12.

### Logo dentro de la app

- **`LogoCotizapp`** (`lib/core/widgets/marca.dart`) dejó de ser un
  `CustomPainter` y dibuja los SVG de `assets/marca/` con `flutter_svg`
  (nueva dependencia). Tiene dos constructores:
  - `.isotipo()`;
  - `.horizontal()`.

  Los dos aceptan `sobreOscuro` (por defecto `true`, la variante blanca).
  El widget ocupa siempre su caja (alto por la proporción del SVG), así el
  layout no salta mientras carga el asset.
- **`NombreCotizapp`** ("Coti" + "zapp" en texto Manrope) se eliminó: el
  logo horizontal ya trae el nombre.

| Pantalla | Antes | Ahora |
|---|---|---|
| Login | Isotipo Laguna en un recuadro + "Cotizapp" en texto | `logo-horizontal-fondo-oscuro.svg` a 64 de alto |
| Splash de Flutter (al restaurar la sesión) | Isotipo Laguna + texto | `logo-horizontal-fondo-oscuro.svg` a 64 de alto |
| Encabezado del Inicio (comprador) y del Resumen (distribuidor) | Isotipo Laguna de 34 | `isotipo-blanco.svg` a 34 de alto |
| Cuenta | — | `logo-horizontal.svg` a 28 de alto, al pie, sobre fondo claro |

No hay pantalla "Acerca de"; el pie de Cuenta es el único lugar con fondo
claro donde corresponde la marca.

**Anillo del login:** el anillo decorativo de arriba a la izquierda se
corrió a la esquina (`left: -80, top: -90`, 180 de diámetro). En su
posición anterior rodeaba el recuadro del isotipo viejo, pero cruzaba la C
del logo horizontal; se vio en la captura del emulador.

### Tamaño del APK

- **`flutter_svg`** (con `vector_graphics` y el parser XML) suma unos 480 KB
  de código por ABI en `libapp.so`. En el APK universal son 1,5 MB: de
  58,4 MB a 60,0 MB el de QA, un 2,6 % más.
- **En un teléfono arm64** pesan solo los 460 KB de su ABI.
- **Los PNG del ícono y del splash** cambian el tamaño en menos de 100 KB.

Se dejó así: redibujar el logo en código evitaba la dependencia, pero
duplicaba a mano los trazados del script que genera los SVG.

### Versión y APK

- **Versión 1.0.0+5** en `pubspec.yaml`: se instala encima de la +4.
- **Firma:** los dos APK van firmados con la keystore de la demo, en la
  carpeta principal.
- **Copia:** quedaron en `~/Desktop/PROJECTS/cotizapp-apk/`, sin borrar los
  anteriores.

| Archivo | Versión | API | SHA-256 |
|---|---|---|---|
| `cotizapp-qa-2026-12-12-logo.apk` | 1.0.0+5 (versionCode 5) | `https://cotizapp.duckdns.org/api` (`USE_FAKES=false`) | `17b63ef8766bb97801a89b22cd45d3813c99d1098ddbdb5c98ddff64c2902506` |
| `cotizapp-fake-2026-12-12-logo.apk` | 1.0.0+5 (versionCode 5) | Ninguna (`USE_FAKES=true`, reloj fijo en el 18-11-2026) | `f3ff3389cac526a60f4d6a40a6d90b7c79f8ae62ef48d055ae8151bff0f07d80` |

`apksigner verify --print-certs` sobre los dos dio:

- `Verifies`, con el esquema v2;
- un firmante, `CN=Cotizapp Demo, OU=Capstone, O=Duoc UC, L=Santiago, C=CL`;
- SHA-256 del certificado
  `6ce373ad5c698f659cf2860d3d448a62d8bf42926ff1e3b4906d2cf79aa75230`, el
  mismo de los APK anteriores.

El de QA trae compilada la URL `https://cotizapp.duckdns.org/api` y el fake
no.

## Cómo se probó

- **`flutter analyze`:** sin problemas.
- **`flutter test`:** 204 tests en verde y 2 saltados, los de integración, que
  piden `API_LOCAL`. El nuevo `test/core/marca_test.dart` comprueba:
  - qué SVG usa cada variante, con su proporción;
  - que los cuatro SVG estén empaquetados;
  - que el widget ocupe su caja antes de cargar el SVG;
  - que el logo esté en el splash, el login, el encabezado del comprador y
    Cuenta.

  Ningún test anterior dependía del logo viejo.
- **Emulador Pixel 8 (API 37), con el APK fake instalado.** Capturas en
  `~/Desktop/PROJECTS/cotizapp-demo/logo/capturas/` (fuera del repo):
  - `app-launcher-cajon.png` y `app-launcher-icono-ampliado.png`: el ícono
    en el cajón de apps, con la máscara circular del launcher;
  - `app-splash-nativo.png`: el splash de Android 12+;
  - `app-login.png`;
  - `app-encabezado-comprador.png` y `app-encabezado-proveedor.png`;
  - `app-cuenta-fondo-claro.png`.

## Pendiente

- **Splash de Android 7 a 11** (`launch_logo.png`): no se vio en un
  dispositivo. El emulador es API 37, que usa el splash del sistema.
- **Ícono monocromo** de Android 13+: no se probó con los íconos temáticos
  activados.
- **APK de QA:** no se instaló. Comparte el código del fake y solo cambia la
  API.

## Archivos

- **`apps/mobile/pubspec.yaml` y `pubspec.lock`:** versión 1.0.0+5,
  `flutter_svg`, `flutter_launcher_icons`, `assets/marca/` y la
  configuración del ícono.
- **`apps/mobile/assets/marca/*.svg`** y **`apps/mobile/assets/icono/*.png`**:
  nuevos.
- **`apps/mobile/android/app/src/main/res/`:**
  - `mipmap-*/ic_launcher.png` y `mipmap-anydpi-v26/ic_launcher.xml`;
  - `values/colors.xml`;
  - `drawable-*dpi/` con `ic_launcher_foreground.png`,
    `ic_launcher_monochrome.png` y `launch_logo.png`, nuevos;
  - `drawable/launch_background.xml` y `drawable-v21/launch_background.xml`;
  - `values-v31/styles.xml`, solo el comentario;
  - borrados: `mipmap-*/ic_launcher_foreground.png` y
    `drawable/ic_launcher_background.xml`.
- **`apps/mobile/lib/`:**
  - `core/widgets/marca.dart`;
  - `features/auth/presentation/{login_page,splash_page,cuenta_page}.dart`;
  - `features/catalogo/presentation/inicio_comprador_page.dart`;
  - `features/estadisticas/presentation/resumen_proveedor_page.dart`.
- **`apps/mobile/test/core/marca_test.dart`:** nuevo.
- **`apps/mobile/README.md`:** sección Marca, Demo, Stack y APK entregados.
- **`docs/`:**
  - `diseno/logo/README.md`, en "Dónde se usa";
  - `diseno/IDENTIDAD-VISUAL.md`, en "Marca en Android";
  - `epicas/EPICA-KAN-87-app-mobile.md` y `epicas/README.md`;
  - `desarrollo/DEMO-12-12-CHECKLIST-QA.md` y `desarrollo/DEMO-12-12.md`;
  - esta entrada y su fila en `cambios/README.md`.
