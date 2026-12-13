# KAN-87 — App mobile (cliente y distribuidor)

**Estado:** 🔄 App completa contra la API real (QA) y en modo fake; APK de QA y de respaldo firmados para la demo (1.0.0+8 con la integración del 12-12: lista con IA con cámara, anticipo con aprobación, Mi perfil y anulación de productos; antes 1.0.0+7 con la pantalla del distribuidor en revisión). Falta el APK contra producción ·
**Responsable:** Samuel Alarcón · **App:** `apps/mobile`

Una sola app Flutter para los dos perfiles del marketplace: el comprador
(catálogo, comparador, carro, checkout, pedidos) y el distribuidor
(estadísticas, visitas, calificaciones, órdenes, alertas). Navega según el
rol después del login.

## Cerrado

"Cerrado" acá significa: pantallas, estado y tests listos con la API real
(`USE_FAKES=false`, todos los endpoints existen) y con el fake del seed
(`USE_FAKES=true`), que queda como respaldo sin red para la demo y para los
tests.

| Ticket | Historia | Entrada | API |
|---|---|---|---|
| KAN-125 | Estructura base de la app | [estructura base](../cambios/2026-10-23-mobile-estructura-base.md), [rediseño](../cambios/2026-10-23-mobile-rediseno-para-la-demo.md) | — |
| KAN-126 | Login y navegación según perfil | [login](../cambios/2026-10-23-mobile-login-y-navegacion-por-perfil.md) | ✅ `POST /auth/login` |
| KAN-127 | Home, categorías y búsqueda | [catálogo](../cambios/2026-10-23-mobile-catalogo-y-comparador.md) | ✅ `/categorias`, `/catalogo/productos` |
| KAN-128 | Listado con filtros | [catálogo](../cambios/2026-10-23-mobile-catalogo-y-comparador.md) | ✅ `/catalogo/productos` |
| KAN-129 | Ficha con comparador de proveedores | [catálogo](../cambios/2026-10-23-mobile-catalogo-y-comparador.md) | ✅ `/catalogo/productos/:id` |
| KAN-130 | Carro multiproveedor | [carro](../cambios/2026-11-18-mobile-carro-multiproveedor.md) | ✅ `/carro` |
| KAN-131 | Checkout y pago | [checkout](../cambios/2026-11-18-mobile-checkout-y-pago.md) | ✅ `/carro/confirmar`, opciones de entrega, comunas, pago (Webpay) |
| KAN-132 | Mis pedidos | [pedidos](../cambios/2026-11-18-mobile-mis-pedidos.md), [seguimiento](../cambios/2026-12-08-seguimiento-de-envios-en-apps.md) | ✅ `/ordenes`, calificar, `/ordenes/envios/:id/seguimiento` |
| KAN-133 | Estadísticas de venta | [ventas](../cambios/2026-11-18-mobile-estadisticas-de-venta.md) | ✅ `/estadisticas/proveedor/ventas` |
| KAN-134 | Visitas y conversión | [visitas](../cambios/2026-11-18-mobile-visitas-y-conversion.md) | ✅ `/estadisticas/proveedor`, `/eventos/lote` |
| KAN-135 | Calificaciones recibidas | [reseñas](../cambios/2026-11-18-mobile-calificaciones-recibidas.md) | ✅ `/calificaciones/recibidas` |
| KAN-136 | Órdenes vigentes | [órdenes](../cambios/2026-11-18-mobile-ordenes-vigentes.md) | ✅ `/ordenes`, `PATCH .../estado` |
| KAN-137 | Alertas que requieren atención | [alertas](../cambios/2026-11-18-mobile-alertas-del-distribuidor.md) | ✅ `/alertas/proveedor` |
| KAN-138 | Build de release para la demo | [release](../cambios/2026-11-18-mobile-build-de-release.md) | — |
| KAN-229 | Ofertas del proveedor en la app: ver, pausar, reanudar, cupo y precio | [ofertas](../cambios/2026-12-10-ofertas-del-proveedor-en-la-app.md) | ✅ `GET /ofertas`, `PATCH /ofertas/:id` (probado contra un backend local con la rama integrada); `producto.imagenUrl` desde el 2026-12-10 ([entrada](../cambios/2026-12-10-imagen-del-producto-en-mis-ofertas.md)) |
| KAN-236 (en la app) | Cargar lista con IA desde Mis ofertas: foto, galería, PDF o texto, revisión con confianza y aplicar | [lista con IA](../cambios/2026-12-12-mobile-lista-con-ia.md) | ✅ `POST /ofertas/importar-ia?simular=` (probado contra un backend local con `IA_EXTRACTOR=falso`); en el APK 1.0.0+8 ([entrada](../cambios/2026-12-12-apk-v8-integracion-12-12.md)), con la cámara probada en el emulador; falta probarla en el teléfono |

