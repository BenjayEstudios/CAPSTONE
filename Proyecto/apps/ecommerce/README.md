# apps/ecommerce

Frontend Angular. Una sola app para **clientes/pymes** y **distribuidores**
— ambos roles autenticados comparten sesión, catálogo y componentes de UI
base; lo que cambia es el set de rutas disponible según rol.

## Estructura

```
src/
├── app/
│   ├── app.config.ts     # providers raíz (router, HttpClient, etc.)
│   ├── app.routes.ts       # rutas raíz — cada feature se registra acá (lazy)
│   ├── app.component.*      # shell de la app
│   ├── core/                 # transversal: cliente API, estado de sesión,
│   │                           guards de rol, interceptors de auth
│   ├── features/               # una carpeta por feature de negocio
│   └── shared/                   # componentes/pipes de UI reutilizables
└── environments/                   # environment.ts (prod) / environment.development.ts
```

## Cómo correrlo

Requiere Angular CLI instalado globalmente (`pnpm add -g @angular/cli`) o
usar `pnpm dlx ng` como alternativa.

```bash
pnpm install
pnpm dev     # ng serve en :4200, apunta a apps/backend en :8000 (environment.development.ts)
pnpm build
pnpm test
pnpm test:coverage   # las mismas pruebas, con cobertura en coverage/ (karma.coverage.conf.js, KAN-240)
```

## Estilo visual (tema Laguna)

Comparte el tema del admin-site: azul marino, teal, menta y crema, Manrope, botones en píldora y tarjetas redondeadas (detalle en `docs/diseno/IDENTIDAD-VISUAL.md`).

**Ancho (2026-12-12).** `.contenedor` es fluido: márgenes de 16 a 48 px y un máximo de 1680 px (`--ancho-contenido`). Las grillas de productos suman columnas con el ancho (`auto-fill, minmax(210px, 1fr)`). Lo que se lee de corrido limita su ancho: cuenta y pago 1320 px, carro 1440 px, Mis pedidos 1100 px. Los tokens están en `src/styles.css` (se mantienen los nombres propios, p. ej. `--color-accent`, y se suman los del admin-site: `--tinta`, `--color-primary`, `--color-menta`, `--ondas-laguna`). Los estilos de cada feature van junto a su componente y usan solo esas variables: para cambiar el aspecto se tocan los valores, no cada componente. La cabecera (franja marina), "Cómo funciona" (`features/como-funciona`), el panel de cuenta (`features/cuenta/cuenta.css`) y el pie llevan sol crema y ondas.

**Logo y favicon.** Los archivos salen de `docs/diseno/logo/`, que es la fuente; si cambian, se regeneran ahí y se vuelven a copiar.

- **Dónde están:** `src/marca/` tiene `logo-horizontal.svg`, `logo-horizontal-fondo-oscuro.svg` e `isotipo.svg`, servidos en `/marca/` (assets en `angular.json`). `src/favicon.svg`, `favicon.ico` y `apple-touch-icon.png` van en la raíz.
- **Cabecera:** un `<picture>` con el logo horizontal, a 54 px de alto en escritorio y hasta 156 × 40 en teléfono. Bajo 360 px de ancho muestra solo el isotipo.
- **Pie:** la variante para fondo oscuro, a 30 px.

## Indicador de carga (KAN-260)

`shared/cargando/cargando.component.ts` (`<app-cargando>`): el isotipo con la C que gira y el check que late, en SVG en línea. Toda espera de la app lo usa:

- **Página o sección:** `<app-cargando texto="Cargando el catálogo…" />`, a 72 px y con `role="status"`.
- **Línea chica:** `tamano="mini"` con `texto`, para una fila abierta o un panel lateral.
- **Botón en espera:** `@if (guardando()) { <app-cargando tamano="mini" sobreOscuro /> Guardando… } @else { … }`. Sin texto el mini es decorativo; `sobreOscuro` va en los botones turquesa.

El atenuado de una lista que se recarga (`.atenuado`) se queda. Criterios en `docs/diseno/IDENTIDAD-VISUAL.md#indicador-de-carga`.

## Navegación y accesibilidad (KAN-249)

- **Scroll al navegar** (`core/navegacion/desplazamiento.ts`, registrado en `app.config.ts`): el router usa `withInMemoryScrolling({ scrollPositionRestoration: "disabled" })` solo para emitir los eventos `Scroll`, y `DesplazamientoAlNavegar` decide qué hacer. Al cambiar de página (otro path) sube; con los mismos path y otros query params (filtros, orden, paginación) no se mueve; con Atrás/Adelante vuelve a la posición guardada, reintentando hasta 2 s mientras la página crece (el catálogo carga por HTTP). Deja `history.scrollRestoration` en `manual` para que el navegador no restaure por su cuenta.
- **"Saltar al contenido"**: es lo primero con Tab (`app.component.html`), oculto hasta recibir el foco. Lleva el foco a `<main id="contenido" tabindex="-1">` sin pasar por el router, así la URL no cambia.
- **Foco visible**: `:focus-visible` cubre `a`, `button`, `input`, `select`, `textarea` y `summary` (`styles.css`).

## Cuenta y sesión (KAN-97)

- Rutas: `/ingresar`, `/registro` (persona o empresa), `/recuperar-clave`, `/restablecer-clave?token=` y `/mi-perfil` (`features/cuenta/`).
- **Mi perfil** (`/mi-perfil`, `sesionGuard`, enlace "Mi perfil" en la cabecera salvo para el proveedor en revisión): tarjetas independientes para tus datos (nombre y teléfono; correo y RUT de solo lectura), facturación (razón social, RUT, nombre de fantasía, giro y teléfono; de solo lectura para el proveedor, que los edita en `/proveedor/perfil`), dirección de despacho principal (el checkout la propone primero) y cambio de contraseña (pide la actual). `core/cuenta/cuenta.service.ts` llama a `GET/PATCH /cuenta/perfil` y `POST /cuenta/contrasena`.
- **Validaciones de formato** (`shared/validacion/validadores.ts`): RUT con dígito verificador y puntos y guion automáticos al escribir (`formatearRutParcial`), teléfono chileno (`+56 9 1234 5678` al salir del campo) y la política de contraseña (12+, mayúscula, minúscula, número y símbolo). Las reglas no se copian: vienen de `packages/domain/src/validaciones/reglas-cuenta.ts` por el alias `@cotizapp/reglas-cuenta` de `tsconfig.json` (el mismo archivo que usa el backend).
- **Contraseñas:** todo campo de contraseña va dentro de `<app-campo-clave para="id">` (`shared/campo-clave`, botón "ojito" accesible con `aria-pressed`) y los de contraseña nueva muestran `<app-requisitos-clave>` (`shared/requisitos-clave`, requisitos cumplidos en vivo). El login no aplica la política.
- `core/state/session.state.ts` guarda JWT y usuario en `localStorage` (`cotizapp.ecommerce.sesion`).
- `core/auth/guards.ts`: `sesionGuard` para lo que exige cuenta (checkout, pedidos); el catálogo **no** lo usa. `invitadoGuard` para ingresar/registro.
- `core/auth/auth.interceptor.ts`: Bearer en cada llamada; 401 fuera de las rutas públicas de `/auth` -> `/ingresar?motivo=expirada`.
- Las cuentas internas no entran al ecommerce (usan admin-site).
- En desarrollo el correo de recuperación no se envía: con `MAIL_OUT_DIR` en el backend se escribe en esa carpeta y de ahí se copia el enlace.

