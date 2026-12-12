# UX de la tienda del comprador: bienvenida y tienda separadas, carro lateral, categorías verticales y sin stock fuera

**Fecha:** 2026-12-12 · **Épica:** KAN-85 (ecommerce web) · **Ticket:** — (revisión de UX de Samuel antes de la presentación)

## Qué pidió la revisión

Samuel revisó el ecommerce del lado del comprador (capturas `hd-01`, `hd-03`,
`hd-06` y `hd-07`) y pidió: aprovechar el ancho en pantallas grandes, separar
la bienvenida de la página de compra, un botón de carro más limpio que abra un
carro lateral, categorías en vertical como en un supermercado, fotos sin
recortar, no mostrar productos sin stock, dejar claro despacho y retiro en la
ficha y en el pago, y rediseñar los paneles azules de "Vende en Cotizapp" y
"Crea tu cuenta". Todo en 360, 768, 1280 y 1920 px.

## Qué cambió

### 1. Ancho

- `--ancho-contenido` pasa de 1120 a **1680 px** y `.contenedor` usa márgenes
  de 16 a 48 px (`clamp(16px, 3vw, 48px)`), en `src/styles.css`.
- Las grillas suman columnas solas (`auto-fill, minmax(210px, 1fr)`): 6 o 7
  tarjetas a 1920 px.
- Lo que se lee de corrido limita su propio ancho para no estirarse:
  - pantallas de cuenta: 1320 px (`cuenta.css`, solo `.pagina`);
  - pago: 1320 px;
  - carro: 1440 px;
  - Mis pedidos: 1100 px.
- La búsqueda pasa a dos columnas de resultados cuando caben.

### 2. Bienvenida y tienda separadas

| Ruta | Qué es |
|---|---|
| `/` | **Bienvenida** (`features/inicio/`). Propuesta de valor con cifras reales (distribuidores, productos y categorías), "Cómo funciona" en 3 pasos, "Para compradores" y "Para distribuidores", y "Mayor diferencia de precio hoy" como prueba con datos del día. |
| `/tienda` | **Home de productos** (`features/tienda/`, nuevo). Panel de categorías a la izquierda. A la derecha: una cinta de bienvenida ("Hola, Marta. ¿Qué compras hoy?"), tres carruseles y las primeras 24 tarjetas del catálogo, con enlace al catálogo completo. Los carruseles son "Donde más ahorras eligiendo bien" (mayor diferencia), "Compra por categoría" y "Entrega en 24 horas". |
| `/catalogo` | Sigue igual, con el panel vertical de categorías. |

**El logo** lleva a `/tienda` a un comprador con sesión y a `/` a los demás
(visitas y distribuidores).
- **Por qué:** quien ya compra en Cotizapp conoce la propuesta y viene a
  comprar; mandarlo a la bienvenida le agrega un clic en cada visita. Una
  visita nueva, en cambio, necesita entender qué es Cotizapp antes de ver
  productos. El distribuidor tiene "Mi panel" en la cabecera.
- **La barra de la cabecera** cambia la fila de categorías por las secciones:
  Inicio, Tienda, Catálogo, "Donde más ahorras" y, sin sesión, "¿Eres
  distribuidor? Vende en Cotizapp".

### 3. Botón del carro y carro lateral

- **El botón** muestra el ícono del carro. Con productos agrega un badge con la
  cantidad y el monto, sobre fondo petróleo; vacío dice "Carro", sin "0 · $0"
  ni "Sin proveedores aún". Bajo 420 px queda solo el ícono con el badge.
- **El `aria-label`** lo describe entero: "Abrir el carro: 3 productos,
  $139.140".
- **Al hacer clic no navega:** abre el **carro lateral**
  (`features/carro/carro-drawer.component.ts` y
  `carro-drawer-contenido.component.ts`; estado en
  `core/state/carro-drawer.state.ts`).

Cómo funciona el carro lateral:
- Es un `<dialog>` nativo con `showModal()`. El navegador atrapa el foco y deja
  inerte el resto de la página.
