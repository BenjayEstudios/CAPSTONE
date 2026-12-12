# features

Cada feature sigue Clean Architecture estándar:

```
features/<feature>/
├── data/           # datasources (remote con ApiClient, fake con datos del seed)
│                   #   + implementación de repositorios
├── domain/          # entidades + interfaces de repositorio (puertos)
└── presentation/      # pantallas, widgets, providers de Riverpod
```

Reglas:

- `presentation` solo conoce la interfaz del repositorio (`domain`), nunca
  el datasource concreto.
- El provider del repositorio (en `presentation/<feature>_providers.dart`)
  es el composition root de la feature: elige el datasource remote o fake
  según `AppConfig.usarFakes` (`--dart-define=USE_FAKES`).
- Los datasources devuelven JSON (`Map`) con la forma documentada en
  `API_CONTRACT.md`; el fake arma ese mismo JSON con los datos del seed, así
  el parseo del repositorio se ejercita igual con fake que con la API real.
- Los repositorios lanzan `Failure` (core/error), nunca `DioException`.
  El mapeo JSON -> entidad va dentro de `parsear()` (core/network), que
  convierte una respuesta con forma inesperada en `ServerFailure`.
- Los fakes no inventan respuestas: delegan en `core/fake/FakeBackend`, un
  backend en memoria cargado con una copia del seed (mismos IDs, en
  `core/fake/seed*.dart`) que aplica las reglas de `packages/application` y
  responde los mismos errores. Lo comparten todas las features, así que lo
  que hace un perfil lo ve el otro. Cada fake recibe el usuario actual
  (`usuarioFakeProvider`, sale del token como en el backend) y la latencia
  (`latenciaFakeProvider`, cero en los tests).
- El reloj (`ahoraProvider`, en `core/fake/fake_providers.dart`) es la hora
  real con la API y, con fakes, parte el 18-11-2026 a las 12:00, la fecha
  del seed, para que el panel del proveedor salga con datos en cualquier
  fecha. Los tests lo fijan en el mismo día con `overridesDePrueba`.

Todos los endpoints de la tabla existen en el backend (verificados contra
QA); el fake queda para la demo sin red y para los tests.

La app sirve a los dos perfiles del marketplace (epic KAN-87):

| Feature | Perfil | Ticket | API (✅ existe en el backend) |
|---|---|---|---|
| `conexion` — diagnóstico de API (ejemplo de referencia) | ambos | KAN-125 | ✅ `/health-check` |
| `auth` — login, sesión, cuenta y navegación según perfil; pantalla del distribuidor en revisión (KAN-259) | ambos | KAN-126, KAN-259 | ✅ `POST /auth/login`, `GET /auth/me` |
| `catalogo` — inicio, categorías, búsqueda, filtros, ficha con comparador | comprador | KAN-127/128/129 | ✅ `/categorias`, `/catalogo/productos`, `/catalogo/productos/:id` |
| `carro` — carro multiproveedor | comprador | KAN-130 | ✅ `GET/PUT /carro` |
| `checkout` — checkout, selector de pasarela, pasarela y resultado del pago | comprador | KAN-131, KAN-233 | ✅ `/carro/confirmar`, opciones de entrega, comunas, `/pagos/metodos`, `/ordenes/:id/pago` (Webpay por `/pagos/webpay/ir`, PayPal directo) |
| `ordenes` — mis pedidos (`presentation/cliente`) y órdenes del distribuidor (`presentation/proveedor`: filtros, badge "por preparar", detalle con historial y calificación, anular productos) | ambos | KAN-132, KAN-136, KAN-215, revisión 12-12 | ✅ `/ordenes`, `PATCH .../estado` (con `envioCourier`), `/ordenes/envios/:id/seguimiento`, `POST /ordenes/envios/:id/calificacion`; 🆕 `/proveedor/ventas/resumen`, `/proveedor/ventas/:envioId`, `POST .../anular` |
| `estadisticas` — ventas, visitas y conversión (pestaña Resumen) | proveedor | KAN-133/134 | ✅ `/estadisticas/proveedor`, `/estadisticas/proveedor/ventas` |
| `calificaciones` — reseñas recibidas | proveedor | KAN-135 | ✅ `/calificaciones/recibidas` |
| `alertas` — requiere atención y por cobrar | proveedor | KAN-137 | ✅ `/alertas/proveedor` |
| `ofertas` — mis ofertas: pausar, reanudar, publicar un borrador, cupo y precio por caja (pestaña Ofertas); Cargar lista con IA (foto, galería, PDF o texto) | proveedor | KAN-229, KAN-236 | ✅ `GET /ofertas`, `PATCH /ofertas/:id`, `POST /ofertas/importar-ia?simular=` |
| `cuenta` — recuperar contraseña, Mi perfil y cambiar contraseña | ambos | revisión 12-12 | ✅ `POST /auth/recuperar`; 🆕 `GET/PATCH /cuenta/perfil`, `POST /cuenta/contrasena` |
| `documentos` — estado de cada documento de la empresa (también en la pantalla en revisión) | proveedor | revisión 12-12 | ✅ `GET /proveedor/documentos` (+ `revision` y `resumen` 🆕) |
| `liquidaciones` — liquidaciones y depósito anticipado con comisión por tramos | proveedor | revisión 12-12 | ✅ `GET /liquidaciones/mias`; 🆕 `GET/POST /liquidaciones/anticipada` |

