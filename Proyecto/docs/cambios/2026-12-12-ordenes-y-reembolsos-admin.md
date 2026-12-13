# Órdenes y Reembolsos del panel de administración: rediseño y filtros

**Fecha:** 2026-12-12 · **Épica:** KAN-86 · **Tickets:** KAN-119 (órdenes), KAN-120 (reembolsos)

## Por qué

En la revisión del 12-12, Samuel pidió "mejorar diseño" del detalle de la
orden (los montos no se alineaban, la fecha se partía en tres líneas y todo
tenía el mismo peso visual). También notó que **Reembolsos** era solo un
buscador por folio, sin nada que mirar hasta escribir uno. Además, el listado
de órdenes solo se podía filtrar por estado.

## Qué cambió

### Órdenes (`/ordenes`)

- **Filtros en una fila:** búsqueda (folio, cliente, correo, empresa o RUT,
  con o sin puntos), estado, medio de pago, comuna de entrega (solo las que
  tienen órdenes, con su conteo) y rango de fechas. El botón
  **Limpiar filtros (N)** aparece cuando hay alguno activo.
- **Filtros en la URL:** todos viven en los query params (`estado`,
  `medioPago`, `comuna`, `desde`, `hasta`, `q`, `pagina`, más `orden` para el
  detalle abierto). El enlace se puede compartir y el botón Atrás funciona.
- **Detalle por secciones:**
  - cabecera con el folio, un chip de estado, la fecha de creación y las
    acciones (**Reembolsos**, si el usuario tiene `emitir_reembolso`, y
    **Cerrar**);
  - tres tarjetas: **Cliente** (con RUT y correo), **Entrega** y **Pago**
    (medio con pasarela, por ejemplo "Tarjeta (Webpay)", estado del pago,
    fecha de pago, boleta o factura);
  - bloque **Montos**, alineado a la derecha con cifras tabulares y el total
    destacado;
  - **Documentos tributarios**, como lista con el chip del SII y un botón PDF
    de 44 px;
  - **Envíos por proveedor**, en tarjetas con su estado, líneas (producto,
    cajas, precio por caja, total) y neto a liquidar.
- **Chips de estado coherentes:** `app-chip-estado` (en
  `features/ordenes/`) y `TONO_ESTADO` en `ordenes.util.ts` dan el mismo color
  a cada estado en todo el panel:

  | Tono | Estados |
  |---|---|
  | Espera | pendiente de pago, devolución manual |
  | Pagado | pagada |
  | Proceso | por despachar, en preparación |
  | Camino | despachada, listo para retiro |
  | Éxito | entregada, aceptado por el SII, devuelto |
  | Alerta | pago fallido, devolución fallida |
  | Cerrado | reembolsada, cancelado |

  El texto siempre va escrito: el color nunca es la única señal.
- **Responsive:**
  - con el detalle abierto, la tabla esconde Comuna y Medio de pago;
  - bajo 1100 px, el detalle pasa arriba del listado a ancho completo y se
    lleva el foco a su título;
  - la fecha va en una línea, con la hora debajo;
  - las tablas de líneas tienen scroll horizontal propio.

### Reembolsos (`/reembolsos`)

- **Listado de reembolsos emitidos.** Cada fila es una nota de crédito con su
  orden, cliente, número de nota y tipo (total o parcial), fecha, estado de la
  devolución del dinero y monto.
- **Resumen arriba:** cantidad, monto reembolsado y cuántos hay **por devolver
  a mano**. Si hay alguno, aparece el enlace "Ver los fallidos".
- **Filtros en la URL:** búsqueda (folio, número de nota, cliente o RUT),
  devolución (devuelto por la pasarela, falló, a mano), tipo y fechas.
- **Abrir una orden:** "Folio de la orden" + **Abrir orden** o un clic en el
  folio del listado (`?folio=CM-90412`). El panel muestra la orden con sus
  chips, el saldo, el formulario para **emitir un reembolso** y el historial
  de la orden.
- **Flujo de emisión:** es el mismo de antes (total o parcial, motivo,
  revisar, confirmar). Al confirmar, el listado se recarga. Desde el detalle de
  una orden pagada en Órdenes, el botón **Reembolsos** abre esa orden.

## API nueva (solo lectura, aditiva)

Ninguna ruta existente cambia su contrato. `GET /ordenes`, que comparten el
comprador, el proveedor y el admin, queda igual.

### `GET /admin/ordenes`

- **Permiso:** `ver_todas_ordenes`.
- **Query:** `estado`, `medioPago`, `comunaId`, `desde`, `hasta`
  (`yyyy-mm-dd`; `hasta` incluye el día completo), `q`, `pagina` y `tamano`
  (máximo 100). Los valores vacíos se ignoran. Responde 400 si el rango está
  invertido o si un valor es desconocido.
