# Isotipo animado en las cargas de la app mobile (1.0.0+6)

- **Fecha:** 2026-12-11
- **Épica:** KAN-87 (app mobile)
- **Ticket:** KAN-260. La web lo recibió en la
  [entrada del loading en el ecommerce y el admin-site](2026-12-11-loading-con-el-isotipo.md).
- **Autor:** agente mobile

## Qué cambió

La app espera con el isotipo de Cotizapp en vez del spinner de Material.
Es la opción 3 que eligió Samuel, **"La C que gira"**, igual que en la web:

- las tres líneas de velocidad y las dos ruedas quedan quietas;
- la C gira 360° cada 1,2 s, con la curva `Cubic(.6, .1, .4, .9)`;
- el check late en el mismo ciclo: escala de 0,85 a 1 y opacidad de 0,6
  a 1. Está completo al inicio y al final de la vuelta, cuando la C va lenta
  y queda derecha, y se apaga a la mitad, cuando gira más rápido;
- **sobre fondo oscuro**, la C y las ruedas van en blanco.

### Widget `CargandoCotizapp`

Está en `lib/core/widgets/cargando.dart`.

| Constructor | Tamaño | Texto |
|---|---|---|
| `CargandoCotizapp({tamano, texto, sobreOscuro})` | 68 dp de ancho por defecto (página) | Debajo del logo |
| `CargandoCotizapp.mini({texto, sobreOscuro})` | 20 dp | A la derecha, en fila |

- **Dibujo:** un `CustomPainter` (`IsotipoCargandoPainter`) con los mismos
  paths de `docs/diseno/logo/isotipo.svg` (viewBox 249 × 227), escalados al
  ancho pedido. Se descartó apilar tres SVG con `flutter_svg` por tres
  motivos:
  - la C gira sobre un pivote exacto dentro del mismo canvas;
  - el primer frame ya sale dibujado, sin esperar a que cargue un asset;
  - no hay que mantener tres archivos más en `assets/marca/`.

  Si el logo cambia, hay que copiar los paths nuevos al painter.
- **Pivote de la C:** `(162; 94,5)`, el centro del arco exterior (radio
  85,5) calculado desde sus dos extremos. El prompt daba "aproximadamente
  (162, 95)": con 94,5 el borde exterior de la C queda fijo y solo se mueve
  la apertura, sin bamboleo. Un test lo comprueba.
- **Animación:** un `AnimationController` de 1,2 s en `repeat()`. Se detiene
  solo cuando la pantalla sale de vista, por `TickerMode`.
- **Sin animaciones:** con `MediaQuery.disableAnimations` (accesibilidad →
  quitar animaciones) el controlador se detiene en 0 y queda el logo quieto,
  con la C derecha y el check completo.
- **Accesibilidad:** el logo lleva `Semantics(label: 'Cargando')`; el
  texto, si lo hay, se lee aparte.

### Dónde se usa

| Lugar | Antes | Ahora |
|---|---|---|
| `CargandoView` (y `AsyncValueView`, que la usa) | `CircularProgressIndicator` | `CargandoCotizapp()`, con `texto` opcional |
| Splash de Flutter (`splash_page.dart`) | Spinner aqua de 24 dp | `CargandoCotizapp(tamano: 52, sobreOscuro: true)` bajo el logo |
| Conexión (`conexion_page.dart`) | Spinner dentro del círculo de 72 | `CargandoCotizapp(tamano: 44)` en el mismo círculo |
| Comunas del checkout (`checkout_page.dart`) | `LinearProgressIndicator` | `CargandoCotizapp.mini(texto: 'Cargando comunas…')` en 56 dp de alto, el del campo |
| Seguimiento del courier (`seguimiento_courier.dart`) | `LinearProgressIndicator` de 2 dp | `CargandoCotizapp.mini(texto: 'Consultando el seguimiento…')` |

**Indicadores reemplazados:** 5 en el código. `CargandoView` cubre las 19
cargas de pantalla o sección, en 16 archivos: 6 usos directos y 13 por
`AsyncValueView`. Con los otros 4 lugares, son 23 puntos de carga en total.

**Lo que no cambió:**

- **Los botones que esperan** siguen con su `CircularProgressIndicator`:
  - Ingresar (login);
  - Pagar (checkout);
  - Aprobar pago (pasarela simulada);
  - Agregar al carro (ficha);
  - Pausar o Reanudar y Guardar (ofertas);
  - Enviar calificación.

  Mientras esperan están deshabilitados, con fondo gris claro, así que la C
  blanca no se vería. Además, a 18 dp el isotipo con cinco colores se lee
  como una mancha.
