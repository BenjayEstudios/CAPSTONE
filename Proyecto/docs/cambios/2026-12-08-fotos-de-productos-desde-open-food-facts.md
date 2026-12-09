# Fotos de productos desde Open Food Facts

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** KAN-222

**Qué cambió**

- Script nuevo `pnpm --filter @cotizapp/infrastructure fotos:off`
  (`packages/infrastructure/scripts/fotos-off/`): para cada producto sin
  foto busca en Open Food Facts por EAN y, si no, por nombre; elige la foto
  frontal de al menos 1200 px de ancho (`ANCHO_MINIMO_IMAGEN`, el mismo
  mínimo del backend) y arma su atribución CC BY-SA.
- Tres modos: `--prueba` (default: solo consulta metadatos de OFF, no
  descarga ni sube nada), `--descargar` (fotos a `fotos-off-revision/` y
  `revision.csv` con producto, candidato, URL, licencia y atribución) y
  `--aplicar` (sube por la API solo las filas con `aprobada = si`, sin pisar
  productos que ya tengan foto, y deja `aplicadas.csv`).
- Usa la API, no la base: login de admin por variables de entorno
  (`COTIZAPP_EMAIL`/`COTIZAPP_CLAVE` + `COTIZAPP_CODIGO_MFA`, o
  `COTIZAPP_TOKEN`), `GET /productos`, `POST /productos/:id/imagenes/archivo`
  y `PUT /productos/:id/imagenes`. Así sirve igual contra local o contra QA
  desde cualquier máquina, y el backend valida tipo, tamaño y ancho.
- User-Agent genérico (`Cotizapp-FotosProductos/1.0 (proyecto academico)`) y
  límite de tasa más lento que el de OFF (1 producto/s, 1 búsqueda cada 7 s,
  1 descarga/s); se detiene ante un `429`.
- `fotos-off-revision/` queda en `.gitignore`.
- Guía: [docs/desarrollo/FOTOS-DE-PRODUCTOS.md](../desarrollo/FOTOS-DE-PRODUCTOS.md).

**Por qué**: el catálogo de QA y de la demo no tiene fotos, y cargarlas a mano
es lento. La revisión humana es obligatoria porque la búsqueda por nombre
puede traer otro producto, y la atribución porque las imágenes de OFF son
CC BY-SA 3.0.

**Licencia — pendiente**: la atribución queda en el CSV y en
`aplicadas.csv`, pero hoy no se ve en la ficha: `producto.imagenes` no tiene
campo para guardarla. Falta (catálogo, KAN-85) un campo `atribucion`
opcional en la imagen del producto y mostrarlo bajo la foto, o una página de
créditos. Hasta entonces no aplicar fotos de OFF en un ambiente abierto.

**Verificación**: `scripts/fotos-off/fotos-off.test.ts` (11 tests, `fetch`
simulado, sin red ni MySQL): carpeta de imágenes de OFF, elección de la foto
y del original si el recorte es chico, rechazo bajo 1200 px, atribución,
límite de tasa, User-Agent, CSV, y el flujo completo `--prueba` →
`--descargar` → aprobar una fila → `--aplicar` (solo sube la aprobada y no
vuelve a subirla). No se corrió contra Open Food Facts real.

**Toca**: `packages/infrastructure/scripts/` (nuevo, con su
`tsconfig.json`), `packages/infrastructure/package.json` (`fotos:off` y
`check-types` de `scripts/`), `packages/infrastructure/README.md`,
`.gitignore`, `docs/desarrollo/FOTOS-DE-PRODUCTOS.md` y
`docs/desarrollo/README.md`.