## Pendiente

- **KAN-201, integración con la API real:** `POST /auth/login` ya existe y los
  endpoints que usa la app responden con el contrato (verificado el
  2026-11-21, [entrada](../cambios/2026-11-21-mobile-endpoints-verificados-contra-la-api.md),
  y [prueba contra QA](../cambios/2026-11-21-mobile-prueba-con-la-api-productiva.md)).
  El diseño Laguna y la app lista para la API real (sesión validada con
  `GET /auth/me`, enlace profundo `cotizapp://app/`) se integraron el
  2026-12-08 ([entrada](../cambios/2026-12-08-mobile-laguna-y-api-real-integrados.md)).
  El 2026-12-08 también se generó el APK de release contra QA
  (`API_URL=https://cotizapp.duckdns.org/api`, `USE_FAKES=false`; comando en el
  [README de mobile](../../apps/mobile/README.md#release-kan-138)), y la app usa
  la `organizacion` de `GET /auth/me` y el seguimiento del courier
  ([entrada](../cambios/2026-12-08-seguimiento-de-envios-en-apps.md)). Desde
  el 2026-12-09 los APK salen firmados con la keystore de la demo, y el
  2026-12-10 quedaron los de la presentación: `cotizapp-qa-2026-12-11.apk`
  (principal, contra QA) y `cotizapp-fake-2026-12-11.apk` (respaldo sin red,
  con el reloj del fake fijo en el 18-11-2026), versión 1.0.0+3
  ([entrada](../cambios/2026-12-10-app-lista-para-la-demo.md)). El
  2026-12-11 se regeneraron con el selector de pasarela (KAN-233):
  `cotizapp-qa-2026-12-12.apk` y `cotizapp-fake-2026-12-12.apk`, versión
  1.0.0+4 ([entrada](../cambios/2026-12-11-apk-de-la-demo-con-selector-de-pasarela.md)).
  El mismo día salió la 1.0.0+5 con el logo nuevo de Cotizapp en el ícono
  del launcher, el splash, el login y los encabezados:
  `cotizapp-qa-2026-12-12-logo.apk` y `cotizapp-fake-2026-12-12-logo.apk`
  ([entrada](../cambios/2026-12-11-logo-nuevo-en-la-app-mobile.md)).
  Después salió la 1.0.0+6, con el isotipo animado en las cargas (KAN-260):
  `cotizapp-qa-2026-12-12-v6.apk` y `cotizapp-fake-2026-12-12-v6.apk`
  ([entrada](../cambios/2026-12-11-loading-en-la-app.md)).
  Luego la 1.0.0+7, que suma la pantalla del distribuidor en revisión
  (KAN-259): `cotizapp-qa-2026-12-12-v7.apk` y
  `cotizapp-fake-2026-12-12-v7.apk`
  ([entrada](../cambios/2026-12-11-apk-v7-pantalla-de-revision.md)). La
  última es la 1.0.0+8 (12-12, base `351959b`), con la integración del 12-12:
  Cargar lista con IA con cámara, galería, PDF o texto; depósito anticipado
  con selección y aprobación del admin; Mi perfil y Cambiar contraseña, y
  las órdenes del proveedor con anulación: `cotizapp-qa-2026-12-12-v8.apk` y
  `cotizapp-fake-2026-12-12-v8.apk`, misma firma que el +7, se instalan
  encima ([entrada](../cambios/2026-12-12-apk-v8-integracion-12-12.md)).
  Falta probarlos en el teléfono de la demo.
- **APK apuntando al API productivo** (criterio de KAN-138): falta el dominio
  de producción. El comando está listo en el
  [README de mobile](../../apps/mobile/README.md#release-kan-138).
- **Pasarela real** (KAN-148): `POST /ordenes/:id/pago` ya existe (Webpay
  Plus y PayPal) y devuelve `urlPago`, `token` y `metodo`. La app registra
  `cotizapp://app/` y manda `urlRetorno`; el pago desde la app (Webpay por
  `/pagos/webpay/ir`) y su vuelta se ajustaron el 2026-12-08
  ([entrada](../cambios/2026-12-08-pago-webpay-desde-mobile.md)). Falta
  probarlo en un teléfono contra QA.

## Endpoints que espera del backend

Todos en [`apps/mobile/API_CONTRACT.md`](../../apps/mobile/API_CONTRACT.md),
con índice de cuáles existen (✅, forma real) y cuáles faltan (⏳,
especificados). Los campos aditivos que pedía (`porComuna` en
`GET /estadisticas/proveedor`, y `puntoRetiro` y `calificacion` por envío en
`GET /ordenes/:id`) ya existen desde el 2026-11-21.

## Decisiones de esta épica

- Una sola app para los dos perfiles, no dos apps (lo pide la épica).
- **Ofertas en la barra inferior, Reseñas como botón del Resumen**
  (KAN-229, aprobado por Samuel el 2026-12-10). La barra del proveedor es
  Resumen / Órdenes / Ofertas / Alertas / Cuenta: pausar una oferta es diario
  y las reseñas se consultan de vez en cuando. Reseñas mantiene su ruta
  (`/proveedor/calificaciones`); el anillo decorativo del encabezado se apaga
  en el Resumen para no tapar el botón
  ([entrada](../cambios/2026-12-10-ofertas-del-proveedor-en-la-app.md)).
- Los roles internos y las cuentas no activas se rechazan en la app, y desde
  el 2026-11-21 también en el backend: `POST /auth/login` responde 401 a una
  organización interna y `403 USUARIO_NO_ACTIVO` a una no activa.
- **Fakes con estado y con las reglas del backend** (`lib/core/fake/`): un
  `FakeBackend` en memoria compartido por todas las features, que porta las
  reglas de `packages/application` (carro, `planificarOrden`, alcance y
  transiciones de órdenes, calificaciones, liquidaciones, estadísticas) y
  devuelve los mismos errores (`code`, `detalle`). Así la demo muestra el
  circuito completo: el comprador paga, el distribuidor despacha, el
  comprador califica, y eso se ve en ventas, reseñas y alertas.
- **Pasarela simulada** mientras no exista KAN-148: el fake devuelve una URL
  `fake://` y la app muestra una pantalla de pago que se puede aprobar o
  rechazar (sin cobro).
- **El carro se completa con el catálogo**: `GET /carro` no trae nombre del
  proveedor, plazo, mínimo ni tarifa; el repositorio los toma de la ficha del
  producto en vez de pedir más campos al backend.
- **Catálogo público en `/catalogo/productos`**, porque `GET /productos` ya
  es el listado de administración
  ([decisión cerrada](../decisiones/DECISIONES-CERRADAS.md#catálogo-del-comprador-en-catalogoproductos)).
- **APK de demo firmado con una keystore propia que no se versiona**
  (`android/cotizapp-demo.jks` + `android/key.properties`); sin ella, el
  release se firma con la clave debug.
- Id de aplicación `cl.cotizapp.cotizapp_mobile`.
- **Perfil por `organizacion.tipo`** (`cliente` / `proveedor`), no por el
  código de rol, igual que lo que chequea el backend.
- **La sesión guardada se restaura sin esperar a la red** y después se valida
  con `GET /auth/me`: `401` vuelve al login, y sin red se sigue.
- **Enlaces profundos `cotizapp://app/<ruta>`**: el host es de relleno, porque
  Flutter solo entrega el path. En un arranque en frío, el destino se retoma
  después de restaurar la sesión o de ingresar.
- **Logo nuevo de Cotizapp** (2026-12-11): reemplaza al isotipo Laguna de
  ondas y sol en el ícono, el splash y la app. Va en SVG con `flutter_svg`
  (unos 480 KB por ABI) en vez de redibujarlo en código, para usar los mismos
  archivos que la web ([entrada](../cambios/2026-12-11-logo-nuevo-en-la-app-mobile.md)).
- **Diseño Laguna** (2026-11-21): paleta petróleo/turquesa/aqua/arena y
  Manrope, tomada del canvas de diseño (ronda 2). Reemplaza al esquema CMYK
  de los mockups solo en mobile
  ([cambio](../cambios/2026-11-21-mobile-diseno-laguna.md),
  [identidad visual](../diseno/IDENTIDAD-VISUAL.md)).

## Cómo probarla

Recorrido de demo, usuarios y cómo generar el APK en el
[README de mobile](../../apps/mobile/README.md#demo).