## Cabecera

`app.component.*`: franja con la fecha y los distribuidores activos; logo, buscador, botón del carro y cuenta; barra de secciones (Tienda (`/`), Catálogo, "Donde más ahorras", "Cómo funciona" y, sin sesión, "Vende en Cotizapp"; desde el 2026-12-12 no hay "Inicio" aparte porque la portada es la tienda, y "Tienda" se marca en `/` aunque traiga query params). Las categorías ya no van en la cabecera (2026-12-12): están en el panel vertical de la tienda y el catálogo.

- **Logo:** lleva a `/` (la tienda) para todos.
- **Pie:** Tienda (`/`), Catálogo, Cómo funciona, Vender en Cotizapp, Términos y Privacidad.
- **Botón del carro:** ícono, badge con la cantidad (oculto en 0) y el monto solo si hay productos; bajo 420 px solo el ícono y el badge. No navega: abre el carro lateral. Sale de `core/state/carro.state.ts` (`GET /carro`, solo compradores).

## Cómo funciona (KAN-89)

`features/como-funciona/` en `/como-funciona` (hasta el 2026-12-12 era la bienvenida en `/`, carpeta `features/inicio/`): propuesta de valor con las cifras reales (distribuidores, productos y categorías con productos), "Cómo funciona", "Para compradores" y "Para distribuidores", y "Mayor diferencia de precio hoy". Datos de `GET /catalogo/resumen` y `GET /catalogo/productos?orden=diferencia` (`core/catalogo/catalogo.service.ts`). Se enlaza desde la franja de la portada, la barra de secciones y el pie; sus botones "Ir a la tienda" y "Ver la tienda" van a `/`.

## Tienda en la portada (2026-12-12)

`features/tienda/` en `/` (la portada). `/tienda`, donde estuvo primero, **redirige a `/`** conservando los query params, para no romper enlaces guardados ni tener dos URL con la misma pantalla.

**Franja de bienvenida** (`features/tienda/franja-bienvenida.component.*`), arriba y a todo el ancho, de 64 px de alto en escritorio:
- **Contenido:** "Compara el mismo producto entre {N} distribuidores y paga todo en un solo carro.", las cifras en línea (distribuidores · productos, de `GET /catalogo/resumen`), "¿Cómo funciona?" (→ `/como-funciona`) y una ×.
- **La × se recuerda** en `localStorage` (`cotizapp.ecommerce.franjaBienvenidaCerrada`); al cerrarla el foco pasa al `<h1>`.
- **No se muestra a un comprador con sesión**, que ve como título "Hola, {nombre}. ¿Qué compras hoy?". Para los demás el `<h1>` está oculto a la vista.
- **Bajo 900 px** apila: la frase con la × a su derecha y debajo las cifras y el botón. Es `role="region"` con `aria-label`, y la × tiene `aria-label` y mide 44 px.

**Debajo:** panel de categorías a la izquierda; a la derecha tres carruseles (`shared/carrusel/`: "Donde más ahorras eligiendo bien" con `orden=diferencia`, "Compra por categoría" y "Entrega en 24 horas" con `plazoMaxHoras=24`) y las primeras 24 tarjetas del catálogo con "Ver el catálogo completo". Cada sección carga y falla por separado ("Reintentar").

**Componentes compartidos de la tienda y el catálogo** (`shared/`):
- `tarjeta-producto/`: foto entera (contain sobre blanco en un cuadrado fijo), insignia "Ahorra hasta $X c/u" con 2+ distribuidores, precio por unidad desde, kg/L, plazo y "Comparar N distribuidores".
- `panel-categorias/`: lista vertical con "Todas las categorías", contador por categoría y subcategorías desplegables (`aria-expanded`, `aria-current`). Bajo 900 px es un botón "Categorías" que abre la lista en un `<dialog>` modal desde la izquierda. Con `[mezclar]="true"` (catálogo) conserva los otros filtros de la URL.
- `carrusel/`: scroll-snap, Anterior y Siguiente (se apagan en los extremos), bordes que se desvanecen y sin autoplay.
- `icono/`: íconos de línea en SVG en línea.

## Carro lateral (2026-12-12)

`features/carro/carro-drawer.component.ts` (en el shell) y `carro-drawer-contenido.component.ts`; lo abre `CarroDrawerState` (`core/state/carro-drawer.state.ts`) desde el botón de la cabecera o el "Ver carro" de la ficha.
- **Accesible:** `<dialog>` nativo con `showModal()` (foco atrapado y página inerte), `aria-labelledby`. Lo cierran Escape, la X, un clic en el fondo o cualquier navegación. El foco va a "Cerrar" al abrir y vuelve al botón al cerrar. Entra y sale deslizándose (sin animación con `prefers-reduced-motion`).
- **Contenido:** solo existe con el panel abierto (así las fichas se piden al abrir). Agrupa por distribuidor con chips de plazo y despacho o retiro, cantidades con − y + (44 px, respetan mínimo y stock con `puedeBajar` y `puedeSubir` de `carro.calculo.ts`), quitar, totales con el ahorro, "Ir a pagar" (desactivado si hay bloqueos) y "Ver carro completo" (`/carro`). Sin sesión invita a ingresar.

## Catálogo y búsqueda (KAN-90, KAN-91)

`features/catalogo/`: `/catalogo` (panel vertical de categorías, filtros de plazo y mínimo; tarjetas `app-tarjeta-producto` o tabla; orden por precio) y `/buscar?q=` (refinar por 24 h, sin mínimo, retiro y marca; más barato y diferencia con el más caro). Los filtros viven en la URL. Cada término nuevo se registra con `core/analitica/analitica.service.ts` (`POST /eventos/lote`, evento `busqueda` con `resultados`).