- **Respuesta:** `{ items, pagina, tamano, total, totalPaginas, comunas }`.
  - `items` son filas livianas, sin líneas: `id`, `codigo`, `estado`,
    `estadoPago`, `medioPago`, `creadaEn`, `pagadoEn`, `comuna`,
    `cliente{nombre,email,organizacion,rut}`, los montos y `envios`.
  - `comunas` es `[{id, nombre, ordenes}]`.
- **Detalle:** sigue en `GET /ordenes/:id`.

### `GET /reembolsos`

- **Permiso:** `emitir_reembolso`, igual que `/reembolsos/buscar`.
- **Query:** `devolucion=devuelto|fallido|manual`, `tipo=total|parcial`,
  `desde`, `hasta`, `q`, `pagina` y `tamano`.
- **Respuesta:** `{ items, pagina, tamano, total, totalPaginas, resumen }`.
  - Cada item trae `notaCreditoId`, `folio`, `monto`, `emitidoEn`, `motivo`,
    `emitidoPor`, `tipo`, `devolucion`, `devolucionPasarela`,
    `devolucionReferencia`, `devolucionError`, `pdfUrl` y `orden{…}`.
  - `resumen` es `{cantidad, monto, porDevolverAMano}`, calculado sobre todo
    el filtro y no solo la página.

### Cómo se arma el reembolso

No hay tabla de reembolsos (decisión de KAN-120). Cada reembolso es un DTE 61.

- **Motivo y quién lo emitió:** salen de la última auditoría `reembolsar` con
  ese `notaCreditoId`.
- **Devolución:** sale de la última auditoría `editar` con
  `operacion = devolucion_pasarela`:
  - `ok` = **devuelto**;
  - otro resultado = **fallido**;
  - sin registro = **manual**.
- **Tipo:** es `total` si la nota completó el reembolso de la orden (`esTotal`
  en la auditoría). Sin auditoría, es `total` si la nota cubre el total de la
  orden.

Las dos auditorías se agrupan una vez por consulta, en tablas derivadas, y no
fila por fila.

**Capas:** `listarOrdenesAdminQuerySchema` y `listarReembolsosAdminQuerySchema`
(domain, `admin-ordenes.dto.ts`), puerto `AdminOrdenesRepository`
(`admin-ordenes.repository.ts`), casos de uso `listarOrdenesAdmin` y
`listarReembolsosAdmin` (application, `admin-ordenes.use-cases.ts`) y
`DrizzleAdminOrdenesRepository` (infrastructure, SQL escrito a mano). No hay
migración ni cambio de esquema.

## Pruebas

- **Backend:** `routes/ordenes/admin-list.test.ts` (4) y
  `routes/reembolsos/admin-list.test.ts` (3), con guardias, filtros, rango de
  fechas y 400.
- **Integración contra el seed:** `infrastructure/test/admin-ordenes.repository.test.ts`
  (5): filtros combinados, búsqueda por RUT con puntos, paginación,
  reembolsos con motivo, tipo, devolución y resumen.
- **admin-site (Karma):**
  - `chip-estado.component.spec.ts` (2);
  - `ordenes-list.component.spec.ts` (3): filtros de la URL hacia el backend,
    Limpiar filtros y detalle por secciones;
  - `reembolsos.component.spec.ts` (3): listado, abrir por folio y el flujo de
    emitir que recarga la lista;
  - specs de servicio y utilidades actualizados.

## Archivos

- `packages/domain/src/dtos/admin-ordenes.dto.ts` (nuevo) y `dtos/index.ts`
- `packages/domain/src/repositories/admin-ordenes.repository.ts` (nuevo) y `repositories/index.ts`
- `packages/application/src/use-cases/admin-ordenes.use-cases.ts` (nuevo) y `use-cases/index.ts`
- `packages/infrastructure/src/repositories/admin-ordenes.repository.ts` (nuevo) y `repositories/index.ts`
- `packages/infrastructure/test/admin-ordenes.repository.test.ts` (nuevo)
- `apps/backend/src/routes/ordenes/admin-list.ts` y `admin-list.test.ts` (nuevos), `ordenes/index.ts`
- `apps/backend/src/routes/reembolsos/index.ts` y `admin-list.test.ts` (nuevo)
- `apps/admin-site/src/app/core/models/ordenes.models.ts` y `reembolsos.models.ts`
- `apps/admin-site/src/app/features/ordenes/`:
  - `ordenes-list.component.{ts,html,css}`;
  - `ordenes.service.ts` y `ordenes.util.ts`;
  - `chip-estado.component.ts` (nuevo);
  - specs nuevos y actualizados.
- `apps/admin-site/src/app/features/reembolsos/`:
  - `reembolsos.component.{ts,html,css}`;
  - `reembolsos.service.ts` y `reembolsos.util.ts`;
  - specs nuevos y actualizados.
