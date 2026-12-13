# La tienda pasa a la portada, con una franja de bienvenida y la explicación en /como-funciona

**Fecha:** 2026-12-12 · **Épica:** KAN-85 (ecommerce web) · **Ticket:** — (pedido de Samuel, aprobado)

## Qué se pidió

Esa misma mañana `/` se había convertido en una bienvenida y la tienda en
`/tienda` (ver [UX de la tienda del comprador](2026-12-12-ux-tienda-del-comprador.md)).
Samuel pidió que quien entra vea la tienda de inmediato, sin perder la
explicación de qué es Cotizapp.

## Qué cambió

### 1. `/` es la tienda; `/tienda` redirige

| Ruta | Antes | Ahora |
|---|---|---|
| `/` | Bienvenida (`features/inicio/`) | **Tienda** (`features/tienda/`): panel de categorías, carruseles y catálogo, con la franja de bienvenida arriba |
| `/tienda` | Tienda | **Redirige a `/`** (`redirectTo`, conserva los query params: `/tienda?utm=x` → `/?utm=x`) |
| `/como-funciona` | — | La bienvenida de antes, **tal cual** (`features/como-funciona/`, antes `features/inicio/`) |

**Se eligió redirigir y no renderizar la tienda en dos rutas** porque:
- los enlaces guardados a `/tienda` siguen funcionando;
- queda una sola URL por pantalla, así que "Tienda" se marca bien en la barra
  y no hay contenido duplicado.

**Más cambios de rutas:**
- **El logo** lleva siempre a `/`. Antes iba a `/tienda` para el comprador y
  a `/` para los demás; esa distinción ya no hace falta.
- **El ingreso del comprador** sigue terminando en `/`, que ahora es la
  tienda. `/ingresar` y `/registro` no cambiaron: su destino por defecto ya
  era `/`, y el distribuidor sigue yendo a su panel.
- **Enlaces internos:**
  - "Ir a la tienda" del carro lateral vacío apunta a `/`.
  - "Ir a la tienda" y "Ver la tienda" de `/como-funciona` también.

### 2. Franja de bienvenida

`features/tienda/franja-bienvenida.component.*` reemplaza a la cinta marina
grande de la tienda ("Compara antes de comprar" con las cifras en
recuadros), que con la franja quedaba redundante.

**Qué muestra:**
- la frase "Compara el mismo producto entre {N} distribuidores y paga todo en
  un solo carro.";
- las cifras en línea: "3 distribuidores · 14 productos", de
  `GET /catalogo/resumen`;
- el botón "¿Cómo funciona?", que lleva a `/como-funciona`;
- una × para cerrarla.

**Tamaño:** mide 64 px de alto en escritorio. Bajo 900 px apila: la frase
arriba con la × a su derecha, y las cifras y el botón abajo. Bajo 420 px el
botón usa todo el ancho. Va dentro de la página, debajo de la cabecera, así
que no tapa el buscador.

**Cerrarla se recuerda:**
- se guarda en `localStorage` (`cotizapp.ecommerce.franjaBienvenidaCerrada`);
- sin `localStorage`, se cierra solo en esa visita;
- al cerrarla, el foco pasa al `<h1>` de la página para no quedar en el
  `<body>`.

**Quién la ve:**
- **No la ve un comprador con sesión:** ya conoce Cotizapp. En su lugar ve el
  saludo "Hola, {nombre}. ¿Qué compras hoy?" como título.
- **Sí la ven** las visitas y los distribuidores: no compran, pero pueden
  mirar la tienda.

**Accesibilidad:**
- `<section role="region" aria-label="Bienvenida a Cotizapp">`;
- la × tiene `aria-label="Cerrar la bienvenida"` y mide 44 × 44 px;
- el foco visible es menta sobre el fondo marino.

**El `<h1>` de la tienda:**
- comprador con sesión: el saludo, visible;
- los demás: "Tienda Cotizapp: compara precios de distribuidores de
  alimentos", oculto a la vista.

### 3. La explicación completa sigue en `/como-funciona`

El contenido de la bienvenida pasa sin cambios a `/como-funciona`:
- el recuadro grande con las cifras;
- "Cómo funciona" en 3 pasos;
- "Para compradores" y "Para distribuidores";
- "Mayor diferencia de precio hoy".