- **Escape**, la X o un clic en el fondo lo cierran, igual que cualquier
  navegación. El foco va a "Cerrar" al abrir y vuelve al botón al cerrar.
- Entra deslizándose desde la derecha (220 ms) y sale igual; con
  `prefers-reduced-motion` no se anima. Con el panel abierto la página no se
  desplaza.
- Trae los productos agrupados por distribuidor, con chips de plazo y de
  despacho o retiro, subtotal y cantidades editables con − y + (botones de
  44 px que respetan el mínimo y el stock). Debajo van los totales con el
  ahorro, "Ir a pagar" y "Ver carro completo" (`/carro` sigue existiendo).
- Sin sesión invita a ingresar volviendo a la misma página.
- Usa las mismas reglas que `/carro`: `armarCarro`, y `puedeBajar` y
  `puedeSubir`, que pasan a `carro.calculo.ts`.
- El contenido existe solo con el panel abierto, así que las fichas del carro
  se piden al abrirlo y no en cada página.
- En la ficha, el aviso "Agregaste…" tiene un botón "Ver carro" que abre el
  panel.

### 4. Categorías en vertical

`shared/panel-categorias/` reemplaza la barra horizontal de la cabecera y los
radios de categoría del catálogo:
- **Contenido:** "Todas las categorías" y cada categoría con su contador.
- **Subcategorías:** se despliegan con un botón (`aria-expanded`); la elegida
  queda marcada (`aria-current`) y su madre, desplegada.
- **Dónde va:** en `/tienda` y `/catalogo`. En el catálogo, los enlaces
  conservan plazo, mínimo y orden.
- **Bajo 900 px** queda un botón "Categorías · <la elegida>" que abre la misma
  lista en un panel desde la izquierda (`<dialog>` modal).

### 5. Fotos sin recortar

En todas las fotos de producto, `object-fit: contain` sobre blanco, en un
cuadrado fijo con aire alrededor. Antes era `cover`, que cortaba los envases
altos (agua, aceite) y los anchos. Aplica a:
- la tarjeta nueva `shared/tarjeta-producto/`, que comparten la tienda, los
  carruseles y el catálogo;
- la búsqueda;
- la ficha (`foto-producto`, con la lupa intacta);
- el carro y el carro lateral.

### 6. Sin stock no se muestra

Se cambió la capa correcta, `DrizzleCatalogoRepository` (infraestructura), sin
migración.
- **Regla:** una oferta cuenta en el listado, la búsqueda, los carruseles y el
  resumen (contadores por categoría) solo si `cajas_disponibles IS NULL` (sin
  cifra de stock, como en el checkout) o si alcanza para el mínimo de compra
  (`cajas_disponibles >= GREATEST(COALESCE(minimo_compra, 1), 1)`).
- **Sin ofertas con stock,** el producto desaparece.
- **La ficha sigue trayendo todas las ofertas:** el carro y el checkout leen
  las fichas para armar sus líneas, y una oferta que se agotó con el producto
  ya en el carro tiene que seguir mostrándose.
- **En la ficha,** el ecommerce pone al final las agotadas, con "Sin stock" y
  sin Comprar. No cuentan para el precio más bajo, la diferencia ni el lado a
  lado (`conStock` en `producto.component.ts`). Si ninguna tiene stock, la
  ficha lo dice.

### 7. Despacho y retiro claros

- **Ficha:** el comparador pasa a todo el ancho, bajo la foto y el precio.
- **Columna "Entrega":** chips con ícono:
  - "Despacho $4.990 · 24 h", con "Gratis sobre $150.000" debajo;
  - "Retiro en tienda · gratis", con "Listo en 24 h" si solo hay retiro;
  - "No despacha a tu zona", tachado y gris.
- **Bajo 900 px** cada fila de la tabla es una tarjeta: rótulos por dato y
  Comprar a todo el ancho, sin scroll de lado.
- **El lado a lado** angosto se desliza con la barra visible y el aviso
  "Desliza de lado para ver los demás distribuidores".