## Ficha de producto y comparador (KAN-92, KAN-93)

`features/producto/`: `/producto/:id` con el precio más bajo hoy, la diferencia por unidad entre el más barato y el más caro, y el comparador en **tabla** (todos los distribuidores por precio por unidad) o **lado a lado** (`?vista=lado`, los 3 más baratos). Cada oferta muestra el precio de la caja, sus unidades y el precio por unidad (KAN-212: el precio de la oferta es el de la caja; se compara por unidad porque las cajas pueden ser de distinto tamaño). Comprar agrega la oferta al carro con `CarroState.agregar` (`PUT /carro` con lo que ya había más la oferta; las cajas cumplen el mínimo de compra). Registra `vista_producto` (con `?origen=catalogo|busqueda`, si no `directo`) y `click_oferta`.

La foto de la ficha es `features/producto/foto-producto.component.ts`.
- **Lupa:** al pasar el mouse, la zona bajo el cursor se ve ampliada 2,25 veces dentro del mismo recuadro. Solo funciona con mouse (`(hover: hover) and (pointer: fine)`) y se apaga con `prefers-reduced-motion`.
- **Vista ampliada:** al hacer clic se abre un `<dialog>` modal con la foto grande. Se cierra con la X, con Escape o con un clic fuera. El foco queda atrapado mientras está abierto y vuelve a la foto al cerrar.
- **Atribución:** `shared/atribucion-imagen` va bajo la foto de la ficha y en la vista ampliada, pero solo cuando la licencia la exige: cuando la atribución trae `licenciaUrl` (las CC BY-SA de Open Food Facts). Las fotos referenciales (Jumbo.cl, Unsplash) no traen `licenciaUrl` y no muestran nada. Bajo la foto solo queda la pista de la lupa.
  - Cuando se muestra, el texto sale de los datos: "Foto: <fuente> (<autor>) · <licencia>". La fuente es la real (el backend la corrigió en el script `fotos:off`) y enlaza a `urlFuente` si viene; el autor va solo si es distinto de la fuente; la licencia enlaza a `licenciaUrl`.

**Fotos de producto (2026-12-12):** en la tienda, el catálogo, la búsqueda, el carro, el carro lateral y la ficha la foto se ve **entera**: `object-fit: contain` sobre blanco, dentro de un recuadro cuadrado fijo con aire alrededor. Antes era `cover` y cortaba los envases altos o anchos.

**Comparador de la ficha (2026-12-12):** va a todo el ancho, bajo la foto y el precio.
- **Entrega:** chips con ícono ("Despacho $4.990 · 24 h" con "Gratis sobre $X", "Retiro en tienda · gratis", "No despacha a tu zona").
- **Bajo 900 px** cada fila es una tarjeta, sin scroll de lado.
- **Sin stock:** las ofertas sin stock para el mínimo (`conStock`) van al final con "Sin stock" y sin Comprar, y no cuentan para el precio más bajo ni el lado a lado. El catálogo del backend ya no lista productos sin stock; la ficha sí trae esas ofertas, porque el carro las necesita.

## Carro (KAN-94)

`features/carro/`: `/carro` agrupado por distribuidor con plazo, subtotal y despacho; cantidades en cajas con +/– (respeta el mínimo y el stock), quitar, aviso de precios cambiados ("Aceptar los precios nuevos"), ofertas no disponibles, y resumen con despachos, ahorro vs. el más caro y total. `GET /carro` no trae distribuidor, plazo, mínimo ni despacho: salen de la ficha de cada producto. Los montos los calcula `carro.calculo.ts` (`armarCarro`, pura) con las mismas reglas que el checkout del backend. Los cambios pasan por `CarroState` (`PUT /carro` con el carro completo). `shared/compra.ts` tiene las reglas de precio por caja que comparten la ficha, el carro, el checkout y el panel del proveedor (KAN-212): `cajasMinimas` (el mínimo de compra va en cajas), `precioPorUnidad`, `unidadesDeCaja` y `textoPrecioCaja` ("$49.960 por caja (4 unidades) · $12.490 c/u"). `shared/formato.ts` tiene `precioPorMedida` (precio por kg/L de una unidad).

## Checkout y pago (KAN-95)

`features/checkout/`: `/checkout` en tres pasos (boleta o factura; entrega por distribuidor, despacho o retiro en su bodega, con dirección guardada o nueva, cada opción como tarjeta elegible con ícono y costo a la derecha desde el 2026-12-12; tarjeta por Webpay o PayPal) con "Así llega tu pedido" y el total. Pagar llama `POST /carro/confirmar` y `POST /ordenes/:id/pago` (`core/checkout/checkout.service.ts`) y `NavegadorPasarela` envía `token_ws` a Webpay con un formulario POST. Webpay vuelve al backend, que redirige a `/checkout/resultado?orden=&pago=`: lee la orden (no confía solo en `?pago=`) y, si sigue pendiente, ofrece "Reintentar el pago". `FichasDelCarro` (en `features/carro/`) carga las fichas que usan el carro y el checkout.

**Elegir la pasarela (KAN-233).** Al abrir el checkout se lee `GET /pagos/metodos` (público): las pasarelas habilitadas en orden de preferencia y `porDefecto`. Si hay dos o más, bajo "Tarjeta de crédito, débito o prepago" aparece el grupo "¿Dónde pagas con tu tarjeta?" (radios Webpay Plus, PayPal o Pago de prueba, con la por defecto marcada) y `POST /ordenes/:id/pago` lleva `pasarela` con la elegida. Si hay una sola o la lectura falla, no hay selector y no se manda `pasarela`: el backend usa la por defecto, igual que antes. "Reintentar el pago" (`/checkout/resultado`) y "Pagar ahora" (`/pedidos/:id`) no muestran selector y usan la por defecto.

Para probar el pago en local usar `http://localhost:4200`: el ambiente de integración de Transbank rechaza (403) un formulario con origen `http://[::1]:4200`. Tarjeta de prueba de Transbank: 4051 8856 0044 6623, CVV 123; en el banco simulado, RUT 11.111.111-1 y clave 123. La vista de status está en `/estado`.

## Confirmación y detalle de la compra (KAN-96)

`features/pedidos/detalle-orden.component.ts`: detalle consolidado de una orden (folio, medio de pago, total, documentos; por distribuidor estado, despacho con dirección o retiro con el punto, plazo y fecha estimada, líneas y montos). Lo usa `/checkout/resultado` y sirve para "Mis pedidos" (KAN-98). Los PDF de `GET /documentos-tributarios/:id/pdf` piden el token: se descargan como blob (`ApiClient.getBlob`) y se abren en otra pestaña.

