# Importar ofertas del proveedor desde Excel

**Fecha:** 2026-12-10 · **Épica:** KAN-88 · **Ticket:** KAN-227 (hoja de ruta de incorporación de proveedores, KAN-210)

## Qué cambió

El proveedor puede crear o actualizar sus ofertas en masa subiendo una
planilla Excel, en vez de editarlas una por una. Es el nivel 1 ("Excel") de
[INCORPORACION-DE-PROVEEDORES](../negocio/INCORPORACION-DE-PROVEEDORES.md):
casi todo ERP exporta Excel.

| Pieza | Cómo |
|---|---|
| Planilla | Hoja `Ofertas` con una fila por producto: `sku` o `ean` (producto del catálogo maestro), `precio_caja`, `minimo_cajas`, `cajas_disponibles`, `unidades_por_caja` y `estado` (`publicada` o `pausada`). Los encabezados se reconocen aunque cambien tildes o mayúsculas, y hay sinónimos ("precio por caja", "mínimo", "stock", "código de barras"…) |
| Crear o actualizar | Si el proveedor ya tiene oferta para ese producto, se **actualiza** solo lo que cambia; si no, se **crea**. Volver a subir la misma planilla deja todo "sin cambios" |
| Simular primero | `?simular=true` (por defecto) valida todo y devuelve el resultado fila a fila sin escribir; `?simular=false` aplica. Las filas con error se omiten y el resto se guarda |
| Mismas reglas | Cada fila pasa por las validaciones de `POST /ofertas` y `PATCH /ofertas/:id`: tope de precio por unidad (KAN-102/212), empresa activa para publicar, producto publicado, rangos de cada campo. Cada cambio de precio o cajas deja su fila en `oferta_precio_historial` con el motivo "Importacion desde Excel"; un precio sobre el tope en una pausada abre el caso de moderación, como en la edición normal |
| Solo lo propio | La organización sale de la sesión: la planilla no puede tocar ofertas de otro proveedor |
| Plantilla | `GET /ofertas/importar/plantilla`: encabezados, una fila de ejemplo (con un SKU que no existe, para que subirla tal cual no cree nada) y la hoja `Instrucciones` |
| Ecommerce | En "Mis productos", botón **Importar desde Excel**: descargar plantilla, elegir archivo, **Simular** (tabla fila a fila: se crea, se actualiza con qué cambia, sin cambios o el error) y **Aplicar**. Al aplicar se recarga la tabla de ofertas |

### Reglas de las celdas

- `sku` o `ean`: si vienen los dos deben ser del mismo producto
  (`CODIGOS_NO_COINCIDEN`); si no existe, `PRODUCTO_NO_EXISTE`. Un producto
  repetido en el archivo es error en la segunda fila.
- Oferta nueva: `precio_caja` obligatorio. Lo que la planilla no trae se toma
  igual que "Asignarme un producto": despacho o retiro (`ambos`) y 24 horas
  de plazo. Sin `estado` se publica, como al crearla hoy.
- Oferta existente: una celda vacía **no cambia** el dato, salvo
  `cajas_disponibles`: vacía con la columna en la planilla = **sin cifra** de
  stock (lo pide el ticket). Sin la columna, el stock no se toca.
- `estado: pausada` en una oferta nueva la crea como **borrador** (el ciclo
  es borrador → publicada ⇄ pausada; ninguno de los dos se muestra) y la fila
  lo avisa. Un borrador pedido "pausada" sigue como borrador.
- Números: aceptan `$12.490` o `12490`; deben ser enteros dentro de los
  mismos rangos que la API.

### API

- **Nuevo** `POST /ofertas/importar?simular=true|false` (multipart, un
  `.xlsx`; `requireAuth` + `publicar_precio_stock`, el mismo guard de las
  demás rutas de ofertas). Respuesta:

  ```json
  {
    "simulacion": true,
    "totalFilas": 2,
    "resumen": { "creadas": 1, "actualizadas": 1, "sinCambios": 0, "errores": 0 },
    "filas": [
      { "fila": 2, "sku": "ACE-0001", "ean": null, "producto": "Aceite vegetal maravilla", "accion": "actualizar",
        "ofertaId": 1, "estado": "publicada", "cambios": ["precio $49.960 -> $48.990", "minimo 1 -> 2 cajas", "cajas 40 -> 35"] },
      { "fila": 3, "sku": "CRE-0001", "ean": null, "producto": "Crema para batir 35% MG", "accion": "crear",
        "estado": "publicada", "cambios": ["precio $20.000", "4 unidades por caja", "minimo 1 caja", "cajas 25"] }
    ]
  }
  ```

  Cada fila puede traer además `aviso`, `revisionPrecio: true` (queda o
  quedaría en revisión de moderación) o `error: { codigo, mensaje }`. Errores
  de toda la carga: `400 ARCHIVO_REQUERIDO | ARCHIVO_INVALIDO |
  PLANTILLA_INVALIDA | ARCHIVO_VACIO | DEMASIADAS_FILAS` (máximo 2000 filas) y
  `413` sobre `UPLOADS_MAX_MB`. Un usuario que no es de proveedor: `403`.
- **Nuevo** `GET /ofertas/importar/plantilla` → `plantilla-ofertas.xlsx`.
- Sin cambios en las rutas existentes. En `packages/domain`,
  `LIMITES_OFERTA` exporta los rangos que ya usaban los schemas de ofertas
  (mismos valores).