- **Pago, paso "Entrega":** cada opción es una tarjeta elegible con ícono
  (camión o tienda), qué es, cuándo o dónde, y el costo a la derecha ("Gratis"
  en verde). La elegida queda marcada en teal.

### 8. Paneles azules

`PanelCuentaComponent` tiene CSS propio (`panel-cuenta.component.css`) y una
variante `distribuidor`, que ahora usa `/vender` en vez de su panel copiado.
- **El sol crema** va entero en la fila de la etiqueta. Antes tapaba
  "Cotizapp" en "Vende en Cotizapp" y quedaban círculos cortados al pie; ahora
  al pie solo quedan las ondas.
- **Comprador:** tres tarjetas translúcidas con un check menta.
- **Distribuidor:** pasos 1, 2 y 3 numerados, unidos por una línea.
- **Texto:** títulos de 16 px y descripciones de 14,5 px con mejor contraste.
- **Sticky:** el panel queda a la vista mientras se llena un formulario largo.
- Los formularios no se tocaron (los cambia otro agente). En `cuenta.css`
  quedan sin uso las reglas `.panel` y `.razones`; se pueden borrar cuando se
  integre su trabajo.

### 9. Responsive

Se revisaron con capturas en 360, 768, 1280 y 1920 px la bienvenida, la
tienda, el catálogo, la búsqueda, la ficha (tabla y lado a lado), el carro, el
pago, Mis pedidos, el registro, el ingreso y "Vender". El script avisa si la
página se desborda y no hubo ningún desborde.

## Componentes nuevos

| Archivo | Para qué |
|---|---|
| `shared/icono/icono.component.ts` | Íconos de línea en SVG en línea (carro, camión, tienda, cerrar, más, menos, basura, chevrons, reloj) |
| `shared/carrusel/` | Fila con scroll-snap, botones anterior y siguiente que se apagan en los extremos, bordes que se desvanecen y sin autoplay |
| `shared/tarjeta-producto/` | Tarjeta de producto con la foto en contain y la insignia "Ahorra hasta $X c/u" |
| `shared/panel-categorias/` | Panel vertical de categorías y su versión para teléfono |
| `features/tienda/` | `/tienda` |
| `features/carro/carro-drawer*.ts` | Carro lateral |

## Pruebas

- `pnpm lint` y `pnpm check-types` en verde.
- **Ecommerce:** 226 pruebas en verde (Karma). Son nuevas las de
  `carro-drawer.spec.ts`, `panel-categorias.spec.ts` y `tienda.spec.ts`, y se
  sumaron casos de chips y sin stock a `producto.spec.ts`. Se actualizaron la
  cabecera, la bienvenida y el catálogo.
- **Infraestructura:** `src/repositories/catalogo.repository.test.ts` (unitaria,
  revisa el SQL) y un caso de integración nuevo en
  `test/catalogo.repository.test.ts`. La suite completa (217) pasa contra una
  base local propia recién sembrada.
- **Backend:** 231 pruebas en verde.
- **Build de producción** del ecommerce sin errores.

## Archivos

- **Backend:** `packages/infrastructure/src/repositories/catalogo.repository.ts`
  y sus dos pruebas.
- **Ecommerce:**
  - `app.component.*`, `app.routes.ts`, `styles.css`;
  - `core/state/carro-drawer.state.ts`;
  - `features/inicio/*`, `features/tienda/*`;
  - `features/catalogo/{catalogo,busqueda}.component.*`;
  - `features/producto/{producto,foto-producto}.component.*`;
  - `features/carro/{carro.calculo.ts,carro.component.*,carro-drawer*}`;
  - `features/checkout/checkout.component.*`;
  - `features/cuenta/{panel-cuenta.component.*,vender.component.*,cuenta.css}`;
  - `features/pedidos/pedidos.component.css`;
  - `shared/{icono,carrusel,tarjeta-producto,panel-categorias}/`;
  - las pruebas y los README.
