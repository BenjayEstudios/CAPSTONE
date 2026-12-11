# Indicador de carga con el isotipo en el ecommerce y el admin-site

**Fecha:** 2026-12-11 · **Épicas:** KAN-85 (ecommerce), KAN-86 (admin-site) · **Ticket:** KAN-260

## Qué cambió

Las dos apps web esperan con el isotipo de Cotizapp en vez de un texto
"Cargando…" suelto. Samuel eligió la opción 3, **"La C que gira"**, del
artifact "Loadings de Cotizapp":

- las tres líneas de velocidad y las dos ruedas quedan quietas;
- la C gira 360° en 1,2 s (`cubic-bezier(.6, .1, .4, .9)`);
- el check late: escala de 0,85 a 1 y opacidad de 0,6 a 1.

Con `prefers-reduced-motion: reduce` no hay animación: el logo queda quieto.

**Componente.** `<app-cargando>` es standalone, con el SVG en línea, y está
igual en las dos apps:

- `apps/ecommerce/src/app/shared/cargando/cargando.component.ts`;
- `apps/admin-site/src/app/shared/ui/cargando.component.ts`.

Sus inputs:

- `tamano`: `"pagina"` (72 px, por defecto) o `"mini"` (20 px);
- `texto` opcional;
- `sobreOscuro`: la C y las ruedas en blanco.

Cuándo usar cada tamaño está en
[IDENTIDAD-VISUAL.md](../diseno/IDENTIDAD-VISUAL.md#indicador-de-carga).

**Reemplazos: 102 indicadores en 51 componentes.**

| App | Página o sección (72 px) | Mini con texto | Mini en botón o junto a un texto |
|---|---|---|---|
| ecommerce | 20 | 5 | 32 (31 botones y el conteo de "Asignarme un producto") |
| admin-site | 24 | 2 | 19 (18 botones y el "Buscando…" del selector de organización) |

- **Páginas y secciones del ecommerce:**
  - del comprador: catálogo, búsqueda ("Buscando productos…"), ficha,
    carro, checkout ("Preparando tu pago…"), resultado del pago ("Revisando
    tu pago…"), mis pedidos y detalle del pedido;
  - las 10 pestañas del panel del proveedor;
  - el contador de la portada, sobre el panel petróleo.
- **Mini con texto en el ecommerce:**
  - "Categorías" y "Mayor diferencia" de la portada;
  - el historial y la comparación de "Mis productos";
  - los envíos de una liquidación.
- **Admin-site:**
  - "Validando sesión...", que cubre toda la pantalla al abrir;
  - el dashboard y el de catálogo, con sus paneles de tráfico e indicadores;
  - todos los listados, con sus paneles de detalle;
  - la búsqueda de reembolsos;
  - el mini con texto en los documentos de una orden y en la vista previa
    del horario de las tareas programadas.
- **Botones en espera:** ingresar, registrarse, pagar, "Te llevamos a la
  pasarela de pago…", guardar, importar, simular, aplicar, enviar, generar y
  emitir.
  - El texto del botón no cambia: el mini va al lado.
  - En `btn-primary` y `btn-comprar` va en blanco (`sobreOscuro`).
  - En el botón "avanzar" de Órdenes de venta el color sigue la clase
    dinámica del botón.

**Lo que no se tocó:**

- el atenuado de una lista que se recarga con datos visibles (`.atenuado`,
  `.tabla-wrap.cargando`, `aria-busy`);
- los textos de error y los estados vacíos;
- los flujos, la sesión, los guards y los proveedores.

## Decisiones

- **Centro del giro en (162, 94.5).** Es el centro exacto del arco exterior
  de la C, calculado desde el path. El arco interior tiene su centro en
  (166, 97), así que ningún punto deja quietos los dos bordes. Girar sobre el
  exterior mantiene fijo el contorno, que es lo que el ojo sigue; el hueco
  se mueve menos de 5 unidades. Se revisó en el navegador con un círculo guía
  y la animación congelada cada 100 ms: el borde exterior no se sale del
  círculo. El SVG lleva `overflow: visible`, porque al girar la C pasa unas
  7 unidades por la derecha del viewBox.
- **El mini sin texto es decorativo** (`aria-hidden`, sin `role="status"`).
  Va dentro de botones cuya etiqueta ya cambia ("Guardando…"), y una región
  de estado dentro de un botón se anunciaría dos veces. Con texto sí es
  `role="status"`.
- **El mini va sin líneas de velocidad,** por la regla del logo bajo 64 px.
- **Check en aqua en el mini sobre oscuro.** Sobre un botón turquesa
  `#138a80`, el check turquesa claro `#1FA6A0` no se distingue, así que en ese
  caso va en aqua `#9BE7DB`. En el tamaño página sobre petróleo se mantiene
  `#1FA6A0`, como en `isotipo-blanco.svg`.
- **La portada lo alinea a la izquierda.** Centrado, en un teléfono caía
  sobre el sol crema del panel y la C blanca se perdía
  (`.propuesta app-cargando` en `inicio.component.css`).
- **Dos copias del componente.** Las apps no comparten un paquete de UI: ya
  duplican los tokens de `styles.css` y los archivos del logo. Cada copia
  dice dónde está la otra.

## Cómo se probó

- `pnpm lint` y `pnpm check-types` en verde.
- Tests:
  - `pnpm --filter=@cotizapp/ecommerce test`: 198 de 198;
  - `pnpm --filter=@cotizapp/admin-site test`: 208 de 208;
  - cada app suma un spec del componente, con 5 casos.
- Builds de producción de las dos apps, sin errores.
- En el navegador:
  - backend local con una base propia, recién migrada y con el seed;
  - un proxy local con retardo de 15 a 90 s, para ver cada carga;
  - pantallas revisadas: catálogo, ficha, portada, login (botón en espera),
    admin ("Validando sesión...", dashboard y Órdenes) y teléfono a 375 px;
  - capturas y GIF en `cotizapp-demo/loading/`, fuera del repo.

## Archivos

- `apps/ecommerce/src/app/shared/cargando/cargando.component.ts` y su spec
  (nuevos).
- `apps/admin-site/src/app/shared/ui/cargando.component.ts` y su spec
  (nuevos).
- Plantillas y `imports` de los 51 componentes tocados en
  `apps/ecommerce/src/app/features/` y `apps/admin-site/src/app/`.
- CSS:
  - `inicio.component.css`: alineación en la portada, y se quitó
    `.propuesta .cargando`, que ya no se usaba;
  - `tareas-programadas.component.css`: se quitó `.estado-chico`, que ya no
    se usaba.
- `apps/ecommerce/README.md`, `apps/admin-site/README.md`, sus
  `shared/README.md`, `docs/diseno/IDENTIDAD-VISUAL.md` y
  `docs/diseno/README.md`.