## Mis pedidos (KAN-98)

`features/pedidos/`: `/pedidos` (historial de `GET /ordenes` con filtros por estado y páginas en la URL) y `/pedidos/:id` (el detalle de KAN-96 con el seguimiento de cada envío y "Pagar ahora" si sigue pendiente). Los textos de estados y los pasos del seguimiento están en `estados.ts`, alineados con `transicionesPermitidas` del backend. "Mis pedidos" va en la cabecera solo para compradores.

"Volver a comprar" (KAN-248, en el título de `/pedidos/:id`, salvo si el pedido sigue pendiente de pago): `CarroState.volverAComprar` suma todas las líneas del pedido al carro en un solo `PUT /carro`. Lo que ya estaba suma cajas y conserva su `precioVisto`; lo nuevo va con el precio pagado, así el carro avisa si cambió. Si el backend rechaza ofertas (`409 OFERTA_NO_DISPONIBLE` o `404 OFERTA_NO_ENCONTRADA` con `detalle.ofertaIds`), reintenta sin ellas; si una era una línea que ya estaba en el carro y tampoco estaba disponible, también la quita y lo cuenta aparte. Termina en `/carro`, que muestra una vez el aviso que dejó en `CarroState.avisoPendiente` ("Agregamos 3 productos de tu pedido CM-10009. Uno ya no está disponible…"). Si no queda ninguna, no toca el carro y lo explica en el pedido.

## Calificar al distribuidor (KAN-99)

`features/pedidos/calificar-envio.component.ts`: en cada envío entregado del detalle, cinco estrellas y comentario opcional (`POST /ordenes/envios/:id/calificacion`), una vez; si ya calificó muestra su calificación (`envios[].calificacion` del detalle). El promedio se ve en la ficha de producto.

Líneas anuladas (2026-12-12): el detalle del pedido (`features/pedidos/detalle-orden.component.*`) muestra tachadas las líneas que el distribuidor anuló, con el motivo y "Te devolvemos su monto" (`anuladaEn`, `motivoAnulacion`, `detalleAnulacion` en `envios[].lineas`). El comprador recibe además un correo por cada cambio de estado (`estado_pedido`) y por cada anulación (`productos_anulados`).

## Vender en Cotizapp (KAN-100)

`features/cuenta/vender.component.ts`: `/vender` (solo sin sesión; el panel azul es `<app-panel-cuenta variante="distribuidor">`, con pasos numerados, rediseñado el 2026-12-12) para que una distribuidora pida su alta: datos legales de la empresa, representante y acceso (`POST /auth/registro/proveedor`). Queda en revisión con su caso de moderación; el registro no inicia sesión. Enlazado en el pie y en "Ingresar".

Desde KAN-259 la confirmación dice que ya puede ingresar con su correo y clave para subir sus documentos, con el botón **Ingresar y subir documentos** (`/ingresar?returnUrl=/proveedor/documentos`).

## Panel del proveedor (KAN-101)

`features/proveedor/`: `/proveedor` (guard `proveedorGuard`) con el marco del panel (`panel-proveedor.component.ts`: franja de la empresa y pestañas en `PESTANAS_PROVEEDOR`; cada historia del proveedor agrega su ruta hija y su pestaña) y el dashboard (`dashboard.component.ts`): KPIs del mes vs. el mismo tramo del anterior, venta semanal de 12 semanas (barras con tooltip y tabla accesible), más vendidos y "Requiere atención". Datos de `core/proveedor/panel-proveedor.service.ts`; fechas y cifras en `dashboard.calculo.ts`. Un proveedor que ingresa sin destino llega al panel y ve "Mi panel" en la cabecera.

## Proveedor en revisión (KAN-259)

Un proveedor con la empresa `en_revision` ya puede ingresar, pero con el panel restringido. El estado sale de la sesión (`usuario.organizacion.estado`, que trae el login y refresca `GET /auth/me`; `SessionState.enRevision`). Una sesión guardada sin `estado` se trata como activa.

- **Guard:** `proveedorEnRevisionGuard` (`core/auth/guards.ts`, `canActivateChild` de `/proveedor`) es lista blanca: en revisión solo abren `documentos` y `perfil`. Todo lo demás, el inicio del panel incluido, lleva a `/proveedor/documentos`, igual que el backend, que responde 403 `PROVEEDOR_EN_REVISION` fuera de documentos, perfil y `/auth/me`.
- **Marco:** `PanelProveedorComponent` muestra el banner **Cuenta en revisión** (los tres documentos y qué pasa después), solo las pestañas Documentos y Perfil de empresa (`PESTANAS_PROVEEDOR_EN_REVISION`) y no llama a `/alertas/proveedor`.
  - **Revisar si ya está aprobada:** vuelve a leer `/auth/me` (`AuthService.refrescarSesion`). Si la empresa ya está activa, abre el panel completo sin recargar la página.
- **Perfil:** en revisión no pide `/alertas/proveedor`; la insignia dice "Cuenta en revisión".
- **Banner (2026-12-12):** dos columnas en escritorio (una en teléfono). A la izquierda qué pedimos y qué sigue; a la derecha el progreso **"X de 3 documentos aprobados"** con una barra y el estado de cada documento. El progreso sale de `DocumentosProveedorState` (`features/proveedor/documentos.state.ts`), el mismo estado que usa la pestaña Documentos, así que una carga en curso se comparte y los dos ven lo mismo.
- **Suspendido (2026-12-12, hd-10):** cuando el admin pulsa "Rechazar solicitud" o "Suspender", la empresa queda `suspendida`. El login no lo deja entrar si el usuario tampoco está activo (`USUARIO_NO_ACTIVO`); si entra, o si la sesión guardada se refresca con `/auth/me`, el backend responde 403 `PROVEEDOR_SUSPENDIDO` a todo lo demás.
  - El marco muestra solo el aviso **Cuenta suspendida**: qué pasó, qué hacer (revisar el correo y escribir al equipo) y el botón **Revisar el estado de mi cuenta**, que vuelve a leer `/auth/me`.
  - No hay pestañas ni `router-outlet`: no se crea el dashboard ni ninguna pestaña, y no se llama a `/alertas/proveedor` ni a `/proveedor/documentos`.
  - `proveedorEnRevisionGuard` deja solo el inicio del panel (`/proveedor`); cualquier otra hija vuelve ahí. `empresaSuspendida(session)` está en `core/auth/guards.ts`.

