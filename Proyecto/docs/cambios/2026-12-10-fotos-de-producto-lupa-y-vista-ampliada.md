# Fotos que llenan el recuadro, lupa y vista ampliada en la ficha

**Fecha:** 2026-12-10 · **Épica:** KAN-85 (ecommerce web) · **Ticket:** —

Para la demo del 12-12 los productos tienen fotos reales (las de Open Food
Facts, todas de 1200 × 1200 px). Se veían chicas: cada foto iba con
`object-fit: contain` y un margen interno dentro de su recuadro, así que
quedaba un marco gris alrededor. Además, en la ficha no había forma de ver el
detalle de la etiqueta.

## Qué cambió

- **La foto llena su recuadro, sin margen ni marco interno, con las esquinas
  del recuadro** (`object-fit: cover` centrado). Aplica en:
  - las tarjetas del catálogo y de cada categoría;
  - la búsqueda (el recuadro ahora tiene radio 14, como el del catálogo);
  - la miniatura del carro;
  - la ficha del producto.

  La imagen va con `position: absolute; inset: 0` dentro de un recuadro
  `position: relative`. Dentro de un grid con `aspect-ratio`, `height: 100%`
  no se resuelve y la foto se desbordaba y quedaba recortada por el
  `overflow: hidden`. Cuando no hay foto, el texto o el ícono del recuadro
  queda igual que antes.
- **Las tarjetas del catálogo pasan de 4:3 a cuadradas.** Con un recuadro de
  4:3, `cover` cortaba la tapa y la base de los envases altos: Coca-Cola, el
  aceite Belmont, el Olave, la crema Soprole y el queso Gouda. Se compararon
  tres opciones, con capturas en `cotizapp-preview/capturas-web/`:
  - **A.** 4:3 con `cover`: corta los envases altos.
  - **B.** 4:3 con `contain` sobre la misma foto difuminada: no corta, pero el
    producto queda más chico y con bandas borrosas a los lados.
  - **C.** Recuadro cuadrado con `cover`: las fotos son cuadradas, así que se
    ven enteras y llenan el recuadro. **Es la que quedó.**

  Volver a A es cambiar `aspect-ratio: 1` por `4 / 3` en `.imagen` de
  `catalogo.component.css`.
- **Lupa en la ficha.** Al mover el mouse sobre la foto, la zona bajo el
  cursor se ve ampliada 2,25 veces dentro del mismo recuadro: un `scale` con
  `transform-origin` en el punto del cursor.
  - Solo funciona con un mouse: exige `(hover: hover) and (pointer: fine)` y
    `pointerType === "mouse"`.
  - Se apaga con `prefers-reduced-motion: reduce`.
  - Bajo la foto aparece una pista que cambia según el dispositivo: "Pasa el
    mouse…" o "Toca la foto para verla en grande".
- **Vista ampliada (lightbox).** Al hacer clic o tocar la foto se abre un
  `<dialog>` modal (`showModal()`, `aria-modal="true"`) con la foto grande
  sobre fondo marino oscuro, el nombre del producto y su atribución.
  - Se cierra con la X (48 px), con Escape o con un clic fuera de la foto.
  - El foco va a la X al abrir y queda atrapado mientras está abierta: Tab y
    Shift+Tab dan la vuelta entre la X y los enlaces de la atribución.
  - Al cerrar, el foco vuelve a la foto.
  - La atribución (`app-atribucion-imagen`) se sigue viendo bajo la foto en
    la ficha.
- **Dos desbordes horizontales en celulares**, que ya existían y salieron al
  revisar a 390 px. Un elemento con `position: absolute` dentro de un
  contenedor con scroll horizontal sin posicionar se sale del scroll y
  ensancha la página. Se corrigió con `position: relative` en el contenedor:
  - En el catálogo, los radios ocultos de las fichas de categoría
    (`fieldset:first-of-type` en la vista angosta) ensanchaban la página a
    1832 px.
  - En la ficha y en la tabla del catálogo, el texto `.visualmente-oculto`
    ("Acción") de la tabla la ensanchaba a 482 px.

Sin librerías nuevas: solo Angular y CSS, con los tokens Laguna de
`styles.css`.

## Atribución correcta de las fotos

Samuel confirmó la opción C de las tarjetas.

Bajo cada foto, `app-atribucion-imagen` atribuía a Open Food Facts también
fotos de otros sitios. Con las fotos de la demo quedaba "Foto: Open Food Facts
(Jumbo.cl) · Imagen referencial, solo demo", y eso es falso. La causa estaba
en los datos: el script `fotos:off` dejaba `fuente: "Open Food Facts"` y la
URL de CC BY-SA en todas las fotos. El agente backend corrigió el script en
origen, y desde ahora la atribución trae:

| Campo | Qué trae |
|---|---|
| `fuente` | La fuente real: "Open Food Facts", "Jumbo.cl" o "Unsplash". |
| `licencia` | La licencia real: "CC BY-SA 3.0", "Imagen referencial, solo demo" o "Licencia Unsplash". |
| `licenciaUrl` | Solo en las CC BY-SA. |

El componente muestra esos datos tal cual, sin ninguna fuente escrita en el
código: "Foto: <fuente> (<autor>) · <licencia>".

- **La fuente** enlaza a `urlFuente` si viene.
- **El autor** va entre paréntesis solo si viene y es distinto de la fuente.
  Con Jumbo.cl el autor es el mismo sitio y no se repite; con Unsplash queda
  "Foto: Unsplash (John Vid) · Licencia Unsplash".
- **La licencia** enlaza solo si hay `licenciaUrl`: "Foto: Open Food Facts
  (autor) · CC BY-SA 3.0" lleva los dos enlaces, y "Foto: Jumbo.cl · Imagen
  referencial, solo demo" solo el de la fuente.
- **La vista ampliada** usa el mismo componente, así que muestra lo mismo.
- **El admin-site** no muestra atribución, así que no cambió.

## La ficha no muestra atribución salvo cuando la licencia la exige

A pedido de Samuel, bajo la foto de la ficha y en la vista ampliada ya no van
dos líneas:

- **La atribución,** por ejemplo "Foto: Unsplash (John Vid) · Licencia
  Unsplash". El componente `app-atribucion-imagen` se mantiene, pero solo se
  muestra cuando la licencia la exige, es decir, cuando la atribución trae
  `licenciaUrl` (las CC BY-SA de Open Food Facts). Así, si vuelven fotos de
  Open Food Facts, se cumple su licencia. Las fotos actuales de Jumbo.cl y
  Unsplash no traen `licenciaUrl` y no muestran nada, ni en la ficha ni en la
  vista ampliada; esta queda solo con el nombre del producto.
- **"La imagen es de referencia. El envase puede variar según el
  distribuidor."** Se quitó del todo, con su regla `figcaption` de
  `producto.component.css`, que había quedado sin uso.

Bajo la foto solo queda la pista de la lupa ("Pasa el mouse…" con mouse,
"Toca la foto…" en pantallas táctiles), sin espacio vacío debajo.

## Archivos

- `apps/ecommerce/src/app/features/producto/foto-producto.component.{ts,html,css}`:
  componente nuevo con la foto, la lupa y la vista ampliada.
- `apps/ecommerce/src/app/features/producto/producto.component.{ts,html,css}`:
  usa `app-foto-producto` y corrige el desborde de la tabla.
- `apps/ecommerce/src/app/features/catalogo/catalogo.component.css`: recuadro
  cuadrado con cover y los dos desbordes.
- `apps/ecommerce/src/app/features/catalogo/busqueda.component.css`.
- `apps/ecommerce/src/app/features/carro/carro.component.css`.
- Tests:
  - `apps/ecommerce/src/app/features/producto/foto-producto.spec.ts`
    (nuevo): la lupa con mouse, sin mouse y con movimiento reducido; abrir la
    vista ampliada; cerrarla con Escape, con la X y con un clic fuera; que el
    foco vuelva; y la trampa de foco;
  - `producto.spec.ts`: la foto abre la vista ampliada y la atribución sigue
    en la ficha.
- `apps/ecommerce/README.md`, sección "Ficha de producto".
- Atribución:
  - `apps/ecommerce/src/app/shared/atribucion-imagen/atribucion-imagen.component.ts`;
  - su spec, `atribucion-imagen.component.spec.ts`: Open Food Facts con
    CC BY-SA, Jumbo.cl, Unsplash, sin `urlFuente` y sin atribución.
- La ficha sin atribución:
  - `apps/ecommerce/src/app/shared/atribucion-imagen/atribucion-imagen.component.ts`
    y su spec: se ve con `licenciaUrl`; Jumbo.cl, Unsplash y sin atribución
    no se ven;
  - `apps/ecommerce/src/app/features/producto/producto.component.{html,css}`:
    sin la línea "La imagen es de referencia" ni su estilo;
  - `producto.spec.ts` y `foto-producto.spec.ts`: la foto referencial no
    muestra atribución en la ficha ni en la vista ampliada, y la CC BY-SA sí.
