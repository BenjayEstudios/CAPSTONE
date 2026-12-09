# Mobile: prueba contra la API productiva

**Fecha:** 2026-11-21 · **Épica:** KAN-87 · **Tickets:** KAN-126, KAN-135, KAN-137

Primera prueba de la app con `USE_FAKES=false` contra
`https://cotizapp.duckdns.org/api`, con el comprador (`compras@elfogon.test`)
y el distribuidor (`ventas@losandes.test`), en el emulador y con una sonda
que corre los repositorios remotos contra producción.

## Qué se encontró y qué cambió

- **El login fallaba con "No se pudo conectar con el servidor"**. No era la
  red: el cliente HTTP leía `sesionProvider` para el token, y la sesión
  depende del cliente (login, `/auth/me`), así que Riverpod cortaba el
  request con `CircularDependencyError`. Con fakes no se notaba.
  - Ahora `SesionController` deja el token y cómo expirar la sesión en
    `enlaceSesionProvider` (`core/network/api_client.dart`), que no depende
    de nadie.
  - En debug, los errores de red se escriben en el log con su causa real.
- **Alertas**: producción devuelve documentos con `estado = "falta"`,
  `revision` (`pendiente | aprobado | rechazado`) y el tipo `vigencia`. Antes
  un documento faltante salía "Al día".
  - Ahora "Falta el certificado de vigencia" y un documento rechazado son
    alertas urgentes.
  - La lista de documentos muestra Falta, Rechazado o En revisión.
- **Reseñas**: `GET /calificaciones/recibidas` no existe en producción.
  - En vez de quedar en error, la pestaña muestra el promedio y la cantidad
    (de la ficha pública de una oferta propia) y el % de entregas a tiempo
    (de `/proveedor/perfil`).
  - Avisa que los comentarios todavía no llegan.

Todo lo demás se ve bien con datos reales: inicio, ficha, carro, pedidos con
calificación, cuenta, resumen de ventas, órdenes, detalle, alertas. Lo que
solo puede arreglar el backend quedó en las "Notas para backend" de
[`API_CONTRACT.md`](../../apps/mobile/API_CONTRACT.md#notas-para-backend):

- el orden de `/ordenes`;
- el nombre del proveedor en las órdenes;
- `/calificaciones/recibidas`.

El índice del contrato marca ✅ las rutas que ya existen.

## Pruebas

`flutter analyze` limpio y `flutter test` con 121 tests. Los nuevos cubren:

- el login con los providers reales en modo API (`test/core/sesion_con_api_test.dart`);
- los documentos como los devuelve producción;
- la versión parcial de Reseñas.

No se probaron escrituras contra producción: confirmar el carro, pagar,
cambiar el estado de un envío y calificar.

## Archivos

- **Nuevos** (`apps/mobile/test/`): `core/sesion_con_api_test.dart`,
  `features/calificaciones/calificaciones_remoto_test.dart`
- **Modificados** (`apps/mobile/`):
  - `lib/core/network/api_client.dart`
  - `lib/features/auth/presentation/{sesion_controller,auth_providers}.dart`
  - `lib/features/alertas/{domain/alertas,data/alertas_data,presentation/alertas_providers,presentation/alertas_page}.dart`
  - `lib/features/calificaciones/{domain/calificaciones,data/calificaciones_data,presentation/calificaciones_page}.dart`
  - `test/features/alertas/alertas_remoto_test.dart`
  - `API_CONTRACT.md`
