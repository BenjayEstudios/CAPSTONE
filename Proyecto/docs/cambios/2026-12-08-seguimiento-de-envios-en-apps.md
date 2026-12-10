# Seguimiento del courier en la app y el ecommerce, y APK contra QA

**Fecha:** 2026-12-08 · **Épicas:** KAN-87 (mobile), KAN-85 (ecommerce),
KAN-88 · **Tickets:** KAN-215, KAN-132, KAN-201, KAN-138

Usa la API del [courier preparado vía Envíame](2026-12-08-courier-via-enviame.md):

- `envioCourier` en `PATCH /ordenes/envios/:id/estado`;
- `GET /ordenes/envios/:id/seguimiento`.

## Mobile (`apps/mobile`)

- **Comprador, detalle del pedido:** cada envío de despacho despachado o
  entregado muestra "Courier: <estado>" y "Seguimiento <código>", con un botón
  para copiar el código.
  - Widget nuevo `SeguimientoCourier` (`presentation/cliente/seguimiento_courier.dart`).
  - Modelo, repositorio y datasources en `features/ordenes`:
    `domain/seguimiento*.dart`, `data/seguimiento_*.dart` y
    `presentation/seguimiento_providers.dart`.
  - Un `404 SIN_ENVIO_COURIER` o un error no muestran nada.
  - `pedido_page.dart` solo suma una línea.
- **Distribuidor:**
  - al pasar un envío a "despachado", el aviso dice
    `CM-xxxx: despachado · seguimiento <código>` (de `envioCourier`);
  - el detalle de la orden muestra el mismo bloque de seguimiento.
  - `cambiarEstadoEnvio` devuelve también `codigoSeguimiento`; el récord
    crece, sin romper a quien lo usa.
- **Fake** (`lib/core/fake/fake_courier.dart`): misma forma que el courier
  simulado del backend.
  - Código `SIM-FAKE-<envío>`.
  - El estado avanza desde la hora en que se despachó.
  - Solo lo ven el comprador dueño y el proveedor del envío.
  - `FakeBackend.cambiarEstadoEnvio` agrega `envioCourier` al despachar.
- **`GET /auth/me`:** con `organizacion` en la respuesta, la sesión guardada
  refresca el nombre de la organización.
  - Si el `id` no calza, o el `tipo` ya no da el mismo perfil, descarta la
    sesión.
  - Sin el campo (backend anterior), queda la guardada.
- No se tocaron los widgets de precio del catálogo, el carro ni las líneas
  del pedido.

## Ecommerce (`apps/ecommerce`)

- Componente nuevo `app-seguimiento-courier`
  (`features/pedidos/seguimiento-courier.component.ts`), con su servicio
  `core/pedidos/seguimiento.service.ts` y sus modelos
  `core/models/seguimiento.models.ts`.
- En el detalle de la orden (Mis pedidos, y el resultado del pago), cada
  envío de despacho despachado o entregado muestra el estado del courier y el
  código.
- `detalle-orden` solo suma el import y una línea de la plantilla.

## APK de release contra QA

- `flutter doctor`: Android SDK 36 en `~/Android/Sdk`, licencias aceptadas,
  JDK de Android Studio.
- Comando, ahora también en el README de mobile:

  ```bash
  cd Proyecto/apps/mobile
  flutter build apk --release --dart-define=USE_FAKES=false \
    --dart-define=API_URL=https://cotizapp.duckdns.org/api
  ```

- Salió `build/app/outputs/flutter-apk/app-release.apk`, de 58,3 MB. El
  binario no se versiona.
- **Firma:** en la carpeta donde se compiló no hay `android/key.properties`
  ni la keystore `cotizapp-demo.jks`, así que el APK salió firmado con la
  **clave debug** (`CN=Android Debug`).
  - Sirve para probar.
  - No actualiza un APK firmado con la keystore de la demo: hay que
    desinstalar primero.
  - Para firmarlo con la de la demo, hay que compilar donde estén esos dos
    archivos (sección "Firma" del README).

## Tests

- **Mobile:**
  - `test/features/ordenes/seguimiento_courier_test.dart`: fake, avance en el
    tiempo, permisos, API simulada, `SIN_ENVIO_COURIER` y `envioCourier`;
  - `seguimiento_flujo_test.dart`: el widget en el detalle del pedido;
  - casos nuevos de `/auth/me` en `auth_repository_test.dart`.
- **Ecommerce:** `features/pedidos/seguimiento-courier.spec.ts`.

## Pendiente

- Probar el APK en un teléfono contra QA: login, pago Webpay con vuelta a la
  app y seguimiento.
- Firmar con la keystore de la demo.