- **La barra de "guardando" del carro** (`LinearProgressIndicator` de 2 dp
  arriba de la lista) se mantiene: avisa de un guardado en curso sin mover
  el contenido.
- **Las barras de la distribución de reseñas** no son una carga.
- **Ningún flujo cambió.**

### Versión y APK

- **Versión 1.0.0+6** en `pubspec.yaml`: se instala encima de la +5.
- **Firma:** los dos APK van firmados con la keystore de la demo, en la
  carpeta principal.
- **Copia:** quedaron en `~/Desktop/PROJECTS/cotizapp-apk/`, sin borrar los
  anteriores.

| Archivo | Versión | API | SHA-256 |
|---|---|---|---|
| `cotizapp-qa-2026-12-12-v6.apk` | 1.0.0+6 (versionCode 6) | `https://cotizapp.duckdns.org/api` (`USE_FAKES=false`) | `ab9a32470386a931096722f1aadfd11478ddad2b303f51b82322be652b326d41` |
| `cotizapp-fake-2026-12-12-v6.apk` | 1.0.0+6 (versionCode 6) | Ninguna (`USE_FAKES=true`, reloj fijo en el 18-11-2026) | `599bedd5870852b79400996b3d4bc66c932722e68bea438740337ea4108dc684` |

`apksigner verify --print-certs` sobre los dos dio:

- un firmante, `CN=Cotizapp Demo, OU=Capstone, O=Duoc UC, L=Santiago, C=CL`;
- SHA-256 del certificado
  `6ce373ad5c698f659cf2860d3d448a62d8bf42926ff1e3b4906d2cf79aa75230`, el
  mismo de los APK anteriores.

El de QA trae compilada la URL `https://cotizapp.duckdns.org/api` y el fake
no. El widget no agrega dependencias: el de QA pesa 60,0 MB, igual que
el +5.

## Cómo se probó

- **`flutter analyze`:** sin problemas.
- **`flutter test`:** 211 tests en verde y 2 saltados, los de integración,
  que piden `API_LOCAL`. El nuevo `test/core/cargando_test.dart` comprueba:
  - que el ciclo avanza (a los 600 ms va en la mitad) y se repite;
  - que con `disableAnimations` no hay animaciones pendientes y el logo queda
    en t = 0;
  - la semántica "Cargando" y el texto;
  - los tamaños de página (68 dp) y mini (20 dp), con la proporción del
    isotipo;
  - que `CargandoView` usa el widget y no el spinner;
  - que el ciclo empieza y termina con la C derecha y el check completo;
  - que el pivote está a 85,5 de los dos extremos del arco exterior.

  Ningún test anterior buscaba el `CircularProgressIndicator`.
- **Emulador Pixel 8:** la app real con fakes y una latencia de 6 s, puesta
  solo para la captura con un `main` temporal fuera del repo. Se grabó el
  arranque con la sesión de Los Andes guardada: splash y Resumen cargando.
  Se revisó cuadro a cuadro que la C gira centrada: el borde exterior no se
  mueve, solo la apertura. Después se desinstaló la build debug y se apagó
  el emulador. Capturas en `~/Desktop/PROJECTS/cotizapp-demo/loading/`,
  fuera del repo:
  - `app-splash-cargando.png`: splash con la C blanca bajo el logo;
  - `app-resumen-cargando.png`: el Resumen del proveedor con la C a media
    vuelta;
  - `app-cargando.gif`: 2,4 s del Resumen cargando;
  - `app-cargando-cuadros.png`: 32 cuadros a 10 fps.

## Pendiente

- **La versión mini** (comunas del checkout y seguimiento del courier) no se
  vio en el emulador, solo en los tests.
- **Los APK +6** no se instalaron. Comparten el código de la build
  revisada en el emulador.

## Archivos

- **`apps/mobile/lib/core/widgets/cargando.dart`:** nuevo.
- **`apps/mobile/lib/core/widgets/estado_views.dart`:** `CargandoView` usa
  el widget.
- **`apps/mobile/lib/features/`:**
  - `auth/presentation/splash_page.dart`;
  - `conexion/presentation/conexion_page.dart`;
  - `checkout/presentation/checkout_page.dart`;
  - `ordenes/presentation/cliente/seguimiento_courier.dart`.
- **`apps/mobile/test/core/cargando_test.dart`:** nuevo.
- **`apps/mobile/pubspec.yaml`:** versión 1.0.0+6.
- **`apps/mobile/README.md`:** Demo, Estructura, Marca, Instalar y APK
  entregados.
- **`docs/desarrollo/DEMO-12-12-CHECKLIST-QA.md`:** el ítem del APK.
- **Esta entrada.** Su fila en `cambios/README.md` la agrega el agente docs.
