# apps/mobile

App Flutter de Cotizapp para los dos perfiles del marketplace (epic KAN-87):

- **Comprador** (cliente pyme): home, categorías y búsqueda, listado con
  filtros, ficha con comparador de proveedores (con despacho y retiro de
  cada uno, sin ofertas sin stock), carro multiproveedor, checkout con un
  solo pago, mis pedidos y Mi perfil (datos y empresa, con RUT y teléfono
  validados).
- **Distribuidor** (proveedor): estadísticas de venta, visitas y conversión,
  calificaciones recibidas, órdenes (filtros, badge "por preparar", detalle
  con historial y calificación, anular productos con motivo), alertas,
  documentos de la empresa, liquidaciones con depósito anticipado y sus
  ofertas (pausar, reanudar, cupo y precio por caja, KAN-229), con
  **Cargar lista con IA**: le saca una foto a su lista de precios (o elige
  una de la galería, un PDF o pega el texto), revisa lo que leyó la IA y lo
  aplica (KAN-236; [entrada](../../docs/cambios/2026-12-12-mobile-lista-con-ia.md)).
- **Los dos:** recuperar contraseña desde el login y cambiar contraseña
  (con el ojito y la política de 12 caracteres en vivo). Revisión del
  2026-12-12: [entrada](../../docs/cambios/2026-12-12-mobile-revision-de-diseno-y-funciones.md).

Después del login la app navega según el rol del usuario: `comprador` ve
Inicio / Carro / Pedidos / Cuenta y `proveedor` ve Resumen / Órdenes /
Ofertas / Alertas / Cuenta (Reseñas se abre desde el encabezado del Resumen
desde KAN-229). Los roles internos (admin, editor,
soporte) se rechazan: usan `apps/admin-site`. La sesión queda guardada en
el almacenamiento seguro del dispositivo (Keystore / Keychain) y un 401 de
la API la cierra.

## Demo