## Asignarme un producto (KAN-102)

`features/proveedor/asignar.component.ts`: `/proveedor/asignar` (botón en el marco del panel). Busca en `GET /ofertas/productos-disponibles`, calcula stock total, valor del stock, precio por kg/L y posición frente a los precios de la ficha, muestra el tope de publicación y las condiciones de despacho del proveedor (`GET /proveedor/cobertura`), y crea la oferta (`POST /ofertas`) publicada o como borrador. Sobre el tope solo deja guardar borrador. Servicio: `core/proveedor/ofertas-proveedor.service.ts`.

## Mis productos (KAN-103)

`features/proveedor/productos.component.ts`: pestaña "Mis productos" (`/proveedor/productos`). Tabla de las ofertas (`GET /ofertas`) con filtros; "Editar" abre la fila con precio, cajas y motivo (`PATCH /ofertas/:id`) y el historial de precio y stock (`GET /ofertas/:id/historial`); pausar, reactivar, publicar un borrador o borrarlo. Una publicada no se guarda sobre el tope. Filtros (2026-12-12): estado, búsqueda, stock (bajo, sin, con) y entrega, persistidos en la URL (`?estado=&q=&stock=&entrega=`).

**Más de 100 ofertas (KAN-250).** `GET /ofertas` entrega como mucho 100 por página, así que la pantalla usa `listarTodas()` (`core/proveedor/ofertas-proveedor.service.ts`): pide las páginas siguientes mientras `items < total`, quita repetidas por id y se corta ante una página vacía o a las 50 páginas. Los filtros, la búsqueda y los contadores son del lado del cliente y cubren todo lo cargado. Si quedó corto, la pantalla avisa "Mostrando N de M productos" con "Volver a cargar".

"Importar desde Excel" (KAN-227, `features/proveedor/importar-ofertas.component.ts`, abierto desde la barra de herramientas de "Mis productos"): descarga la plantilla (`GET /ofertas/importar/plantilla`), elige el `.xlsx`, **simula** (`POST /ofertas/importar?simular=true`) mostrando el resultado fila a fila (se crea, se actualiza con qué cambia, sin cambios o el error) y solo entonces deja **aplicar** (`simular=false`). Al aplicar emite `aplicado` y la pantalla recarga la tabla y la comparación.

"Cargar lista con IA" (KAN-236, `features/proveedor/cargar-lista-ia.component.ts`, junto a "Importar desde Excel"): subir una foto, un PDF o un `.txt`/`.csv`, o pegar el texto → **Leer y simular** (`POST /ofertas/importar-ia?simular=true`) → tabla con lo que leyó la IA, el producto del catálogo con su confianza en color (alta teal, media crema, baja salmón), el resultado y el detalle. Las filas que se crearían o actualizarían traen casilla (las de confianza baja empiezan desmarcadas); **Aplicar** reenvía solo las marcadas como `{ filas }` con `simular=false`, sin volver a leer el archivo. Con `IA_NO_CONFIGURADA` muestra "La carga con IA no está configurada en este entorno".

Arriba de la tabla, "Cómo se compara tu precio" (KAN-104): por cada oferta publicada, posición entre las del mismo producto ("2.º de 5"), diferencia con el más bajo y el precio más bajo (`GET /ofertas/comparacion`). Se recalcula al cambiar precio o estado.

## Inventario (KAN-230)

`features/proveedor/inventario.component.ts`: pestaña "Inventario" (`/proveedor/inventario`), marcada "Plan Empresa · vista previa" (sin cobro ni gating). Un lector de códigos USB o Bluetooth actúa como teclado y manda el código + Enter: el campo de escaneo queda enfocado al cargar y después de cada acción, y un dígito tecleado fuera de un campo vuelve a él. Al leer muestra el producto (`GET /inventario/codigo/:codigo`), su stock y su cupo; se elige entrada, venta en local o ajuste (conteo), la cantidad en cajas (atajos 1, 2, 5, 10, 24; escanear otra vez el mismo producto suma una caja) y se registra (`POST /inventario/movimientos`). Debajo, la tabla de stock con el cupo de la oferta, "Igualar cupo" (stock libre o una cifra menor) y los últimos movimientos. Servicio: `core/proveedor/inventario.service.ts`. Las pestañas con `plan` en `PESTANAS_PROVEEDOR` llevan la insignia del plan.

**Buscar por nombre (KAN-251).** Junto al campo de escaneo, para productos sin EAN o si no hay lector. Busca en las ofertas propias (`GET /ofertas?q=`, hasta 8), y al elegir una carga el producto como lo haría el lector: si ya está en el inventario usa esa fila; si no, la arma desde la oferta (`filaDesdeOferta`, sin stock), y la API revalida el producto al registrar. Después el foco vuelve al lector. El `HostListener` de dígitos no le roba el foco al buscador porque ignora los campos, y si un lector escribe un código de 8 a 14 dígitos dentro del buscador, se manda al escaneo normal.

Filtros (2026-12-12): buscar (nombre, SKU o EAN) y comparación del cupo para la tabla de stock, y tipo de movimiento para el historial, en la URL (`?q=&cupo=&tipo=`).

## Órdenes de venta (KAN-105)

`features/proveedor/ventas.component.ts`: pestaña "Órdenes" (`/proveedor/ventas`). Tabla de los envíos del proveedor (`GET /proveedor/ventas`): folio, cliente, comuna, fecha, líneas, cajas, monto y estado, con filtros por estado y su conteo, y "Ver más" de a 50. Cada fila tiene el botón del siguiente paso (Preparar → Marcar despachado o listo para retiro → Marcar entregado), que llama a `PATCH /ordenes/envios/:id/estado` y recarga. Servicio: `core/proveedor/ventas-proveedor.service.ts`.

**Filtros (2026-12-12):** bajo los chips de estado, una fila con Buscar (folio, cliente o producto), Folio, Cliente, Comuna, Desde y Hasta. Todo vive en la URL (`?estado=&q=&folio=&cliente=&comuna=&desde=&hasta=`, helper `shared/filtros/filtros-url.ts`); la lista se recarga al cambiar la URL, así un enlace o Atrás/Adelante reproducen la vista. Los textos esperan 400 ms. Las opciones de cliente y comuna vienen en `facetas` de la API. Un proveedor ya no puede cancelar su envío por el `PATCH` (409 `USAR_ANULACION`): se hace anulando sus productos.

