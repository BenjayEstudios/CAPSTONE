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

**Licencia**: la atribución CC BY-SA se guarda con cada foto y se ve bajo la
foto en la ficha del ecommerce y de la app (ver la actualización de abajo).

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

## Actualización (2026-12-08): atribución CC BY-SA visible

**Qué cambió**

- `packages/domain`: nuevo `atribucionImagenSchema`, con `fuente` y
  `licencia` obligatorias y `autor`, `licenciaUrl` y `urlFuente` opcionales
  (URL solo http/https). Se agrega como campo opcional `atribucion` en
  `imagenProductoInputSchema`, en `ProductoImagen` y en
  `FichaCatalogoDto.imagenAtribucion`.
- **`PUT /productos/:id/imagenes`** acepta `atribucion` de forma aditiva:
  - sin el campo, se conserva la que tenía la misma URL (el admin-site no la
    conoce);
  - `null` la quita.
  - Se guarda en el JSON `producto.imagenes` (claves snake_case,
    `packages/infrastructure/src/repositories/atribucion-imagen.ts`), **sin
    migración**: la columna ya era JSON.
- `GET /catalogo/productos/:id` entrega `imagenAtribucion` de la imagen
  principal (`null` si es propia).
- `fotos:off --aplicar` manda la atribución (fuente Open Food Facts, autor,
  licencia, enlace a la licencia y página del producto en OFF).
- **Ecommerce:** componente nuevo `shared/atribucion-imagen`, un texto chico
  bajo la foto de la ficha con enlaces. **Mobile:** widget nuevo
  `AtribucionFoto` bajo la foto de la ficha; al tocarlo abre el origen. Los
  dos son componentes aparte, con cambios mínimos en las fichas.
- Documentación: `docs/desarrollo/FOTOS-DE-PRODUCTOS.md`,
  `apps/backend/README.md`, `apps/mobile/API_CONTRACT.md`, nota de
  `producto.imagenes` en `DataBase/dbDiagram.sql` y en el schema de Drizzle.
  Ya no corre la advertencia de "no aplicar en un ambiente abierto".

**Tests**

- Dominio: `packages/domain/test/atribucion-imagen.test.ts`.
- Caso de uso: `reemplazar-imagenes-atribucion.test.ts`; conserva, quita y
  rechaza.
- Infraestructura: `test/atribucion-imagen.test.ts`; ida y vuelta del JSON,
  y contra MySQL en una transacción revertida, la ficha del catálogo trae la
  atribución.
- Ruta: `src/routes/productos/imagenes-atribucion.test.ts`, de PUT a la
  ficha pública, con aditividad y 400 por URL `javascript:`.
- Angular: `atribucion-imagen.component.spec.ts`.
- Flutter: `test/features/catalogo/atribucion_foto_test.dart`.
- Script: lo que manda `--aplicar` pasa `reemplazarImagenesSchema`.
