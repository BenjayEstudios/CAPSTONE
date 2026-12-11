# Inventario: buscar un producto por nombre si no tiene EAN

**Fecha:** 2026-12-11 · **Épica:** KAN-85 (ecommerce web) · **Ticket:** KAN-251 ·
**Rama:** `dev-benjaycosas`

## Antes

En el inventario (KAN-230, [entrada](2026-12-10-modulo-de-inventario.md)) el
primer movimiento de un producto exigía escanearlo. Un producto sin EAN en el
catálogo maestro no se podía agregar. En QA solo 3 productos tienen EAN, y en
la base local ninguno. Es el paso 5 de la demo del 12-12: sin lector o sin
EAN, no había plan B.

## Qué cambió

- **"Buscar por nombre"** junto al campo de escaneo (`inventario.component`).
  Abre un buscador por nombre o SKU sobre las **ofertas propias**
  (`GET /ofertas?q=`, hasta 8 resultados, `MAX_RESULTADOS_NOMBRE`).
- **Al elegir un resultado** se carga el producto igual que con el lector
  (`seleccionar()`):
  - si ya está en el inventario, se usa esa fila, con su stock real;
  - si no, se arma con `filaDesdeOferta()`: sin stock (`cajas: null`, igual
    que el lector para un producto nuevo) y con el cupo de la oferta. La API
    revalida el producto al registrar.
- **El foco vuelve al lector** después de elegir, registrar o cerrar el
  buscador ("Volver al lector").
- **El `HostListener` de dígitos** (`alTeclear`) ya ignoraba los campos, así
  que no le roba el foco al buscador.
- **Si un lector escribe en el buscador** un código de 8 a 14 dígitos, se
  cierra el buscador y el código va al escaneo normal.
- **Sin resultados**, explica que solo aparecen los productos que ya ofrece y
  que otros se asignan en "Mis productos". Un error de red se avisa en el
  buscador.

Se buscó en las ofertas y no en un endpoint nuevo de inventario, como pide el
ticket, para no tocar la API antes de la demo. Un producto que el proveedor no
ofrece tampoco tiene cupo que igualar.

## Pruebas

- `features/proveedor/inventario.spec.ts`, bloque KAN-251 (5 casos):
  - registra una entrada de un producto sin EAN elegido por nombre
    (`{ productoId: 8, tipo: "entrada", cantidad: 10 }`), el foco vuelve al
    lector y después un escaneo funciona igual;
  - un producto que ya está en el inventario usa su fila;
  - los dígitos tecleados en el buscador no mueven el foco;
  - un código leído dentro del buscador va al escaneo;
  - sin resultados, error y cerrar.
- En el navegador, con la API real y Los Andes (base local, sin EAN y con el
  inventario vacío):
  - "Buscar por nombre" → "arroz" → "Arroz grado 1 grano largo": aparece
    "EAN sin código · No está en tu inventario · cupo 30" y el foco vuelve al
    lector;
  - entrada de 5 cajas: "registrada: +5 cajas, quedan 5", con la fila en la
    tabla y el movimiento en el historial;
  - un código tecleado con Enter en el lector sigue dando el aviso de
    siempre.
  - Después se borraron de la base local el movimiento, la fila de stock y su
    `auditoria_log`, para dejarla como estaba.
- Suite completa del ecommerce: 239 pruebas en verde dos veces seguidas;
  `ng lint` y `tsc --noEmit` sin errores.

## Archivos

- `apps/ecommerce/src/app/features/proveedor/inventario.component.{ts,html,css}`.
- `apps/ecommerce/src/app/features/proveedor/inventario.spec.ts`: bloque KAN-251.
- `apps/ecommerce/README.md`: sección Inventario.
