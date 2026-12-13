# Órdenes del proveedor: detalle, avisos, filtros, anulación con reembolso y correo por estado

- **Fecha:** 2026-12-12
- **Épica:** KAN-85 (panel web del proveedor) y KAN-88 (API y correo)
- **Ticket:** sin ticket propio; revisión de Samuel para la presentación del
  12-12 (capturas de "Órdenes de venta")
- **Base:** `dev-smy` con `origin/dev-benjaycosas` integrado (KAN-245 a 251,
  KAN-241, KAN-240). KAN-245 (detalle bajo la fila) y KAN-246 (pestaña
  Calificaciones) eran el punto de partida.

## Qué pidió la revisión

1. "¿Qué pedido prepara el proveedor?": una vista seleccionable con todo el
   detalle de la orden.
2. Notificación o alerta de que llegó una orden nueva.
3. Un correo al comprador cada vez que cambia el estado del pedido.
4. Filtros en Órdenes y en los otros módulos del panel.
5. Anular productos de una orden por motivo, con una lógica de reembolso
   definida.
6. "No se ve feedback ni calificación de la orden por parte del proveedor."

## Qué cambió

### Detalle de la orden (`/proveedor/ventas/:envioId`)

- **Página propia en vez del desplegable bajo la fila (KAN-245).** Cada fila
  de Órdenes de venta abre el detalle, y el folio es un enlace (teclado y
  lector de pantalla).
- **Qué muestra:**
  - qué preparar (productos, formato, cajas, precio y total; las anuladas
    tachadas con su motivo);
  - el cliente con razón social, RUT y el contacto de quien compró (correo y
    teléfono);
  - la entrega: dirección y plazo, o punto de retiro, y el courier si lo hay;
  - los montos: productos, anulado, despacho, comisión, lo que recibes y la
    liquidación si ya entró;
  - los documentos tributarios (guía y notas de crédito descargables; la
    boleta de una orden compartida sin su total);
  - el historial: creada, pagada, cada estado, anulaciones, courier y
    correos;
  - la calificación del comprador.
- **Acciones:** el botón de estado (Preparar, Marcar despachado o listo para
  retiro, Marcar entregado) y **Anular productos**.
- **API:** `GET /proveedor/ventas/:id` arma todo en una llamada (antes se
  reusaba `GET /ordenes/:id`).

### Badge y aviso de nueva orden

- **`GET /proveedor/ventas/resumen`** devuelve lo por despachar, lo en
  preparación y la última venta.
- **`AvisosVentasService`** (ecommerce) lo consulta al entrar y cada 45 s:
  - solo con un proveedor activo, no en revisión;
  - pausa con la pestaña oculta y consulta al volver;
  - el temporizador corre fuera de la zona de Angular;
  - sin websockets.
- **Badges:** el número por preparar va en la pestaña "Órdenes" y en "Mi
  panel" del header.
- **Aviso de nueva orden** (`app-aviso-nueva-venta`), abajo a la derecha:
  - aparece cuando la última venta supera la ya vista (guardada en
    `localStorage` por organización; la primera consulta solo fija la
    referencia);
  - `role="status"`, botones de 44 px "Ver orden" y "Cerrar";
  - se cierra solo a los 20 s.

### Correo al comprador por cambio de estado

- **Plantilla nueva `estado_pedido`** en `CATALOGO_PLANTILLAS_CORREO`, con el
  diseño compartido. Su bloque `{{estado_envio}}` trae el avance en tres
  pasos, el courier y los productos vigentes del distribuidor; además va
  `{{boton_pedido}}`.
- **`PATCH /ordenes/envios/:id/estado`** lo envía después del cambio
  (`cambiarEstadoEnvioConAviso`).
- **Si el correo falla**, el cambio queda igual. Se audita
  `correo_estado_envio` con el resultado y la respuesta suma
  `correoComprador`.
- **El seed** crea la fila de la plantilla (sale del catálogo) y el admin la
  edita en **Plantillas de correo**.

### Filtros (una fila sobre la tabla, en la URL)

- **Helper común:** `shared/filtros/filtros-url.ts` lee y escribe los query
  params, con `replaceUrl`. El estilo común es `.fila-filtros` en
  `styles.css`.
- **Órdenes**, en el servidor, con su conteo por estado:
  - estado (chips), búsqueda (folio, cliente o producto), folio, cliente y
    comuna;
  - las opciones de cliente y comuna salen de `facetas` en la respuesta;
  - desde y hasta: día de pago en hora de Chile.
- **Los otros módulos**, sobre lo cargado:

| Módulo | Filtros |
|---|---|
| Clientes | Búsqueda (nombre, RUT, correo, teléfono), tipo, comuna y recompra; más "Ver órdenes" por cliente, que abre Órdenes filtrada |
| Mis productos | Estado y búsqueda (ahora en la URL), más stock (bajo, sin, con) y entrega |
| Inventario | Búsqueda (nombre, SKU, EAN), comparación del cupo y tipo de movimiento |
| Demanda | Período (en la URL), producto y cobertura de los clientes potenciales |
| Calificaciones | Puntaje (también con clic en la distribución) y "solo con comentario"; el folio abre el detalle de la orden |

### Anular productos con reembolso

- **`POST /proveedor/ventas/:id/anular`** recibe `{ lineas, motivo, detalle? }`,
  con motivo `sin_stock`, `producto_danado`, `error_precio` u `otro` (este
  exige el detalle).