Para la presentación del 12-12 hay dos APK firmados con la keystore de la
demo (ver [APK entregados](#apk-entregados)):

| APK | Para qué | Datos |
|---|---|---|
| `cotizapp-qa-2026-12-12-v8.apk` | **Principal.** La app real contra la API de QA (`https://cotizapp.duckdns.org/api`, `USE_FAKES=false`) | Los de QA, a la fecha real. Lo que se hace en la app se ve en la web y al revés |
| `cotizapp-fake-2026-12-12-v8.apk` | **Respaldo** si falla la red o QA (`USE_FAKES=true`) | El seed en memoria, con el reloj fijo en el 18-11-2026 |

Los dos son la versión 1.0.0+8, con el logo nuevo de Cotizapp en el ícono, el
splash, el login y los encabezados, el isotipo animado en las cargas
(ver [Marca](#marca)), la pantalla del distribuidor en revisión (KAN-259) y
la integración del 12-12: Cargar lista con IA (cámara, galería, PDF o
texto), depósito anticipado con selección de entregas y aprobación del
admin, Mi perfil y Cambiar contraseña, y las órdenes del proveedor con
anulación de productos.
Con el APK de QA, esa pantalla necesita el backend de KAN-259 en QA; sin él,
`contacto@laspalmas.test` no entra (`USUARIO_NO_ACTIVO`).

**Los dos tienen el mismo `applicationId`** (`cl.cotizapp.cotizapp_mobile`) y
la misma firma: instalar uno reemplaza al otro. Para tener los dos a mano,
el de respaldo va en otro teléfono o en el emulador; en el mismo teléfono
hay que desinstalar (o instalar encima) para cambiar de uno a otro.

### Modo fake (respaldo)

Corre completa sin backend (`USE_FAKES=true` es el default): todo sale de
un backend en memoria cargado con el seed (`lib/core/fake/`), con las mismas
reglas que la API. Lo que hace el comprador lo ve el distribuidor y al
revés. Reiniciar la app vuelve al seed. No hace falta levantar
`apps/backend` ni la base.

**Reloj fijo:** con `USE_FAKES=true` la app parte el **18-11-2026 a las
12:00** y avanza con el tiempo que lleva abierta (`ahoraProvider`, en
`lib/core/fake/fake_providers.dart`). El seed llega hasta octubre y
noviembre, así que en cualquier fecha real el Resumen, las Visitas y las
Alertas salen con los números de la tabla de abajo. Con `USE_FAKES=false` se
usa la hora real del teléfono.

Como el seed, el catálogo es solo de alimentos (KAN-222): la categoría
"Aseo y desechables" está oculta y los guantes de nitrilo (producto 17)
archivados, así que el comprador ve 16 productos en 14 categorías. Su oferta
de Los Andes (34) queda pausada, pero la analítica de septiembre y octubre la
cuenta como publicada, como en `seed.ts`.

Atajo: con las funciones de
[docs/desarrollo/ATAJOS-DE-TERMINAL.md](../../docs/desarrollo/ATAJOS-DE-TERMINAL.md)
instaladas, los pasos 1 y 2 se reducen a `mobile-demo`.

### 1. Levantar el emulador

```bash
flutter emulators                     # debe listar Pixel_8
flutter emulators --launch Pixel_8    # o abrirlo desde Android Studio
flutter devices                       # esperar a que aparezca emulator-5554
```

### 2. Correr la app

```bash
cd Proyecto/apps/mobile
flutter pub get
flutter run -d emulator-5554
```

Si quedó una sesión abierta de una prueba anterior, la app entra directo a
ese perfil: ir a **Cuenta → Cerrar sesión** antes de empezar. Si la app ya
está corriendo, `R` en la terminal de `flutter run` la reinicia (hot
restart) sin reinstalar.

### 3. Recorrido

Las cifras de la tabla son las del **modo fake** (APK de respaldo o
`flutter run`), con el reloj en el 18-11-2026. Con el **APK de QA** los pasos
son los mismos, con estas diferencias:

- El login no tiene tarjetas de acceso rápido: escribir el correo y la clave
  (`compras@elfogon.test` / `ventas@losandes.test`, clave común en
  [CUENTAS-DE-PRUEBA.md](../../docs/desarrollo/CUENTAS-DE-PRUEBA.md)).
- **Pagar** abre Webpay en el navegador (QA usa `PASARELA=webpay` en
  integración, con la tarjeta de prueba de Transbank) y vuelve con **Volver
  a Cotizapp** al enlace `cotizapp://app/...`. El folio es el que asigne QA,
  no `CM-90012`.
- El Resumen, las Visitas, las Reseñas y las Alertas muestran los datos de
  QA a la fecha real, no los números de la tabla.

**Comprador** (tarjeta **Comprador · El Fogón** en el login):

| Paso | Qué hacer | Qué se ve |
|---|---|---|
| 1 | Abrir la app y tocar **Comprador · El Fogón** | Splash, login y entra como `compras@elfogon.test` |
| 2 | **Inicio → Abarrotes → Aceite vegetal maravilla** | Comparador por precio por unidad: Los Andes (caja de 4 a $49.960 = $12.490 c/u, ★ 4,7, 24 h) vs Valle Central (caja de 3 a $38.670 = $12.890 c/u, ★ 3,8, 48 h): la caja de Valle Central es más barata, pero la unidad sale más cara; ordenar por **Calificación** |
| 3 | **Agregar al carro** en Los Andes | Aviso "Agregado al carro" y el badge de Carro sube a 4 |
| 4 | Buscador: escribir `queso`; probar **Filtros** | 2 resultados mientras se escribe; categoría, plazo, caja chica, orden |
| 5 | **Carro** | Un grupo por proveedor con plazo y subtotal, despacho ("gratis si sumas…"), ahorro y total. Cada línea muestra "$X por caja (N un.) · $Y c/u" (2 cajas de leche, 1 de queso, 2 de tomate). Si se piden más cajas que el stock, aviso y "Ir a pagar" bloqueado |
| 6 | **Ir a pagar** | Checkout: quién compra, entrega por proveedor (elegir **Retiro en Bodega Quilicura** para Los Andes: su despacho pasa a $0), pago |
| 7 | **Pagar** | Pasarela simulada con el folio `CM-90012` y el monto |
| 8 | **Aprobar pago** | "¡Pago aprobado!", folio y reparto por proveedor; el carro queda vacío |
| 9 | **Pedidos → CM-90012** | Un envío por proveedor con su seguimiento ("Por despachar") |
| 10 | Cuenta → **Cerrar sesión** | Vuelve al login |

**Distribuidor** (tarjeta **Distribuidor · Los Andes**):

| Paso | Qué hacer | Qué se ve |
|---|---|---|
| 11 | Entrar como Los Andes → **Resumen** | Abre en noviembre si se pagó en el paso 8 (KPIs vs el mismo tramo de octubre); si no, en octubre, el último mes con ventas. **Octubre**: $411.140 en 3 envíos, neto $378.249 en el encabezado. Venta semanal (tocar una barra), productos más vendidos y los 3 envíos por despachar que vencen primero |
| 12 | Resumen → **Visitas → Últimos 90 días** | 1094 vistas, 213 clicks, 19,5% de conversión; vistas por día, por producto y por comuna |
| 13 | **Órdenes** | `CM-90012` de El Fogón (si se pagó en el paso 8) y `CM-10002` listo para retiro; **Empezar a preparar** / **Marcar entregado** con confirmación |
| 14 | **Resumen → Reseñas** (botón del encabezado) | 4,7 con 6 calificaciones, distribución, 96,5% de entregas a tiempo y los comentarios |
| 15 | **Alertas** | $150.733 por cobrar (próximo martes), stock bajo en leche y posta negra |
| 15b | **Ofertas** | Sus 13 ofertas (12 publicadas; los guantes de nitrilo, pausados por el catálogo solo de alimentos) con precio por caja y cupo Cotizapp (aceite: $49.960 la caja de 4, 40 cajas); filtro por estado y búsqueda. **Pausar** el aceite (confirmar): queda "Pausada" y el comprador ya no ve a Los Andes en el comparador del aceite; **Reanudar** lo devuelve. **Editar**: cupo en cajas o "Sin cifra", y precio por caja (sobre $67.548 avisa que supera el tope de la ficha) |
| 15c | **Ofertas → Cargar lista con IA → Sacar foto** (o **Elegir de la galería**: `lista-precios-ejemplo.png`) → **Leer con IA y simular** | En el modo fake la foto "lee" siempre la lista de ejemplo (como `IA_EXTRACTOR=falso`): aceite, leche y azúcar **Se actualiza** (confianza alta), crema y mozzarella **Se crea** (la mozzarella con confianza media y la nota de la IA), salsa de soya **No encontrado**. Desmarcar la crema → **Aplicar 4 filas** → "1 oferta creada y 3 actualizadas. 2 filas omitidas." → **Ver mis ofertas**: 14 ofertas, aceite a $48.960 con 35 cajas. Con el APK de QA lee la IA real (10 a 20 s) si QA tiene `ANTHROPIC_API_KEY`; si no, muestra "no está configurada" |
| 16 | Volver como comprador → **Pedidos → CM-90012** | El envío de Los Andes en el estado que le puso el distribuidor; si está entregado, **Calificar a Los Andes Food Service** |

Casos extra para mostrar validaciones:

- Clave incorrecta (`compras@elfogon.test` / `otra`): "Correo o contraseña incorrectos."
- Distribuidor en revisión (`contacto@laspalmas.test` / `Cotizapp.2026`, KAN-259): entra, pero en vez de la
  navegación del distribuidor ve "Tu cuenta está en revisión. Sube tus documentos desde la web en
  cotizapp.duckdns.org", el estado de cada documento (en el fake: Inicio de actividades rechazado con su
  motivo, Resolución sanitaria en revisión y Certificado de vigencia sin subir) y **Cerrar sesión**.
- **Revisión del 12-12** (modo fake):
  - Login → **¿Olvidaste tu contraseña?**: pide el correo y avisa que llega un enlace que se abre en el
    navegador. El ojito muestra la contraseña.
  - Comprador → **Cuenta → Mi perfil**: RUT de la empresa con puntos y guion (valida el dígito
    verificador), teléfono `+56 9 …`; **Cambiar contraseña** con los 5 requisitos en vivo (la clave
    nueva vale para el próximo login).
  - Ficha del aceite: cada distribuidor muestra **Despacho a domicilio** y **Retiro en bodega** con
    check o cruz. Una oferta con cupo 0 ya no aparece.
  - Distribuidor → **Órdenes**: badge con los envíos por preparar, búsqueda y chips por estado; en una
    orden por preparar, **Anular productos** (motivo y detalle) y el historial al final.
  - Distribuidor → **Alertas → Liquidaciones y depósito anticipado**: en el seed todo lo entregado ya
    está liquidado, así que primero marcar entregado `CM-10002` (Órdenes); después **Pedir depósito
    anticipado** lista las entregas que se pueden adelantar, todas marcadas: al desmarcar una, el
    backend recalcula el monto elegido, el tramo, la comisión y lo que llega; lo no elegido se paga
    el martes, sin comisión. Se confirma en un diálogo con el resumen y queda una **solicitud
    pendiente de aprobación** (Cotizapp la aprueba o rechaza en el admin-site y avisa por correo),
    que se puede cancelar desde la tarjeta; debajo, el historial de solicitudes. Con fakes, Valle
    Central (`pedidos@vallecentral.test`) ya trae dos entregas elegibles (`CM-10009` y `CM-10010`)
    y la tarjeta de la solicitud trae **Aprobar** y **Rechazar** del admin simulado.
  - Distribuidor → **Cuenta → Documentos de la empresa**: estado de cada documento.
- Rol interno (`admin@cotizapp.test` / `Cotizapp.2026`): no entra, usa el panel de administración.
- Botón Atrás de Android en cualquier pestaña: vuelve a la primera pestaña del perfil.
- **Rechazar pago** en la pasarela: la orden queda guardada y se puede reintentar (también desde Mis pedidos).
- Como `pedidos@vallecentral.test`: **Alertas** muestra la resolución sanitaria vencida (urgente) y un envío por despachar.
- Como `compras@dulcehogar.test`: **Pedidos → CM-10010** tiene envíos entregados sin calificar.
- **+** en una tarjeta del inicio o del listado: agrega la oferta más barata sin abrir la ficha ("… de Los Andes al carro", con **Ver carro**).
- Vuelta de la pasarela por enlace profundo (con la app abierta o cerrada; sin sesión pasa por el login y retoma):
  `adb shell am start -a android.intent.action.VIEW -d "cotizapp://app/comprador/pedidos/11/pago"` → "¡Pago aprobado!" de `CM-10011`.
- Pago con la API real (`USE_FAKES=false`): con Webpay (`metodo: "POST"`) la app abre
  `<API_URL>/pagos/webpay/ir?token_ws=<token>`, que envía el formulario a Webpay; con PayPal
  (`"GET"`) abre `urlPago`. Al terminar, el backend muestra el resultado y el botón
  **Volver a Cotizapp**, que abre ese mismo enlace profundo (ver `API_CONTRACT.md`).
- Pago en local con el emulador y la pasarela simulada: el backend redirige a
  `PUBLIC_BASE_URL` (en local, `http://localhost:8000`), que dentro del
  emulador no es el computador y la página queda en negro. Mapear el puerto
  antes de pagar: `adb reverse tcp:8000 tcp:8000`. Con un teléfono real,
  `PUBLIC_BASE_URL` tiene que ser una dirección que el teléfono alcance.
- Medios de pago: solo la tarjeta se puede elegir; transferencia y línea de
  crédito aparecen como "Próximamente", igual que en la web (decisión abierta
  16). En los pedidos, la tarjeta se nombra por la pasarela: "Tarjeta (Webpay)",
  o "Tarjeta (PayPal)" si la API manda `pasarela: "paypal"`.
- Pasarela (KAN-233): con tarjeta, el paso 3 del checkout muestra **Pagar con**
  (Webpay Plus o PayPal) cuando `GET /pagos/metodos` trae más de una; viene
  marcada la por defecto. Con una sola, o si esa lectura falla, no aparece y el
  pago va a la por defecto, como antes. Con los fakes se ven las dos, pero
  ambas pagan en la pasarela simulada; el pedido queda como "Tarjeta (PayPal)"
  si se eligió PayPal. PayPal (`metodo: "GET"`) se abre en el navegador
  externo y vuelve con **Volver a Cotizapp**, igual que Webpay.

## Usuarios de prueba

Los del seed (`packages/infrastructure/README.md`), clave `Cotizapp.2026`.
Con `USE_FAKES=true` el login muestra tarjetas de acceso rápido (Comprador ·
El Fogón y Distribuidor · Los Andes) que llenan el formulario e ingresan.
Con `USE_FAKES=false` (APK de QA) se escribe el correo y la clave.

| Correo | Perfil en la app |
|---|---|
| compras@elfogon.test | Comprador (El Fogón) |
| compras@dulcehogar.test | Comprador (Dulce Hogar) |
| ventas@losandes.test | Distribuidor (Los Andes) |
| pedidos@vallecentral.test | Distribuidor (Valle Central) |
| comercial@frigosur.test | Distribuidor (FrigoSur) |
| contacto@laspalmas.test | Distribuidor en revisión: solo la pantalla de revisión (KAN-259) |
| admin@cotizapp.test | Rechazado: rol interno |

## Estructura

```
lib/
├── core/
│   ├── app.dart          # widget raíz (MaterialApp.router, locale es-CL)
│   ├── analitica/        # eventos del comprador (vistas, búsquedas, clicks) -> POST /eventos/lote
│   ├── config/           # AppConfig: API_URL y USE_FAKES por --dart-define
│   ├── error/            # Failure — errores tipados, con code y detalle del backend
│   ├── fake/             # FakeBackend en memoria + copia del seed (USE_FAKES=true)
│   ├── format/           # CLP, plazos, fechas, RUT, teléfono y política de contraseña (con sus formateadores)
│   ├── network/          # ApiClient (Dio) hacia apps/backend
│   ├── router/           # go_router, redirect por perfil, enlaces cotizapp://app/<ruta>, shells
│   ├── theme/            # ThemeData Laguna (AppColors, Manrope)
│   └── widgets/          # marca (logo en SVG, ondas, encabezado Laguna), cargando (isotipo animado), estados, gráficos, campo de contraseña con ojito
├── features/             # una por feature, Clean Architecture (ver su README)
└── main.dart             # entrypoint (ProviderScope + runApp)
test/                     # espejo de lib/
test/integracion/         # contra un backend local real; se saltan sin --dart-define=API_LOCAL
assets/marca/             # SVG del logo (copia de docs/diseno/logo/), empaquetados en la app
assets/icono/             # PNG del ícono del launcher; solo los lee flutter_launcher_icons
API_CONTRACT.md           # endpoints que usa la app: los que existen y los que faltan
```

Ver `lib/features/README.md` para las reglas de cada feature.

## Stack

- Riverpod para DI y estado.
- go_router para navegación.
- Dio como cliente HTTP.
- intl para formatos en es-CL.
- flutter_secure_storage para guardar la sesión.
- url_launcher para abrir la pasarela de pago en el navegador.
- flutter_svg para el logo.
- image_picker (cámara y galería, con la foto achicada en el teléfono) y
  file_picker (PDF) para Cargar lista con IA. Ninguno pide permisos: la
  cámara es la app de cámara del sistema y la galería y el PDF, los
  selectores del sistema. Por eso el `AndroidManifest.xml` **no** declara
  `CAMERA` (declararlo sin pedirlo en tiempo de ejecución hace que Android
  rechace abrir la cámara); declara la cámara como opcional
  (`uses-feature ... required="false"`) y la consulta a
  `android.media.action.IMAGE_CAPTURE` en `<queries>` (Android 11+).
- flutter_launcher_icons (dev) para generar el ícono del launcher.

## Marca

El logo de Cotizapp elegido el 2026-12-11 (detalle en
[docs/diseno/logo/](../../docs/diseno/logo/README.md)). Los archivos son
copias de los de `docs/diseno/logo/`: si el logo cambia, se regenera allá y
se vuelven a copiar.

- **En la app**, `LogoCotizapp` (`lib/core/widgets/marca.dart`) dibuja los
  SVG de `assets/marca/` con `flutter_svg`:

  | Constructor | Archivo | Dónde |
  |---|---|---|
  | `LogoCotizapp.horizontal()` | `logo-horizontal-fondo-oscuro.svg` | Login y splash de Flutter, sobre el degradado petróleo |
  | `LogoCotizapp.isotipo()` | `isotipo-blanco.svg` | Encabezados del Inicio (comprador) y del Resumen (distribuidor) |
  | `LogoCotizapp.horizontal(sobreOscuro: false)` | `logo-horizontal.svg` | Pie de la pestaña Cuenta, sobre fondo claro |
  | `LogoCotizapp.isotipo(sobreOscuro: false)` | `isotipo.svg` | Sin uso por ahora |

  El widget ocupa siempre su caja (alto por la proporción del SVG), así el
  layout no salta mientras carga el asset. `flutter_svg` suma unos 480 KB de
  código por ABI (unos 1,5 MB al APK universal).
- **Cargas** (KAN-260, opción 3 "La C que gira"): `CargandoCotizapp`
  (`lib/core/widgets/cargando.dart`) es el isotipo con las líneas y las
  ruedas quietas, la C girando una vuelta cada 1,2 s
  (`Cubic(.6, .1, .4, .9)`) sobre el centro de su arco exterior (162; 94,5
  en el viewBox) y el check latiendo (escala 0,85 a 1, opacidad 0,6 a 1).
  Se dibuja con un `CustomPainter` con los mismos paths de `isotipo.svg`, no
  con `flutter_svg`: el pivote es exacto y el primer frame sale dibujado. Si
  el logo cambia, hay que copiar los paths nuevos ahí.

  | Uso | Dónde |
  |---|---|
  | `CargandoCotizapp()` (68 dp) | `CargandoView` y `AsyncValueView`: todas las cargas de pantalla y sección |
  | `CargandoCotizapp(tamano: 52, sobreOscuro: true)` | Splash de Flutter, bajo el logo |
  | `CargandoCotizapp(tamano: 44)` | Conexión, mientras prueba `GET /health-check` |
  | `CargandoCotizapp.mini(texto: ...)` (20 dp) | Comunas del checkout |

  Una pantalla muestra **una sola carga a la vez** (revisión del
  2026-12-12): si arma su contenido con varias fuentes, espera a todas con
  `primeraCargaPendiente` (Inicio, Resumen, Liquidaciones); el carro solo
  muestra la barra fina al guardar, no al tirar para refrescar; y el
  seguimiento del courier espera con un texto quieto.

  Con "quitar animaciones" del sistema (`MediaQuery.disableAnimations`)
  muestra el logo quieto; la semántica es "Cargando". Los botones que
  esperan (Ingresar, Pagar, Guardar, etc.) siguen con su
  `CircularProgressIndicator`: mientras esperan están deshabilitados, con
  fondo gris claro, y la C blanca no se vería.
- **Ícono del launcher**: lo genera `flutter_launcher_icons` (configuración
  al final de `pubspec.yaml`) desde `assets/icono/`:

  ```bash
  dart run flutter_launcher_icons
  ```

  Escribe `ic_launcher.png` (Android 7, ícono redondeado), el adaptive icon
  (`drawable-*dpi/ic_launcher_foreground.png` sobre `#0B3C5D`) y el
  monocromo de Android 13+ (`ic_launcher_monochrome.png`). El foreground ya
  viene dentro de la zona segura, por eso `adaptive_icon_foreground_inset: 0`.
  No hay carpeta `ios/`: la configuración de iOS (`icono-app-cuadrado-1024.png`
  con `remove_alpha_ios: true`) queda lista con `ios: false`.
- **Splash nativo**: fondo `#0B3C5D` con el isotipo blanco al centro. En
  Android 12+ lo dibuja el sistema con el ícono adaptativo
  (`values-v31/styles.xml`); en Android 7 a 11, `launch_background.xml` con
  `drawable-*dpi/launch_logo.png` (el foreground a 160 dp, generado desde
  `android-adaptive-foreground-1024.png`).

## Configuración

| Variable | Default | Uso |
|---|---|---|
| `API_URL` | `http://10.0.2.2:8000` en Android, `http://localhost:8000` en el resto | Base URL de `apps/backend` |
| `USE_FAKES` | `true` | `true`: datos fake del seed, sin backend, con el reloj fijo en el 18-11-2026. `false`: todo contra la API, con la hora real |

Con `USE_FAKES=false` la app usa la API real en todo: login de compradores
y distribuidores (`POST /auth/login`, sesión validada con `GET /auth/me`),
catálogo, carro, checkout y pago, pedidos, panel del proveedor y ofertas.
Todos los endpoints que usa existen en el backend
([`API_CONTRACT.md`](API_CONTRACT.md) tiene la forma de cada uno).

## Cómo correrlo

```bash
flutter pub get

# Con fakes (no necesita backend)
flutter run

# Contra el backend local desde el emulador Android
flutter run --dart-define=USE_FAKES=false

# Dispositivo físico (IP de tu máquina en la red local)
flutter run --dart-define=USE_FAKES=false --dart-define=API_URL=http://192.168.1.50:8000

# O todo desde .env
cp .env.example .env
flutter run --dart-define-from-file=.env
```

La pantalla **Conexión** muestra a qué API apunta la app, si usa fakes y
si `GET /health-check` responde.

## Release (KAN-138)

### Generar el APK

Siempre en la carpeta principal del repo, donde están
`android/key.properties` y la keystore (ver "Firma"); en otra carpeta sale
firmado con la clave debug (salvo que se enlacen, ver
[En un worktree](#en-un-worktree)).

Los APK de la demo llevan la versión explícita en el comando, la misma que
`version:` de `pubspec.yaml` (desde la +8): `--build-name=1.0.0
--build-number=8`. Si se sube una, se sube la otra.

El de respaldo, en modo fake (funciona completo sin backend y en cualquier
teléfono):

```bash
cd Proyecto/apps/mobile
flutter build apk --release --dart-define=USE_FAKES=true
# -> build/app/outputs/flutter-apk/app-release.apk (~58 MB, sirve en cualquier Android 7+)
```

Para uno más liviano por arquitectura:
`flutter build apk --release --split-per-abi --dart-define=USE_FAKES=true`
(usar el `app-arm64-v8a-release.apk` en teléfonos actuales).

El principal, contra la API de QA (`https://cotizapp.duckdns.org/api`):

```bash
cd Proyecto/apps/mobile
flutter build apk --release \
  --dart-define=USE_FAKES=false \
  --dart-define=API_URL=https://cotizapp.duckdns.org/api
# -> build/app/outputs/flutter-apk/app-release.apk (~58 MB)
```

nginx expone el backend en `/api`. Con este APK el pago por Webpay abre
`https://cotizapp.duckdns.org/api/pagos/webpay/ir?...` y vuelve a la app por
`cotizapp://app/...` (ver `API_CONTRACT.md`). Firmar con la keystore de la
demo (ver "Firma"): sin `android/key.properties` en la carpeta donde se
compila, sale firmado con la clave debug.

#### En un worktree

Un worktree de git (p. ej. `.claude/worktrees/<agente>/`) no trae
`key.properties` ni la keystore, porque no se versionan. Para firmar con la
de la demo, se **enlazan** desde la carpeta principal y se **desenlazan** al
terminar. Nunca se copian ni se imprime su contenido
(las contraseñas están en `key.properties`):

```bash
PRINCIPAL=~/Desktop/PROJECTS/CAPSTONE/Proyecto/apps/mobile/android
cd <worktree>/Proyecto/apps/mobile
ln -s "$PRINCIPAL/key.properties"    android/key.properties
ln -s "$PRINCIPAL/cotizapp-demo.jks" android/cotizapp-demo.jks
flutter build apk --release --build-name=1.0.0 --build-number=8 \
  --dart-define=USE_FAKES=false \
  --dart-define=API_URL=https://cotizapp.duckdns.org/api
# ... y el fake con --dart-define=USE_FAKES=true
rm android/key.properties android/cotizapp-demo.jks   # borra solo los enlaces
```

`storeFile` se resuelve desde `android/` (`rootProject.file`), por eso la
keystore se enlaza ahí. Los dos nombres están en `android/.gitignore`, así
que los enlaces tampoco se pueden commitear por error.

`apksigner` necesita Java y en esta máquina no hay uno en el sistema
(`exec: java: not found`). Se usa el que trae Android Studio,
`JAVA_HOME=/snap/android-studio/current/jbr`, y su `bin` va también en el
`PATH`, porque el script de `apksigner` ejecuta `java` a secas:

```bash
export JAVA_HOME=/snap/android-studio/current/jbr
PATH="$JAVA_HOME/bin:$PATH" ~/Android/Sdk/build-tools/36.0.0/apksigner \
  verify --print-certs build/app/outputs/flutter-apk/app-release.apk
```

### Firma

`android/app/build.gradle.kts` firma el release con lo que diga
`android/key.properties`:

```properties
storeFile=cotizapp-demo.jks
storePassword=...
keyAlias=cotizapp-demo
keyPassword=...
```

- La keystore de la demo es `android/cotizapp-demo.jks` (PKCS12, RSA 2048,
  válida 10.000 días, `CN=Cotizapp Demo, OU=Capstone, O=Duoc UC`). La generó
  Samuel en su máquina; **ni la keystore ni `key.properties` se versionan**
  (`android/.gitignore`). Para compartirla, por un canal privado, nunca en el
  repo.
- **Sin `key.properties`** el release se firma con la clave debug: compila
  igual en cualquier máquina, pero ese APK no actualiza uno firmado con la
  keystore de la demo (hay que desinstalar primero).
- Para crear otra keystore:

  ```bash
  keytool -genkeypair -keystore android/cotizapp-demo.jks -storetype PKCS12 \
    -alias cotizapp-demo -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Cotizapp Demo, OU=Capstone, O=Duoc UC, L=Santiago, C=CL"
  ```

  (`keytool` viene con Android Studio: `/snap/android-studio/current/jbr/bin/keytool`).
- Verificar con qué se firmó un APK:
  `apksigner verify --print-certs build/app/outputs/flutter-apk/app-release.apk`
  (en `~/Android/Sdk/build-tools/<versión>/`; necesita el Java de Android
  Studio, ver [En un worktree](#en-un-worktree)).

### Instalar

- **Emulador o teléfono por cable**: `adb install -r build/app/outputs/flutter-apk/app-release.apk`.
  Si ya hay una versión debug instalada (firma distinta), antes
  `adb uninstall cl.cotizapp.cotizapp_mobile`.
- **Teléfono sin cable**: pasar el `.apk` (Drive, correo, WhatsApp), abrirlo
  y aceptar "Instalar apps de origen desconocido" para esa app. La primera
  vez Play Protect puede advertir que la app no es de la tienda: "Instalar de
  todas formas".
- La versión sale de `pubspec.yaml` (`version: 1.0.0+8` desde los APK de la
  integración del 12-12, `*-2026-12-12-v8.apk`, que además la fijan con
  `--build-name`/`--build-number`): subir el número de build (`+9`, ...) para
  que un APK nuevo se instale encima del anterior.
- El APK de QA y el de respaldo comparten `applicationId` y firma: en un
  mismo teléfono solo puede haber uno. Para tener los dos, el de respaldo va
  en otro teléfono o en el emulador; si no, desinstalar
  (`adb uninstall cl.cotizapp.cotizapp_mobile`) o instalar encima el que toque.

### APK entregados

Se guardan fuera del repo, en `~/Desktop/PROJECTS/cotizapp-apk/`, con la
fecha en el nombre. Los anteriores no se borran.

| Archivo | Versión | API | Incluye |
|---|---|---|---|
| `cotizapp-qa-2026-12-09.apk` | 1.0.0+1 | QA (`USE_FAKES=false`) | Firmado con la keystore de la demo |
| `cotizapp-qa-2026-12-10.apk` | 1.0.0+2 | QA (`USE_FAKES=false`) | Pestaña Ofertas y Reseñas desde el Resumen (KAN-229). Ofertas necesita en QA el backend del PR #27 |
| `cotizapp-qa-2026-12-11.apk` | 1.0.0+3 | QA (`USE_FAKES=false`) | Atribución de la foto solo si la licencia la exige (como la web) |
| `cotizapp-fake-2026-12-11.apk` | 1.0.0+3 | Ninguna (`USE_FAKES=true`) | Reloj fijo en el 18-11-2026 y la misma atribución. Mismo `applicationId` que el de QA |
| `cotizapp-qa-2026-12-12.apk` | 1.0.0+4 | QA (`USE_FAKES=false`) | Selector de pasarela Webpay o PayPal (KAN-233). Mientras QA no tenga el backend de KAN-233, no muestra el selector y paga con Webpay como el +3 |
| `cotizapp-fake-2026-12-12.apk` | 1.0.0+4 | Ninguna (`USE_FAKES=true`) | Reloj fijo en el 18-11-2026; el selector muestra Webpay Plus y PayPal, y los dos pagan en la pasarela simulada |
| `cotizapp-qa-2026-12-12-logo.apk` | 1.0.0+5 | QA (`USE_FAKES=false`) | Lo del +4 con el logo nuevo: ícono del launcher, splash, login, encabezados y Cuenta |
| `cotizapp-fake-2026-12-12-logo.apk` | 1.0.0+5 | Ninguna (`USE_FAKES=true`) | Lo del +4 con el logo nuevo |
| `cotizapp-qa-2026-12-12-v6.apk` | 1.0.0+6 | QA (`USE_FAKES=false`) | Lo del +5 con el isotipo animado en las cargas (KAN-260) |
| `cotizapp-fake-2026-12-12-v6.apk` | 1.0.0+6 | Ninguna (`USE_FAKES=true`) | Lo del +5 con el isotipo animado en las cargas |
| `cotizapp-qa-2026-12-12-v7.apk` | 1.0.0+7 | QA (`USE_FAKES=false`) | Lo del +6 con la pantalla del distribuidor en revisión (KAN-259); en QA necesita el backend de KAN-259 |
| `cotizapp-fake-2026-12-12-v7.apk` | 1.0.0+7 | Ninguna (`USE_FAKES=true`) | Lo del +6 con la pantalla de revisión (`contacto@laspalmas.test`) |
| `cotizapp-qa-2026-12-12-v8.apk` | 1.0.0+8 | QA (`https://cotizapp.duckdns.org/api`, `USE_FAKES=false`) | **El de la demo del 12-12.** Lo del +7 con la integración del 12-12 (base `351959b`): Cargar lista con IA (cámara, galería, PDF o texto), depósito anticipado con selección y aprobación del admin, Mi perfil y Cambiar contraseña, órdenes del proveedor con anulación. 61.360.220 B |
| `cotizapp-fake-2026-12-12-v8.apk` | 1.0.0+8 | Ninguna (`USE_FAKES=true`) | **Respaldo de la demo.** Lo mismo que el de QA, con el seed en memoria y el reloj en el 18-11-2026. 62.113.884 B |

Todos van firmados con la keystore de la demo (`CN=Cotizapp Demo`),
verificado con `apksigner verify --print-certs`. El SHA-256 de cada archivo
está en la [entrada del 2026-12-10](../../docs/cambios/2026-12-10-app-lista-para-la-demo.md)
(hasta 1.0.0+3), en la [del 2026-12-11](../../docs/cambios/2026-12-11-apk-de-la-demo-con-selector-de-pasarela.md)
(1.0.0+4), en la [del logo nuevo](../../docs/cambios/2026-12-11-logo-nuevo-en-la-app-mobile.md)
(1.0.0+5) y en la [del loading](../../docs/cambios/2026-12-11-loading-en-la-app.md)
(1.0.0+6), en la [de la pantalla de revisión](../../docs/cambios/2026-12-11-apk-v7-pantalla-de-revision.md)
(1.0.0+7) y en la [del APK v8](../../docs/cambios/2026-12-12-apk-v8-integracion-12-12.md)
(1.0.0+8). Los +8 se instalan encima del +7: mismo `applicationId` y mismo
certificado (SHA-256
`6ce373ad5c698f659cf2860d3d448a62d8bf42926ff1e3b4906d2cf79aa75230`).

## Calidad

```bash
flutter analyze
flutter test
```

`dart_test.yaml` corta cualquier test a 1 minuto para que un test colgado
no bloquee el CI.

Diseño (revisión del 2026-12-12), en `test/features/diseno/`:

- `pantallas_tamanos_test.dart` recorre las pantallas de los dos perfiles y
  la del distribuidor en revisión en un teléfono de 360 × 640 dp con la
  letra al 130 % y en una tablet de 1280 × 800, y falla con cualquier
  desborde.
- `una_sola_carga_test.dart` pone latencia en los fakes y revisa cuadro a
  cuadro que nunca haya más de una carga en pantalla.

La app no tiene tema oscuro: con el teléfono en modo oscuro se ve igual.

Los datasources remotos se prueban sin backend con `test/helpers/api_simulada.dart`
(respuestas por ruta; lo no registrado responde 404 como Fastify).

Capturas del flujo de Cargar lista con IA, sin emulador (PNG al tamaño del
Pixel 8, con Manrope y los íconos cargados; no corre en `flutter test`):

```bash
flutter test test/capturas --dart-define=CAPTURAS=/tmp/capturas \
  --dart-define=FOTO_LISTA=$HOME/Desktop/PROJECTS/cotizapp-demo/lista-precios-ejemplo.png
```

`test/integracion/` corre la app contra un backend **local** de verdad (login
real, red real) y se salta si no se le da la URL. Con la base recién sembrada
(ver `docs/desarrollo/OPERAR-LA-BASE.md`; nunca QA ni una base compartida:
modifica datos y los deja como estaban):

```bash
flutter test test/integracion --dart-define=API_LOCAL=http://127.0.0.1:8000
```

`lista_ia_api_local_test.dart` necesita ese backend con `IA_EXTRACTOR=falso`
(sin IA real ni clave).
