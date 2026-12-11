# App móvil lista para la demo: atribución, reloj del fake y APK de QA y de respaldo

**Fecha:** 2026-12-10 · **Épica:** KAN-87 · **Tickets:** KAN-201, KAN-229

## Qué cambió

- **Atribución de la foto en la ficha, con la regla de la web.** La ficha
  mostraba "Foto: Jumbo.cl (Jumbo.cl) · Imagen referencial, solo demo", que
  la web ya había quitado
  ([entrada](2026-12-10-fotos-de-producto-lupa-y-vista-ampliada.md)). Ahora
  `AtribucionFoto` se muestra **solo si `imagenAtribucion.licenciaUrl` trae
  valor**: las CC BY-SA de Open Food Facts, cuya licencia exige nombrar
  fuente, autor y licencia. Las fotos referenciales (Jumbo.cl, Unsplash) y las
  propias no muestran nada ni dejan espacio. El autor solo aparece si es
  distinto de la fuente (sin distinguir mayúsculas ni espacios). La app no
  tenía la línea "La imagen es de referencia…"; ya no queda ningún texto de
  ese tipo.
- **Reloj fijo en el modo fake.** `ahoraProvider`
  (`lib/core/fake/fake_providers.dart`) usaba `DateTime.now`, así que en
  diciembre el Resumen abría en noviembre y diciembre sin ventas ($0) y las
  Visitas de los últimos 30 días salían vacías. Con `USE_FAKES=true` el reloj
  ahora parte el **18-11-2026 a las 12:00** (la fecha de los tests y del
  recorrido del README) y avanza con el tiempo que lleva abierta la app; así
  las órdenes nuevas quedan después de las del seed y el seguimiento del
  courier simulado avanza. Con `USE_FAKES=false` sigue la hora real.
- **Versión 1.0.0+3** en `pubspec.yaml` y dos APK de release firmados con la
  keystore de la demo (ver abajo).
- **Documentación al día:** el README de mobile ya no dice que falta
  `POST /auth/login`; el recorrido de la demo tiene el APK de QA como
  principal (con sus diferencias: login escribiendo la clave, Webpay de
  integración, folio y cifras de QA) y el fake como respaldo; la sección
  "APK entregados" suma los dos nuevos y explica que comparten
  `applicationId`. `lib/features/README.md` marca como existentes todos los
  endpoints, `API_CONTRACT.md` describe la regla de la atribución y el
  encabezado de la épica KAN-87 ya no dice "falta la integración real".

## Por qué

Para la presentación del sábado 12-12 la demo usa la app contra QA, y hacía
falta un respaldo sin red que se viera igual de completo en cualquier fecha.
La atribución tenía que verse igual en la web y en la app.

## APK entregados

En `~/Desktop/PROJECTS/cotizapp-apk/` (los anteriores siguen ahí). Generados
en la carpeta principal del repo, con `android/key.properties`:

| Archivo | Versión | API | SHA-256 |
|---|---|---|---|
| `cotizapp-qa-2026-12-11.apk` | 1.0.0+3 | `https://cotizapp.duckdns.org/api` (`USE_FAKES=false`) | `40ba5f43a887568df44e77902d84e109184d815dd44a3afcbcfee87df4f241df` |
| `cotizapp-fake-2026-12-11.apk` | 1.0.0+3 | Ninguna (`USE_FAKES=true`) | `4f0ff3534fa92a2a45b9e8a903db102808d510fb2c82a462097cc45749309dd4` |

`apksigner verify --print-certs`: los dos verifican (esquema v2), firmante
`CN=Cotizapp Demo, OU=Capstone, O=Duoc UC, L=Santiago, C=CL`, certificado
SHA-256 `6ce373ad…aa75230`, el mismo del APK del 2026-12-10; no es la clave
debug. `aapt2 dump badging`: `cl.cotizapp.cotizapp_mobile`, `versionCode 3`,
`versionName 1.0.0`. El de QA lleva `https://cotizapp.duckdns.org/api`
embebida en `libapp.so`; el fake no.

Los dos tienen el mismo `applicationId` y firma: en un teléfono solo cabe
uno. El de respaldo va en otro teléfono o en el emulador, o hay que
desinstalar para cambiar. No se instalaron en ningún dispositivo.

## Cómo se probó

- `flutter analyze`: sin problemas.
- `flutter test`: 189 pasan, 2 saltados (los de `test/integracion`, que
  necesitan `--dart-define=API_LOCAL`).
- Tests nuevos:
  - `test/features/catalogo/atribucion_foto_test.dart`: Open Food Facts con
    `licenciaUrl` se ve y abre el origen; con `licenciaUrl` y sin
    `urlFuente` enlaza a la licencia y no repite el autor igual a la fuente;
    Jumbo.cl y Unsplash sin `licenciaUrl` no se ven y miden 0×0; sin
    atribución no se ve.
  - `test/core/fake/reloj_fake_test.dart` (sin sobreescribir el reloj): con
    fakes parte el 18-11-2026 y avanza; con la API real usa la hora real;
    con fakes el Resumen de Los Andes abre en octubre con $411.140 en 3
    envíos y neto $378.249, y las Visitas de 90 días dan 1094 vistas y 213
    clicks, como el README.

## Pendiente

- Probar los dos APK en el teléfono de la demo (no se instaló nada).
- `docs/desarrollo/DEMO-12-12.md` todavía dice que la demo de la app usa el
  APK con `USE_FAKES=true`; lo actualiza el agente de documentación.

## Archivos

- `apps/mobile/lib/features/catalogo/domain/atribucion_imagen.dart`
- `apps/mobile/lib/features/catalogo/presentation/widgets/atribucion_foto.dart`
- `apps/mobile/lib/core/fake/fake_providers.dart`
- `apps/mobile/test/features/catalogo/atribucion_foto_test.dart`
- `apps/mobile/test/core/fake/reloj_fake_test.dart` (nuevo)
- `apps/mobile/pubspec.yaml`
- `apps/mobile/README.md`, `apps/mobile/API_CONTRACT.md`,
  `apps/mobile/lib/features/README.md`
- `docs/epicas/EPICA-KAN-87-app-mobile.md`, `docs/epicas/README.md`
- `docs/cambios/2026-12-10-app-lista-para-la-demo.md`, `docs/cambios/README.md`