**Detalle de la orden (2026-12-12; antes KAN-245 lo desplegaba bajo la fila):** clic en la fila o en el folio (un enlace) abre `/proveedor/ventas/:envioId` (`features/proveedor/detalle-venta.component.ts`, `GET /proveedor/ventas/:envioId`). Muestra qué preparar (líneas, con las anuladas tachadas y su motivo), cliente con contacto (correo y teléfono como enlaces; si pidió factura), despacho o retiro (dirección, plazo, courier), montos (productos, anulado, despacho, comisión, recibes y liquidación), documentos tributarios (guía y notas de crédito con PDF por `CheckoutService.pdf`; la boleta de una orden con varios proveedores sin monto), calificación del comprador e historial (estados, anulaciones, courier y correos al comprador). Acciones: el siguiente estado (el comprador recibe un correo) y **Anular productos**: marcar líneas, motivo (sin stock, producto dañado, error de precio u otro con detalle obligatorio) y confirmar con el monto que se devuelve a la vista (`montoAnulacion`: líneas + despacho si se anula todo). Lógica de reembolso en `docs/decisiones/REEMBOLSOS-Y-ANULACIONES.md`.

**Badge y aviso de nueva orden (2026-12-12):** `core/proveedor/avisos-ventas.service.ts` consulta `GET /proveedor/ventas/resumen` al entrar y cada 45 s (token `INTERVALO_AVISOS_VENTAS_MS`; el temporizador corre fuera de la zona de Angular y no consulta con la pestaña oculta) mientras la sesión es de un proveedor activo. El número de órdenes por despachar va como badge en la pestaña "Órdenes" y en "Mi panel" del encabezado; cuando la última venta supera la última vista (guardada por organización en `localStorage`, `cotizapp.ventas.ultimaVista.<org>`) aparece `app-aviso-nueva-venta` abajo a la derecha (`role="status"`, Ver orden / Cerrar, se cierra solo a los 20 s). La primera consulta solo fija la referencia.

## Tus clientes (KAN-106)

`features/proveedor/clientes.component.ts`: pestaña "Clientes" (`/proveedor/clientes`). Tabla de `GET /proveedor/clientes`: cliente con su contacto (o "Contacto disponible con su primera orden pagada"), tipo, comuna, órdenes (y las por pagar), comprado, última compra y recompra. "Ver más" de a 50. Filtros en la URL (2026-12-12): buscar (nombre, RUT, correo o teléfono), tipo, comuna y recompra, sobre los clientes cargados; "Ver órdenes" lleva a Órdenes filtrada por ese cliente.

## Calificaciones recibidas (KAN-246)

`features/proveedor/calificaciones.component.ts`: pestaña "Calificaciones" (`/proveedor/calificaciones`), lo que en la app es el botón "Reseñas". Lee `GET /calificaciones/recibidas` (servicio `core/proveedor/calificaciones-proveedor.service.ts`, forma en `apps/mobile/API_CONTRACT.md`): resumen con el promedio (es-CL, "4,67"), la cantidad, el % de entregas a tiempo (si viene) y la distribución de 5 a 1 estrellas como tabla con barras (caption y encabezados ocultos para lectores de pantalla); abajo la lista de la más nueva a la más antigua (estrellas, cliente, folio, fecha y comentario) con "Ver más" de a 20. Estado vacío, y error con "Reintentar". Con esta pestaña son 11; el espacio entre pestañas bajó a 14 px para que quepan sin scroll en el ancho del contenido. 2026-12-12: filtro por puntaje y "solo con comentario" en la URL (sobre las cargadas; un clic en la distribución filtra ese puntaje), cada folio abre el detalle de la orden y la carga usa `app-cargando`.

## Demanda y cobertura (KAN-107)

`features/proveedor/demanda.component.ts`: pestaña "Demanda" (`/proveedor/demanda`). Muestra lo más visto y clickeado (vistas, clicks, conversión y cajas vendidas), los productos restantes frente al inicio del mes y los clientes potenciales por comuna, con "Despachas" o "Sin cobertura" (`GET /proveedor/demanda`). Muestra los últimos 30 días, con un botón para ver los últimos 90. 2026-12-12: período, producto (filtra vistos y restantes) y cobertura de los clientes potenciales en la URL (`?dias=&q=&cobertura=`).

**Lo que buscan y no encuentran (KAN-241).** Es un bloque más en la columna derecha (`GET /proveedor/demanda/busquedas-sin-resultado`, mismo período). Muestra los términos sin resultado de compradores de las comunas que cubre, relacionados con sus categorías, cada uno con su categoría, comunas, veces y una barra, más el resumen "N de M búsquedas sin resultado de tus comunas se relacionan con lo que vendes". Se carga aparte: si falla, el resto de la pantalla sigue y tiene su propio "Reintentar". Cuando no hay términos, distingue si hubo búsquedas en sus comunas de otras categorías.

## Perfil de empresa (KAN-108)

`features/proveedor/perfil.component.ts`: `/proveedor/perfil`, desde el boton "Perfil de empresa" del marco del panel. Formulario con datos legales (razon social y RUT de solo lectura), contacto, direccion comercial y bodega (comunas agrupadas por region), tiempos de despacho y modalidad, y cuenta de liquidacion. Al lado va el estado de la cuenta. `cambiosPerfil` arma el PATCH con lo que cambio y `problemasPerfil` dice que falta antes de guardar.

**Cuenta de liquidación (2026-12-12):** **Banco** es una lista con los bancos de la nómina (`BANCOS_CHILE`); si el perfil guardado tiene un banco que no está en la lista (texto libre de antes), aparece como primera opción para no perderlo (`opcionesBanco`). **Tipo de cuenta** (`tipoCuentaBancaria`: corriente, vista, ahorro o rut, con las etiquetas de `ETIQUETA_TIPO_CUENTA`) va en el PATCH solo si cambió. Un texto explica que Cotizapp usa estos datos para depositar las liquidaciones.

## Cobertura de despacho y puntos de retiro (KAN-109)

`features/proveedor/cobertura.component.ts`: pestaña "Cobertura" (`/proveedor/cobertura`).
- **Zonas:** agrupadas por region, con su costo y plazo. Se editan en la misma fila, se quitan, y se agregan eligiendo una region y una comuna (o toda la region).
- **Puntos de retiro:** se crean, se editan, se activan o desactivan, y se borran solo los que no tienen retiros.
- **Errores:** los 409 del backend se muestran con su motivo.