`ofertas` (KAN-229): `MisOfertasController` (AsyncNotifier) pide hasta 100
ofertas de una vez y filtra por estado y texto en el teléfono; al editar
reemplaza la oferta con lo que responde el PATCH, sin recargar la lista, e
invalida las alertas. El fake (`core/fake/fake_ofertas.dart`) cambia las
ofertas vivas de `FakeBackend`, así que una oferta pausada desaparece del
catálogo del comprador y un precio nuevo dispara `PRECIO_CAMBIO` en su carro.
No registra analítica: los eventos de `core/analitica` son solo del comprador.

Cargar lista con IA (`ofertas`, 2026-12-12): `CargaListaIAController`
(`presentation/lista_ia_providers.dart`, Notifier family con la lista
elegida) lleva las fases eligiendo → leyendo → revisando → aplicando →
aplicada, como `cargar-lista-ia` de la web; al aplicar invalida Mis ofertas
y las alertas. La cámara, la galería y el PDF están detrás del puerto
`SelectorArchivoListaIA` (`domain/lista_ia.dart`), implementado con
image_picker y file_picker en `data/selector_archivo_dispositivo.dart`; los
tests lo reemplazan. El fake (`core/fake/fake_lista_ia.dart`) imita
`IA_EXTRACTOR=falso`: la foto o el PDF "leen" una lista de ejemplo con
productos del seed de la app y el texto se lee de verdad, sin IA; asocia y
simula con las reglas de `importar-ofertas-ia` y aplica sobre las ofertas
vivas de `FakeBackend`.

Revisión del 12-12 (🆕 = contrato del agente backend del 2026-12-12; ver
`API_CONTRACT.md`): las features nuevas siguen el mismo patrón, con el
datasource remoto y el fake en un solo archivo de `data/`
(`cuenta_datasource.dart`, `documentos_data.dart`, `liquidaciones_data.dart`,
`ordenes/data/ventas_proveedor_data.dart`) y su fake en `core/fake/`
(`fake_cuenta.dart`, `fake_proveedor_extra.dart`,
`fake_ventas_proveedor.dart`). Donde la ruta nueva puede no existir todavía
en QA, el provider cae a lo anterior: el badge cuenta con `GET /ordenes` y
el detalle de la orden sigue sin `GET /proveedor/ventas/:envioId`
(`detalleOrdenProveedorProvider`).

Una pantalla que arma su contenido con varias fuentes muestra **una sola
carga** (`primeraCargaPendiente` en `core/widgets/estado_views.dart`), no
una por sección.

Fuera de las features, en `core/`: `analitica` (eventos del comprador por
✅ `POST /eventos/lote`) y `widgets/graficos.dart` (gráficos del panel).
Detalle de cada endpoint en [`API_CONTRACT.md`](../../API_CONTRACT.md).