## Por qué así

- **Reutilizar las reglas, no copiarlas.** `crearOferta` y `actualizarOferta`
  se separaron en "preparar" (valida sin escribir) y "guardar", con el mismo
  orden de validaciones de antes. La importación usa los mismos dos pasos, así
  que la simulación valida exactamente lo que aplicaría y una regla nueva de
  ofertas llega sola a la importación. Es el mismo patrón que la importación
  del catálogo (`validarNuevoProducto` / `validarCambiosProducto`).
- **Por fila, no todo o nada**, como la importación de productos: el
  proveedor ve qué filas fallan, corrige y vuelve a subir; repetir la carga es
  seguro porque lo ya aplicado queda "sin cambios".
- **`unidades_por_caja` opcional**, aunque el ticket no la pide: el tope se
  compara por unidad (KAN-212). Sin ella, una caja de 12 se compararía como
  si fuera una unidad y una oferta nueva caería sobre el tope.
- **Plantilla generada en el backend** con `exceljs`, igual que la del
  catálogo: un solo lugar define las columnas (`COLUMNAS_IMPORTACION_OFERTAS`)
  para la plantilla, la lectura y las instrucciones.
- **Componente aparte** (`importar-ofertas.component`) dentro de "Mis
  productos": la pantalla ya pasaba de 300 líneas y el panel se abre solo a
  pedido.

## Pruebas

- Application (`importar-ofertas.use-case.test.ts`, 11 tests): encabezados y
  sinónimos; simular no escribe; aplicar crea y actualiza con historial y
  repetir queda sin cambios; errores por fila (sin código, inexistente, SKU y
  EAN de productos distintos, repetido, decimales, rango, estado inválido,
  producto no publicado); `precio_caja` obligatorio en una nueva; no toca la
  oferta de otro proveedor; tope (publicada = error, pausada = caso de
  moderación); nueva "pausada" = borrador e idempotente; `cajas_disponibles`
  vacía con y sin columna; empresa no aprobada; planilla vacía, demasiado
  grande y sesión inválida. Los 16 tests de `ofertas.use-cases.test.ts` siguen
  en verde tras separar preparar/guardar.
- Backend (`routes/ofertas/importar.test.ts`, 5 tests): 401/403, simulación
  por defecto sin escrituras, aplicar con historial, archivo inválido o sin
  columna sku/ean, y la plantilla (encabezados, ejemplo y que subirla tal cual
  no cree nada).
- Ecommerce (`features/proveedor/importar-ofertas.spec.ts`, 7 specs):
  descarga de plantilla, simular y tabla fila a fila, solo errores, aplicar
  con `simular=false` y aviso para recargar, sin nada que guardar, archivo que
  no es `.xlsx` y error de toda la carga, y en "Mis productos" el botón abre el
  panel y aplicar recarga `GET /ofertas`.
- `pnpm lint`, `pnpm check-types` y los tests de domain, application,
  infrastructure (contra una base local), backend y ecommerce, en verde.
- Prueba real contra una base local (`cotizapp_kan227` en el MySQL de Docker,
  migrada y con el seed) y el backend en `:8127`, como
  `ventas@losandes.test`: la plantilla descargada y subida tal cual da un solo
  error (`EJEMPLO-001` no existe). Una planilla de 7 filas simulada dio 2 por
  crear, 2 por actualizar, 1 sin cambios y 2 errores (precio sobre el tope y
  SKU inexistente) sin tocar la base; aplicada, dejó las ofertas como decía la
  simulación (aceite a $48.990 con mínimo 2 y 35 cajas, crema nueva publicada,
  palta nueva como borrador vía EAN, leche pausada), con sus filas de
  historial, sin tocar la oferta de aceite de otro proveedor. Repetirla dio 5
  sin cambios y los mismos 2 errores. Un comprador recibe 403 y sin token 401.

## Archivos

- `packages/domain/src/dtos/importar-ofertas.dto.ts` (nuevo: query, resultado), `dtos/oferta.dto.ts` (`LIMITES_OFERTA`), `dtos/index.ts`.
- `packages/application/src/use-cases/importar-ofertas.use-case.ts` (nuevo) y su test, `planilla.ts` (nuevo: lectura de celdas compartida), `ofertas.use-cases.ts` (preparar/guardar), `importar-productos.use-case.ts` (usa `planilla.ts`, sin cambio de comportamiento), `use-cases/index.ts`, `README.md`.
- `apps/backend/src/routes/ofertas/importar.ts` (nuevo) y `importar.test.ts`, `routes/ofertas/index.ts`, `lib/planilla-ofertas.ts` (nuevo), `lib/planilla-productos.ts` (exporta `abrirLibro` y `aEscalar`), `README.md`.
- `apps/ecommerce/src/app/features/proveedor/importar-ofertas.component.{ts,html,css}` (nuevo) e `importar-ofertas.spec.ts`, `productos.component.{ts,html,css}` (botón y panel), `core/proveedor/ofertas-proveedor.service.ts` (`plantillaImportacion`, `importar`), `README.md`.
- `docs/negocio/INCORPORACION-DE-PROVEEDORES.md` (estado del nivel Excel).
- Sin migraciones: no cambia el modelo de datos.
