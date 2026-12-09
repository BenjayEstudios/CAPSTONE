# Mobile: lista para pasar a la API real

**Fecha:** 2026-11-21 · **Épica:** KAN-87 · **Tickets:** KAN-126, KAN-131, KAN-132, KAN-133, KAN-137

Deja la app lista para pasar a la API real con `USE_FAKES=false` el día que
exista `POST /auth/login`. Se auditaron los endpoints que ya existen contra
lo que la app manda y lee. Ninguna respuesta real rompe el parseo; los
huecos se cerraron del lado mobile, y lo que solo puede arreglar el backend
quedó en las "Notas para backend" de
[`API_CONTRACT.md`](../../apps/mobile/API_CONTRACT.md#notas-para-backend).

## Qué cambió

- **Vuelta de la pasarela por enlace profundo** (KAN-131). La app registra
  `cotizapp://app/<ruta>` (`AndroidManifest.xml`). Flutter entrega el path a
  go_router, así que `cotizapp://app/comprador/pedidos/12/pago` abre el
  resultado de esa orden. `POST /ordenes/:id/pago` manda ese enlace en
  `urlRetorno`.
  - **Arranque en frío**: si la app estaba cerrada, el destino viaja en
    `?destino=` por el splash (y por el login, si no había sesión) y se
    retoma al tener sesión, siempre que el perfil pueda verlo
    (`core/router/redireccion.dart`). Un logout desde adentro va al login
    sin destino.
  - Probado en el emulador en ambos casos: con la app cerrada y sin sesión,
    y con la app abierta.
- **Sesión validada con `GET /auth/me`** (KAN-126). La sesión guardada se
  restaura al tiro, para que la app abra sin red, y después se valida.
  - Con `401` vuelve al login. El JWT dura 8 h; antes la app abría
    "logueada" y fallaba en el primer request.
  - Con `200` refresca nombre, email y rol.
  - Sin red, sigue con lo guardado.
  - El token va explícito en el header (`ApiClient.get(token:)`), porque al
    restaurar todavía no está en la sesión.
- **Perfil por tipo de organización**. `Perfil.desdeOrganizacion` usa
  `organizacion.tipo` (`cliente` / `proveedor`) en vez del código de rol,
  igual que el backend. Así, un rol nuevo creado desde el admin sigue
  entrando.
- **Alertas sin `/alertas/proveedor`** (KAN-137). Si responde 404, la app
  arma una versión parcial con datos de endpoints que ya existen:
  - lo por cobrar, con `GET /liquidaciones/mias?estado=pendiente`;
  - los envíos por despachar, con `GET /ordenes?estado=por_despachar`;
  - el próximo martes, calculado en la app.

  La pantalla avisa que documentos y stock bajo todavía no llegan. Antes, la
  pestaña quedaba en error.
- **Calificar sin endpoint** (KAN-132). El 404 de
  `POST /ordenes/envios/:id/calificacion` muestra "Calificar todavía no está
  disponible" en vez del texto crudo de Fastify. El error ahora sale en
  color alerta.
- **Búsquedas**: el término se corta a 160 caracteres, el máximo del
  backend. Antes, un término más largo daba 400 y el evento se perdía.
- **Resumen del distribuidor** (KAN-133). Sin un mes elegido, abre en el
  mes en curso si ya tiene ventas, o en el anterior completo si no (los
  primeros días del mes, o el seed, que llega a octubre). Antes abría en
  "$0 · -100 %".
  - `mesElegidoProvider` guarda la elección.
  - `mesResumenProvider` resuelve el mes que se muestra.
- **Test**: `test/helpers/api_simulada.dart` es un backend de mentira por
  ruta para probar datasources remotos. Lo no registrado responde 404 como
  Fastify.

## Por qué

El usuario pidió dejar la app lista para clientes y proveedores. Lo único
que falta para usarla contra el backend real es `POST /auth/login`
([decisión abierta 10](../decisiones/DECISIONES-ABIERTAS.md)) y las rutas ⏳
del contrato. Lo que se podía resolver del lado mobile quedó resuelto, para
que ese día no haya sorpresas.

## Pruebas

`flutter analyze` está limpio y `flutter test` pasa 116 tests. Los tests
nuevos cubren:

- el enlace profundo (redirección con destino);
- `/auth/me` con 200, 401 y otra organización;
- el perfil por tipo de organización;
- la versión parcial de Alertas y el próximo martes.

## Archivos

- **Nuevos**:
  - `apps/mobile/test/helpers/api_simulada.dart`
  - `apps/mobile/test/features/alertas/alertas_remoto_test.dart`
- **Modificados en `apps/mobile/`**:
  - `android/app/src/main/AndroidManifest.xml`
  - `lib/core/router/{redireccion,rutas,app_router}.dart`
  - `lib/core/network/api_client.dart`
  - `lib/core/analitica/analitica.dart`
  - `lib/features/auth/{domain/perfil,domain/auth_repository,data/auth_datasource,data/auth_remote_datasource,data/auth_fake_datasource,data/auth_repository_impl,data/sesion_json,presentation/sesion_controller}.dart`
  - `lib/features/alertas/{data/alertas_data,domain/alertas,presentation/alertas_providers,presentation/alertas_page}.dart`
  - `lib/features/checkout/data/checkout_repository_impl.dart`
  - `lib/features/ordenes/presentation/cliente/calificar_sheet.dart`
  - `lib/features/estadisticas/presentation/{estadisticas_providers,ventas_view,resumen_proveedor_page}.dart`
  - `lib/features/catalogo/data/catalogo_repository_impl.dart` (comentario)
  - `test/core/redireccion_test.dart`
  - `test/features/auth/auth_repository_test.dart`
  - `test/features/panel/panel_flujo_test.dart`
  - `API_CONTRACT.md`, `README.md`