En el checkout, `checkout.component.ts` usa `coberturas` de `GET /carro/opciones-entrega`.
- **Comuna sin zona:** el despacho de ese distribuidor aparece deshabilitado ("no despacha a Ñuñoa") y se propone el retiro.
- **Dirección:** se sigue pidiendo mientras algún distribuidor pueda despachar, para que el comprador elija una comuna cubierta.
- **Costo:** sale de la zona que cubre la comuna elegida.

## Documentos del proveedor (KAN-110)

`features/proveedor/documentos.component.ts`: pestaña "Documentos" (`/proveedor/documentos`). Los tres documentos son **Inicio de actividades**, **Resolución sanitaria** y **Certificado de vigencia**. Desde el 2026-12-12 el tipo `inicio_actividades` reemplaza a `carpeta_tributaria`.
- **Tarjetas:** una por documento.
  - **Qué es y dónde se obtiene:** salen de `descripcion` y `dondeObtener` de `GET /proveedor/documentos`; no se copian en el front.
  - **Estado de revisión bien visible:** ícono y texto. Puede ser Aprobado ✓ (verde), Rechazado (con el **motivo** destacado y el botón **Volver a subir**), En revisión, o Sin subir (botón **Subir documento**).
  - **Vigencia:** "Al día", "Vence en N días", "Vencido" o "Falta", con la fecha de vencimiento.
- **De dónde sale el estado:** del campo `revision` de la respuesta; con un backend anterior se calcula desde `actual.revisionEstado` (`revisionDe`). El resumen "X de 3 documentos aprobados" usa `resumen` o se calcula (`resumenDocumentos`). Con la empresa en revisión el resumen no se repite en la pestaña, porque ya está en el banner del marco.
- **Refresco automático:** mientras haya alguno "En revisión" la lista se vuelve a pedir cada 30 s (`REFRESCO_DOCUMENTOS_MS`) y al volver a la pestaña del navegador (`visibilitychange` o `focus`), sin el indicador de carga. Así el proveedor ve la revisión del admin sin recargar. El intervalo corre fuera de la zona de Angular, se detiene cuando ya no quedan pendientes y se limpia al destruir el componente.
- **Ver archivo (KAN-259):** el archivo ya no se sirve en una URL pública. El botón lo baja con el token desde `GET /proveedor/documentos/:id/archivo` (blob) y lo abre en otra pestaña.
  - Un 404 se muestra en la tarjeta: `ARCHIVO_NO_DISPONIBLE` dice que es un dato de ejemplo sin archivo (los documentos del seed) y `DOCUMENTO_NO_ENCONTRADO` pide recargar.
  - El código se lee del cuerpo `Blob` con `core/api/error-blob.ts`.
- **Subida:** el formulario envía el archivo en `FormData` (`POST /proveedor/documentos?tipo=&venceEn=`). Antes de enviar revisa que haya archivo, el tamaño y el vencimiento. Al subir avisa que el documento queda pendiente de revisión.
- **Catálogos del proveedor:** `core/proveedor/catalogos-proveedor.ts` reexporta `TIPOS_DOCUMENTO_PROVEEDOR`, los nombres de los documentos, `BANCOS_CHILE`, `TIPOS_CUENTA_BANCARIA` y `ETIQUETA_TIPO_CUENTA` de `packages/domain` por los alias `@cotizapp/documentos-proveedor` y `@cotizapp/bancos` de `tsconfig.json` (integración del 12-12; antes eran copias). Es el mismo mecanismo que `@cotizapp/reglas-cuenta`: se importa el archivo fuente por ruta, que no importa nada más, así que el build de nginx (`infra/nginx/Dockerfile`, que copia `packages/` pero no compila el paquete) lo compila junto con la app.

## Liquidaciones (KAN-111)