Solo cambian el nombre de la carpeta y del componente
(`ComoFuncionaComponent`) y el destino de los botones de la tienda.

**Se enlaza desde:**
- la franja ("¿Cómo funciona?");
- la barra de secciones de la cabecera;
- el pie de página.

### 4. Cabecera y pie

**Barra de secciones:** queda Tienda (`/`), Catálogo, Donde más ahorras,
Cómo funciona y, sin sesión, "¿Eres distribuidor? Vende en Cotizapp".
- **Antes** eran Inicio (`/`) y Tienda (`/tienda`). Con la tienda en la
  portada habrían sido dos entradas a lo mismo, así que queda solo "Tienda".
- **"Tienda" se marca** solo en `/`, aunque la URL traiga query params
  (`IsActiveMatchOptions` con `queryParams: "ignored"`). Con `exact: true` no
  se marcaba en `/?utm=…`.

**Pie de página:** Tienda (`/`), Catálogo, Cómo funciona, Vender en
Cotizapp, Términos y Privacidad.

Lo que no se tocó y sigue funcionando: el carro lateral, el badge del carro,
el badge de "Mi panel" y el aviso de nueva orden del distribuidor
(`AvisoNuevaVentaComponent`). Se revisaron en las pruebas de la cabecera y en
el navegador.

## Pruebas

- `pnpm lint` y `pnpm check-types` en verde.
- **Ecommerce:** 324 pruebas en verde con Karma; antes eran 315.
  - **Nuevas en `tienda.spec.ts`:**
    - la franja muestra la frase, las cifras, el enlace y la ×, con `role` y
      `aria-label`, y ya no está la cinta;
    - la × la cierra, lo guarda en `localStorage` y lleva el foco al `<h1>`;
    - cerrada antes, no vuelve a aparecer;
    - el comprador con sesión no la ve y ve su saludo;
    - el distribuidor sí la ve;
    - con las rutas reales: `/` es la tienda, `/tienda?utm=correo` termina en
      `/?utm=correo` y `/como-funciona` es la explicación.
  - **Actualizadas:**
    - `app.component.spec.ts`: secciones con sus enlaces, logo siempre a
      `/`, y "Tienda" activa con query params;
    - `como-funciona.spec.ts`, antes `inicio.spec.ts`: los botones van a
      `/`;
    - `legal.spec.ts`: el pie.
  - **Una prueba intermitente:** "Documentos del proveedor … textos y
    cálculos" falló una vez y pasó en las tres corridas siguientes. No
    depende de este cambio.
- **Build de producción** del ecommerce sin errores ni advertencias.
- **Navegador real:** Chrome headless contra un backend local en `:8123`,
  con una base propia (`cotizapp_portada`) migrada y sembrada, y el
  ecommerce en `:4321`. Se comprobó:
  - `/tienda?utm=correo` termina en `/?utm=correo`;
  - la franja mide 64 px;
  - la × la oculta, deja el foco en el `<h1>` y sigue oculta al recargar;
  - "¿Cómo funciona?" abre `/como-funciona` y marca "Cómo funciona" en la
    barra;
  - el ingreso de `compras@elfogon.test` termina en `/` sin franja y con el
    saludo;
  - el carro lateral se abre con el badge "3".
  - Las capturas en 360, 768 y 1920 px no muestran desborde horizontal.

## Archivos

- **Ecommerce:**
  - `src/app/app.routes.ts`;
  - `src/app/app.component.{html,ts,spec.ts}`;
  - `src/app/features/tienda/tienda.component.{html,ts,css}`;
  - `src/app/features/tienda/franja-bienvenida.component.{ts,css}` (nuevo);
  - `src/app/features/tienda/tienda.spec.ts`;
  - `src/app/features/como-funciona/como-funciona.component.{ts,html,css}` y
    `como-funciona.spec.ts`, que vienen de `features/inicio/inicio.*`;
  - `src/app/features/carro/carro-drawer-contenido.component.html`;
  - `src/app/features/legal/legal.spec.ts`.
- **README:** `apps/ecommerce/README.md` y
  `apps/ecommerce/src/app/features/README.md`.
- **Bitácora:** esta entrada y su fila en `docs/cambios/README.md`.
