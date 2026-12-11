# APK de la demo regenerados con el selector de pasarela (1.0.0+4)

**Fecha:** 2026-12-11 · **Épica:** KAN-87 (app móvil) · **Tickets:** KAN-233,
KAN-201

## Por qué

Los APK `cotizapp-qa-2026-12-11.apk` y `cotizapp-fake-2026-12-11.apk`
(1.0.0+3) se generaron el 10-12 a las 22:10, antes del commit `56c3114` de
KAN-233. Ese commit agrega al checkout de la app el selector **Pagar con**
(Webpay Plus o PayPal). Sin regenerarlos, la demo habría mostrado una app sin
la función que se presenta.

## Qué cambió

- **Degradación sin KAN-233 en QA, verificada y probada.** Hasta que se
  despliegue el PR #36, QA responde **404** a `GET /api/pagos/metodos`
  (comprobado el 11-12). La app ya lo manejaba: el 404 llega como
  `NotFoundFailure`, `metodosPagoProvider` queda en error y el checkout:
  - no muestra el selector;
  - no manda `pasarela` en `POST /ordenes/:id/pago`, así que el backend usa
    su pasarela por defecto, Webpay en QA;
  - deja pagar igual que el 1.0.0+3.

  Un 404 no cierra la sesión: solo la cierra un 401 con token. Se agregaron
  dos pruebas en `test/features/checkout/selector_pasarela_test.dart` que
  pasan el 404 real de Fastify por `ApiClient` y el datasource remoto. Una
  prueba el repositorio y la otra el checkout completo. La prueba anterior
  inyectaba la falla directo en el datasource.
- **Casos ya cubiertos:** con una sola pasarela no hay selector ni
  `pasarela` en el body. Con `webpay` y `paypal` aparece el selector con
  Webpay Plus preseleccionado y se manda la elegida.
- **Versión 1.0.0+4** en `pubspec.yaml`: instala encima de la +3.

## APK entregados

En `~/Desktop/PROJECTS/cotizapp-apk/`; los anteriores siguen ahí. Los dos
están firmados con la keystore de la demo y verificados con `apksigner verify
--print-certs` (esquema v2): certificado `CN=Cotizapp Demo, OU=Capstone,
O=Duoc UC, L=Santiago, C=CL`, SHA-256
`6ce373ad5c698f659cf2860d3d448a62d8bf42926ff1e3b4906d2cf79aa75230`. Es el
mismo que el de los APK del 11-12.

| Archivo | Versión | API | SHA-256 |
|---|---|---|---|
| `cotizapp-qa-2026-12-12.apk` | 1.0.0+4 | `https://cotizapp.duckdns.org/api` (`USE_FAKES=false`) | `3ed0d57690549001d92856753d545d28e2a4e23c9bcae1b4fc1545905ec5d680` |
| `cotizapp-fake-2026-12-12.apk` | 1.0.0+4 | Ninguna (`USE_FAKES=true`, reloj fijo en el 18-11-2026) | `cc16e3a9b65f039580d1cfedf210e9701218cb3f9f74a9a5d494a8b3f2ee7cfa` |

Comandos: los del [README de mobile](../../apps/mobile/README.md#release-kan-138).

## Cómo se ve el checkout

| Backend | Paso 3 del checkout | Pago | En Mis pedidos |
|---|---|---|---|
| QA sin el PR #36 (hoy) | Sin "Pagar con" | Webpay, como el 1.0.0+3 | "Tarjeta de crédito o débito" si la API no manda `pasarela` |
| QA con el PR #36 (`PASARELAS=webpay,paypal`) | "Pagar con" con Webpay Plus marcado y PayPal | La elegida; PayPal abre `urlPago` en el navegador | "Tarjeta (Webpay)" o "Tarjeta (PayPal)" |
| Modo fake | "Pagar con" con las dos | Pasarela simulada de la app con cualquiera | "Tarjeta (PayPal)" si se eligió PayPal |

## Archivos

- `apps/mobile/pubspec.yaml`: versión 1.0.0+4.
- `apps/mobile/test/features/checkout/selector_pasarela_test.dart`: pruebas
  del 404.
- `apps/mobile/README.md`: tabla de la demo y APK entregados.
- `docs/desarrollo/DEMO-12-12.md` y `docs/desarrollo/DEMO-12-12-CHECKLIST-QA.md`:
  nombre y versión del APK.
- `docs/epicas/EPICA-KAN-87-app-mobile.md` y `docs/epicas/README.md`: versión
  de los APK.

## Pendiente

- Probar los APK en el teléfono de la demo, sin emulador.
- Después del deploy del PR #36, comprobar en el teléfono que aparece el
  selector y que PayPal vuelve con **Volver a Cotizapp**.
