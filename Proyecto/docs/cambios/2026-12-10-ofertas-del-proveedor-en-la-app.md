# Ofertas del proveedor en la app: pausar, reanudar, cupo y precio

**Fecha:** 2026-12-10 · **Épica:** KAN-87 · **Ticket:** KAN-229

## Qué cambió

**Pestaña Ofertas del distribuidor** (`apps/mobile`, feature nueva
`lib/features/ofertas/`). La barra del proveedor queda Resumen / Órdenes /
**Ofertas** / Alertas / Cuenta. La pantalla "Mis ofertas":

- Lista todas sus ofertas: nombre del producto, formato y SKU, estado
  (Publicada, Pausada, Borrador), **precio por caja** con el precio por
  unidad (`$49.960` · `4 un. · $12.490 c/u`) y **cupo Cotizapp** (`40 cajas`,
  `Sin cupo (0 cajas)` o `Sin cifra`). La foto se muestra si la API la trae;
  hoy `GET /ofertas` no la trae y sale un ícono.
- Filtro por estado con contadores (`Todas (13)`, `Publicadas (13)`,
  `Pausadas (0)`, `Borradores (0)`) y búsqueda por nombre o SKU, sin
  distinguir mayúsculas ni tildes.
- **Pausar / Reanudar con un toque**, con una confirmación breve ("¿Pausar
  Aceite vegetal maravilla? Deja de mostrarse a los compradores hasta que la
  reanudes. Los pedidos ya pagados no cambian.") y un aviso del resultado. Un
  borrador se puede **Publicar**, porque el backend lo permite
  (`borrador → publicada ↔ pausada`). Una oferta publicada no vuelve a
  borrador.
- **Editar** abre una hoja con precio por caja y cupo (un número de cajas o
  el interruptor "Sin cifra"). Valida antes de llamar a la API: precio entero
  de 1 a 100.000.000, cupo de 0 a 10.000.000 y, si la oferta está publicada,
  el tope de publicación de la ficha ("Supera el tope de publicación de la
  ficha: máximo $67.548 por caja."). Los errores del backend se muestran en
  la hoja: `PRECIO_SOBRE_TOPE` con el máximo por caja de `detalle`,
  `PROVEEDOR_NO_ACTIVO` y `OFERTA_NO_ENCONTRADA` con un texto simple; el
  resto, tal como viene el mensaje del backend.
- Una publicada con cupo 0 avisa que los compradores la ven pero no pueden
  pedirla. Si la oferta queda pausada sobre el tope, el aviso dice que el
  equipo de Cotizapp la revisará (`revisionPrecio`).

**Reseñas deja de ser pestaña.** Se abre con el botón "Reseñas" del
encabezado del Resumen, en la misma URL `/proveedor/calificaciones`, ahora
hija de `/proveedor` (Atrás vuelve al Resumen).

**Modo fake.** `FakeBackend` tiene ahora ofertas y cupos vivos
(`ofertas`, `stock` con `null` = sin cifra), y `core/fake/fake_ofertas.dart`
implementa `GET /ofertas` y `PATCH /ofertas/:id` con las reglas de
`packages/application` (alcance por organización, estados, tope del 30 %
sobre la referencia, validación). El catálogo, el carro, el checkout y las
alertas del fake leen esas ofertas vivas: lo que el distribuidor pausa
desaparece del comparador del comprador, un precio nuevo dispara
`PRECIO_CAMBIO` en su carro y "sin cifra" no limita ni descuenta al
confirmar.

## Por qué

El proveedor que también vende en su local necesita sacar una oferta del
marketplace en cuanto se le acaba el producto, sin abrir el computador. Es
lo que hace funcionar el **cupo Cotizapp**
([INCORPORACION-DE-PROVEEDORES.md](../negocio/INCORPORACION-DE-PROVEEDORES.md)):
no se le pide todo su inventario, solo las cajas que separa para vender aquí,
y si se le acaban, pausa con un toque. "Pocas acciones en la app: pausar,
reanudar, cambiar precio y ver pedidos". El panel web ya lo hacía (KAN-103);
el backend no cambió.

Ofertas toma la pestaña de Reseñas porque pausar y reanudar es de todos los
días y una sexta pestaña no cabe en la barra (ya "Calificaciones" se partía
en dos líneas). Reseñas es una estadística y queda junto a las demás, en el
Resumen.

La lista se pide de una vez (`tamano=100`, el máximo de la API) y se filtra en
el teléfono: los contadores de cada estado salen de la misma lista y buscar
no espera a la red. Si un proveedor tuviera más de 100 ofertas, la pantalla
lo dice ("Se muestran 100 de N").

## Endpoints que consume

Los dos ya existían (KAN-146); detalle en `apps/mobile/API_CONTRACT.md`.

| Endpoint | Uso |
|---|---|
| `GET /ofertas?pagina=1&tamano=100` | Lista (con `estado` y `q` si se pasan al repositorio) |
| `PATCH /ofertas/:id` `{ "estado": "pausada" \| "publicada" }` | Pausar, reanudar, publicar un borrador |
| `PATCH /ofertas/:id` `{ "precioUnitario", "cajasDisponibles" }` | Editar; solo viaja lo que cambia, `cajasDisponibles: null` = sin cifra |

Verificado con curl contra un backend local (MySQL de Docker, base
`cotizapp_kan229` recién sembrada, `PASARELA=simulada`, `MAIL_DRIVER=consola`)
con `ventas@losandes.test`: listar (13 ofertas, misma forma que parsea la
app), pausar (el aceite de Los Andes desaparece de
`GET /catalogo/productos/1`), reanudar, cupo 12 / `null` / 0, precio 52.000,
`409 PRECIO_SOBRE_TOPE` a 70.000 publicada, `revisionPrecio` a 70.000
pausada, `409` al reanudarla así, `400 VALIDACION`, `404` en una oferta de
otro proveedor y `403` para un comprador.

## Pruebas

- `test/features/ofertas/`: datasource remoto con respuestas simuladas y
  repositorio (`ofertas_remoto_test`), reglas del fake y su efecto en el
  catálogo y el carro (`ofertas_fake_test`), controller, filtro,
  validaciones y textos (`ofertas_providers_test`) y la pantalla: lista,
  filtro, búsqueda, pausar, reanudar, editar cupo y precio, tope, cupo 0 y
  Reseñas desde el Resumen (`ofertas_flujo_test`).
- `test/integracion/ofertas_api_local_test.dart`: el repositorio y la app
  completa (login real, pestaña Ofertas, pausar y reanudar) contra un backend
  local. Se salta sin `--dart-define=API_LOCAL=...`.
- `login_flow_test` y `panel_flujo_test` ajustados a la barra nueva.

No se probó en un teléfono ni en un emulador (el proyecto Flutter no tiene
escritorio ni web habilitados); la app completa contra la API real se
ejercitó con el test de integración.

## Archivos

- `apps/mobile/lib/features/ofertas/**` (nueva): dominio
  (`oferta_proveedor.dart`, `ofertas_repository.dart`), datos (datasource
  remoto y fake, repositorio) y presentación (`ofertas_providers.dart`,
  `mis_ofertas_page.dart`, `acciones_oferta.dart`, `editar_oferta_sheet.dart`).
- `apps/mobile/lib/core/fake/fake_ofertas.dart` (nuevo),
  `fake_backend.dart` y `fake_panel_proveedor.dart` (ofertas y cupos vivos),
  `features/catalogo/data/catalogo_fake_datasource.dart` (lee las vivas).
- `apps/mobile/lib/core/router/app_router.dart`, `rutas.dart` (pestaña
  Ofertas, Reseñas bajo el Resumen) y
  `features/estadisticas/presentation/resumen_proveedor_page.dart` (botón
  Reseñas).
- `apps/mobile/lib/core/format/formatos.dart` (`formatearEntero`).
- Tests en `apps/mobile/test/features/ofertas/`,
  `apps/mobile/test/integracion/` y los dos ajustados.
- `apps/mobile/README.md`, `lib/features/README.md`, `API_CONTRACT.md`.

## Pendiente

- `GET /ofertas` no trae la foto del producto; la app ya la leería de
  `producto.imagenUrl`.
- El recordatorio periódico ("¿sigues teniendo estas 5 ofertas?") de
  INCORPORACION-DE-PROVEEDORES.md, y ese documento todavía lista KAN-229 como
  "Falta".
- Crear ofertas desde la app sigue en el panel web.