`features/proveedor/liquidaciones.component.ts`: pestaña "Liquidaciones" (`/proveedor/liquidaciones`).
- **Por cobrar:** viene de `porCobrar` de `GET /alertas/proveedor`, desglosado y con la próxima liquidación.
- **Lista:** liquidaciones (`GET /liquidaciones/mias`) con período, bruto, comisión, neto, estado y fecha de pago, de a 20. Desde el 2026-12-12, una liquidación `anticipada` lleva la insignia **Anticipada** y, bajo la comisión, su comisión de anticipo. `montoNeto` ya la descuenta. Si el backend no manda `tipo` ni `comisionAnticipo`, se toman como semanal y 0.
- **Detalle:** "Ver envíos" abre los envíos de cada una (`GET /liquidaciones/mias/:id`). En una anticipada el pie suma los envíos, resta la comisión por depósito anticipado y muestra el neto depositado.
- **Depósito anticipado (2026-12-12):** el botón **Pedir depósito anticipado** abre un panel en la misma página, con el foco en su título.
  - **Vista previa:** `GET /liquidaciones/anticipada` trae el acumulado pendiente (neto, envíos y período), la comisión de anticipo, el tramo aplicado, lo que recibe y la tabla de tramos, con el tramo aplicado marcado. Incluye la explicación "El depósito normal es el martes; si lo pides antes, Cotizapp cobra esta comisión".
  - **Elegir qué entregas adelantar (2026-12-12, tarde):** si la vista previa trae `elegibles`, el panel muestra una tabla con casillas (orden y n.º de envío, cliente, fecha de entrega, bruto, comisión y neto), todas marcadas al abrir, y una casilla **Marcar todas / Desmarcar todas** con estado indeterminado. Un texto aclara que lo que no se marca se paga el martes, sin comisión.
    - **Totales en vivo:** monto elegido (neto de la selección), comisión de anticipo con su tramo y lo que recibe. Los calcula siempre el backend: cada cambio vuelve a pedir `GET /liquidaciones/anticipada?envios=12,15` tras `ESPERA_RECALCULO_MS` (250 ms) y descarta las respuestas que llegan tarde (un contador de turnos). Mientras recalcula lo indica y no deja continuar. Un resumen corto se anuncia por `aria-live`.
    - **Continuar** queda deshabilitado sin selección, mientras recalcula, si los montos no son de la selección actual (`seleccion` de la respuesta) o si la vista previa trae `motivo` (por ejemplo `MONTO_INSUFICIENTE` para esa selección); el motivo se muestra bajo el botón.
    - **Resumen y confirmación:** "Continuar con N entregas" lleva a un resumen (cantidad, monto elegido, comisión y lo que recibe), con el foco en su título; "Volver a elegir" devuelve el foco al botón. Ahí se confirma con `POST { envios, netoConfirmado }`.
    - **En pantallas angostas** (≤ 640 px) cada entrega es una tarjeta con la casilla a la izquierda (44 px), orden y neto arriba y el resto debajo.
    - **Sin `elegibles`** (backend anterior) queda el flujo de antes: adelanta todo, sin tabla, y el `POST` va sin `envios`.
  - **Aprobación del admin (contrato v2, 2026-12-12):** el `POST` ya no liquida: responde `{ solicitud }` (pendiente) y esas entregas quedan reservadas. El resumen lo dice ("Cotizapp revisa tu solicitud antes de depositar…") y el botón pasa a **Solicitar depósito de $Z** (se detecta porque la vista previa trae `solicitudes` o `solicitudPendiente`). Tras enviar, el panel se cierra, sale el aviso "Enviamos tu solicitud… Cotizapp la revisa y te avisamos por correo" y se recarga la vista previa.
    - **Estado al entrar:** la pestaña pide `GET /liquidaciones/anticipada` al cargar (`cargarResumenAnticipo`), sin bloquear la lista; si falla se ignora. La tarjeta de la solicitud pendiente y el historial van **fuera del panel**, en la pestaña. Con una solicitud pendiente no aparece "Pedir depósito anticipado".
    - **Solicitud pendiente** (`motivo: "SOLICITUD_PENDIENTE"`, `solicitudPendiente`): tarjeta con el monto, las entregas (folios), la fecha y la insignia **Pendiente de aprobación**, con **Cancelar solicitud**. Tras cancelar, el aviso va junto a la tarjeta (`avisoSolicitud`) y el foco al botón "Pedir depósito anticipado". Esta pide confirmación ("Esas entregas vuelven a quedar para el pago del martes") con el foco en el botón de confirmar y llama a `POST /liquidaciones/anticipada/solicitudes/:id/cancelar`. Un 409 `SOLICITUD_NO_PENDIENTE` o un 404 `SOLICITUD_NO_ENCONTRADA` avisan y recargan (`ERRORES_CANCELAR`).
    - **Historial** (`solicitudes`, las últimas 5): fecha, monto, entregas e insignia **Pendiente de aprobación**, **Aprobada**, **Rechazada** (con el motivo) o **Cancelada** (`ESTADO_SOLICITUD`).
    - Un 409 `SOLICITUD_PENDIENTE` al confirmar recarga la vista completa. Un `ENVIO_NO_ELEGIBLE` con motivo `RESERVADO` dice que esas entregas ya están en otra solicitud (`ERRORES_ANTICIPO.ENVIO_RESERVADO`, `detalleNoElegibles`).
    - Un backend anterior que responde `{ liquidacion, corridaId }` mantiene el flujo de antes: cierra el panel, avisa el depósito y recarga la lista.
  - **Confirmar (sin selección):** hace `POST` con `netoConfirmado = netoARecibir`. Si sale bien, cierra el panel, avisa el monto y recarga la lista.
  - **Errores 409** (`ERRORES_ANTICIPO`):
    - `ENVIO_NO_ELEGIBLE` (en el `POST` o en la vista previa) quita de la selección los ids de `error.detalle.envios` (`enviosNoElegibles`), vuelve a pedir la vista previa y avisa. Sin detalle, recarga la lista completa sin marcar nada nuevo.
    - `ACUMULADO_CAMBIO` vuelve a pedir la vista previa (con la misma selección) y avisa que revise los montos nuevos.
    - `ANTICIPO_ABIERTO`, `SIN_PENDIENTES` y `MONTO_INSUFICIENTE` también recalculan y lo explican.
    - `LIQUIDACION_EN_CURSO` pide reintentar en unos minutos.
  - **No disponible** (`disponible: false`): muestra `mensaje` (o un texto según `motivo`) y, si hay `solicitudAbierta`, ese depósito pendiente con su monto.

## Integraciones (KAN-228)

`features/proveedor/integraciones.component.ts`: pestaña "Integraciones" (`/proveedor/integraciones`), con `core/proveedor/integraciones.service.ts`.
- **Tokens de API:** crear (el token completo se muestra una sola vez, con copiar y advertencia; "Ya lo guardé" lo borra de la pantalla), listar con prefijo, creado, último uso y estado, y revocar con confirmación.
- **Webhook:** URL (https; que lo sea lo valida el backend), activo, secreto oculto con mostrar/copiar/regenerar (con confirmación) y "Enviar evento de prueba" con el resultado.
- **Últimos avisos:** entregas con estado (en cola, reintentando, entregada, falló), intentos, respuesta HTTP o error y próximo intento.

El dashboard, Demanda y Documentos toman la fecha del token `RELOJ` (`core/reloj.ts`), que los tests reemplazan.

## Privacidad, Términos y 404 (KAN-247)

`features/legal/`: `/privacidad` y `/terminos` son componentes estáticos marcados "Borrador para la demo" (no revisados legalmente), con el contenido de `docs/negocio/INCORPORACION-DE-PROVEEDORES.md` ("Seguridad de sus datos"): los datos del distribuidor son suyos, agregados anónimos en la analítica, la tarjeta nunca pasa por Cotizapp y la Ley 21.719. No fijan cifras que el equipo no decidió (la comisión va en el contrato). Se enlazan desde el pie, y `/registro` y `/vender` dicen que al enviar se aceptan. La ruta comodín (`**`) muestra `NoEncontradaComponent` ("No encontramos esta página", con la URL pedida y enlaces al inicio y al catálogo) en vez de redirigir a la portada sin avisar.

## Tests

`pnpm test` corre Karma en ChromeHeadless. Sin Chrome instalado sirve Edge: `CHROME_BIN="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" pnpm test`.

Jasmine corre los `it` en **orden aleatorio**. Por eso un `afterEach` solo puede usar lo que asigna un `beforeEach`, o lo que asignan **todos** los `it` de su `describe`. Cuando el `HttpTestingController` (`ctrl`) se asigna en un `montar()`, las pruebas de funciones puras (textos, cálculos) que no montan el componente van en un `describe` propio, sin ese `afterEach(() => ctrl.verify())`. Así se corrigió una prueba de `documentos.spec.ts` que fallaba en CI cuando la sorteaban primera ([entrada](../../docs/cambios/2026-12-12-test-documentos-intermitente.md)). Para reproducir un orden, se corre con un `--karma-config` propio que fije `client.jasmine.seed`.

## Dónde va cada cosa

- Tipos/DTOs compartidos con el backend → idealmente reutilizar
  `@cotizapp/domain` (TypeScript puro, sin dependencias de servidor).
- Autenticación/rol activo → `core/state/session.state.ts` + guards en `core/`.
- Nada de lógica de negocio del backend acá — eso vive en `apps/backend` +
  `packages/application`.