- **El flujo:**
  - marca las líneas y baja el subtotal y la comisión del envío, que es lo
    que se liquida;
  - cancela el envío si no le quedan líneas;
  - reembolsa por el flujo existente: nota de crédito ligada al envío y
    devolución en la pasarela del pago;
  - avisa al comprador con la plantilla nueva `productos_anulados`;
  - audita cada paso.
- **El proveedor ya no puede pasar su envío a `cancelado`** sin reembolso:
  409 `USAR_ANULACION`.
- **Lógica completa:**
  [`../decisiones/REEMBOLSOS-Y-ANULACIONES.md`](../decisiones/REEMBOLSOS-Y-ANULACIONES.md).
- **En la web**, el detalle tiene una casilla por línea, el motivo (radios con
  ayuda), el detalle y el resumen "se devuelven $X" antes de confirmar.
- **El comprador** ve en su pedido las líneas anuladas tachadas, con el
  motivo.

### Calificaciones

- **Lo que ya existía (KAN-99, KAN-200 y KAN-246):** el comprador ya podía
  calificar cada envío entregado desde **Mis pedidos**, y el proveedor ya
  tenía la pestaña Calificaciones con el promedio, la distribución y los
  comentarios.
- **Lo que faltaba** era unirlo con la orden:
  - el detalle del pedido muestra la calificación de ese envío (o "todavía no
    califica");
  - cada comentario de Calificaciones abre la orden;
  - el historial marca cuándo llegó la calificación.

### Integración del trabajo de Benjamín (merge local)

- **Conflictos resueltos conservando ambos lados:**
  - el panel del proveedor: banner en revisión de KAN-259 y las pestañas
    nuevas;
  - inventario: `app-cargando` de KAN-260 y "Buscar por nombre" de KAN-251;
  - órdenes: el loader y el detalle;
  - `cuenta.css`: ambas reglas;
  - la ruta de búsquedas sin resultado de KAN-241 junto al comentario de la
    lista blanca;
  - los README y los índices de cambios y épicas.
- **El desplegable de KAN-245** pasó a ser la página de detalle.

## Por qué así

- **Página propia, no panel lateral:** se puede abrir desde el aviso, desde
  Calificaciones y desde la app, y Atrás vuelve a la lista con sus filtros.
- **Polling cada 45 s a un endpoint de dos conteos:** alcanza para el
  volumen de la demo y no suma infraestructura. Un websocket queda para
  después.
- **Anular líneas completas antes del despacho, reusando `crearReembolso`:**
  no se duplica la lógica de notas de crédito ni de devolución en la
  pasarela, y la liquidación queda bien sin contra-asientos.
- **Filtros del lado del cliente fuera de Órdenes:** esos módulos ya cargan
  todo (Mis productos, Inventario, Demanda) o tienen pocos registros
  (Clientes, Calificaciones). Si no está todo cargado se avisa "N de M
  cargados".

## Esquema

- **Migración local:** `orden_linea` suma `anulada_en` (datetime), `motivo_anulacion`
  (enum `sin_stock|producto_danado|error_precio|otro`) y `detalle_anulacion`
  (varchar 200), todas NULL.
- **Para probar se generó `0009_anulacion_lineas.sql`.** En la integración
  se regenera una sola `0009` con los cambios de todos los agentes, y después
  `generar-schema-init.sh` (01-schema y 02-seed).
- **El DBML** (`DataBase/dbDiagram.sql`) quedó al día.

## Archivos

- **Domain:**
  - `entities/orden-linea.entity.ts`;
  - `dtos/orden.dto.ts` (filtros y `anularLineasSchema`);
  - `dtos/plantilla-correo.dto.ts` (+ test);
  - `repositories/orden.repository.ts`.
- **Application:**
  - `use-cases/ventas-proveedor.use-cases.ts` (+ test, nuevo);
  - `ordenes.use-cases.ts` (+ test);
  - `reembolsos.use-cases.ts`, `documentos-tributarios.use-cases.ts` y
    `notificar-orden-pagada.use-case.ts`;
  - `correo-bloques.ts` y `correos.ts`;
  - `plantillas-correo.use-cases.test.ts` e `index.ts`.
- **Infrastructure:**
  - `db/schema/orden-linea.schema.ts`;
  - `repositories/orden.repository.ts` y
    `repositories/documento-tributario.repository.ts`;
  - `migrations/0009_anulacion_lineas.sql` y `meta/` (local);
  - `test/ventas-proveedor.repository.test.ts` (nuevo).
- **Backend:**
  - `routes/ventas-proveedor/` (`index.ts` y test, nuevos);
  - `routes/ordenes/index.ts` (+ test), `routes/index.ts` y el test de
    `plantillas-correo`.
- **Ecommerce:**
  - `core/proveedor/avisos-ventas.service.ts` (+ spec) y
    `ventas-proveedor.service.ts`;
  - `features/proveedor/`: `detalle-venta.*`, `ventas.*`,
    `aviso-nueva-venta.component.ts`, `panel-proveedor.component.ts`,
    `clientes.*`, `productos.*`, `inventario.*`, `demanda.*`,
    `calificaciones.*` y `filtros-proveedor.spec.ts`;
  - `features/pedidos/detalle-orden.*`;
  - `shared/filtros/filtros-url.ts`;
  - `app.component.*`, `app.routes.ts`, `styles.css` y
    `core/models/checkout.models.ts`.
- **Docs:**
  - esta entrada;
  - `decisiones/REEMBOLSOS-Y-ANULACIONES.md`;
  - `desarrollo/API-ORDENES-PROVEEDOR.md` y `desarrollo/CORREO-DISENO.md`;
  - los README tocados y `DataBase/dbDiagram.sql`.
