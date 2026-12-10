# Fotos de productos desde Open Food Facts

Script `fotos:off` de `packages/infrastructure` (KAN-222). Busca en
[Open Food Facts](https://world.openfoodfacts.org) (OFF) una foto para cada
producto del catálogo que no tiene ninguna, la deja en una carpeta para que
**una persona la revise**, y sube solo las aprobadas por la API de Cotizapp.

Código: `packages/infrastructure/scripts/fotos-off/` (`cli.ts` el flujo,
`open-food-facts.ts` la búsqueda y la elección, `api-cotizapp.ts` el cliente
de la API, `fotos-off.test.ts` los tests).

## Flujo

```bash
cd Proyecto
export COTIZAPP_API_URL=http://localhost:8000          # QA: https://cotizapp.duckdns.org/api
export COTIZAPP_EMAIL=... COTIZAPP_CLAVE=...           # usuario interno, ver abajo
export COTIZAPP_CODIGO_MFA=123456                      # código actual de la app 2FA, si el usuario lo tiene

# 1. Prueba (es el default): consulta OFF y muestra qué foto tomaría para cada
#    producto. No descarga fotos, no escribe archivos y no sube nada.
pnpm --filter @cotizapp/infrastructure fotos:off --limite 5

# 2. Descarga las fotos a la carpeta de revisión y escribe revision.csv.
pnpm --filter @cotizapp/infrastructure fotos:off --descargar

# 3. Una persona abre cada foto de fotos-off-revision/ y escribe "si" en la
#    columna "aprobada" de revision.csv (LibreOffice/Excel; guardar como CSV).

# 4. Sube SOLO las aprobadas.
pnpm --filter @cotizapp/infrastructure fotos:off --aplicar
```

La carpeta queda donde se corre el comando (`fotos-off-revision/`, ignorada
por git); otra con `--carpeta <dir>`. `--limite <n>` acota cuántos productos
procesa. `--descargar` no pisa un `revision.csv` existente (puede tener
aprobaciones): hay que moverlo o usar otra carpeta.

Como el código de 2FA vence a los 30 segundos, también se puede usar el JWT de
una sesión del admin-site en `COTIZAPP_TOKEN` en vez de email, clave y código.
Los datos de acceso solo se leen de variables de entorno; no se guardan.

## Credenciales

El usuario necesita `cargar_imagenes` en `total` (rol administrador o editor
de catálogo, ver [CUENTAS-DE-PRUEBA.md](CUENTAS-DE-PRUEBA.md)): es el mismo
permiso que piden `POST /productos/:id/imagenes/archivo` y
`PUT /productos/:id/imagenes`. El script entra por `POST /auth/admin/login`
y, si el usuario tiene 2FA, `POST /auth/admin/mfa` con `COTIZAPP_CODIGO_MFA`.
Un usuario que todavía no enrola el 2FA tiene que hacerlo antes en el
admin-site.

## Cómo elige la foto

1. Productos: `GET /productos` paginado, los que tienen `nImagenes = 0` y no
   están archivados.
2. Si el producto tiene EAN, lo busca por código de barras
   (`/api/v2/product/<ean>`). Si no está en OFF o no tiene una foto que sirva,
   busca por nombre (y marca, si el nombre no la trae) y toma el primer
   resultado con foto apta. **Los encontrados por nombre hay que mirarlos con
   más cuidado**: la columna `busqueda` dice `nombre` y la consola lo avisa.
3. Foto: el recorte frontal (`front_es`, después el idioma del producto,
   `front_en` y cualquier otro `front_*`) en tamaño completo. Si el recorte
   mide menos de 1200 px de ancho (el mínimo que acepta Cotizapp,
   `ANCHO_MINIMO_IMAGEN`), prueba con la foto original de la que salió. Si
   ninguna llega a 1200 px, el producto queda sin candidato y `motivo` dice
   por qué.
4. `--descargar` comprueba que lo bajado sea JPG o PNG. Al subir, el backend
   vuelve a validar el tipo real y el ancho.
5. `--aplicar` vuelve a leer el producto antes de subir: si ya tiene foto (la
   subió alguien entretanto o se corrió dos veces) no la toca. La foto queda
   como principal, con el nombre del producto como texto alternativo y su
   **atribución** (ver Licencia).

## El CSV de revisión

`revision.csv` (UTF-8, separado por comas) trae una fila por producto sin
foto: `producto_id`, `sku`, `ean`, `nombre`, `busqueda` (`codigo`, `nombre` o
vacío), `off_codigo`, `off_nombre`, `imagen_url`, `ancho`, `alto`,
`archivo` (en la carpeta de revisión), `fuente`, `licencia`, `autor`,
`atribucion`, `pagina_off`, `motivo` (si no hubo candidato o hubo error) y
`aprobada`. Las columnas se leen por nombre, así que el orden no importa.

**Fotos que no son de OFF** (desde el 2026-12-10). El mismo CSV sirve para
fotos conseguidas a mano, por ejemplo las de la demo sacadas de Jumbo.cl y
Unsplash. Cada fila lleva su propia atribución:

- `fuente`: quién publica la foto (`Jumbo.cl`, `Unsplash`). Es opcional:
  si falta, se usa "Open Food Facts" solo cuando la fila es de OFF, es decir,
  cuando trae `off_codigo` o su `pagina_off` está en `openfoodfacts.org`.
  Una fila que no es de OFF y viene sin `fuente` **no se sube**: la consola
  lo avisa (`sin fuente`).
- `licencia`: la de la fila (`Imagen referencial, solo demo`,
  `Licencia Unsplash`). "CC BY-SA 3.0" se usa solo como respaldo en filas de
  OFF. Sin licencia la fila no se sube.
- El enlace a la licencia (`licenciaUrl`) va solo si la licencia es CC BY-SA.
  En cualquier otro caso es `null` y el ecommerce no muestra enlace.
- `urlFuente` es siempre la `pagina_off` de la fila: la página del producto
  en OFF, Jumbo o Unsplash.

Solo cuentan las filas con `aprobada` = `si` (también `sí`, `s`, `x`, `yes`,
`1`) y un `archivo`. Qué revisar: que sea **el mismo producto** (marca,
formato y tamaño), que se vea bien y que no tenga datos de personas.

Cada `--aplicar` deja en `aplicadas.csv` lo que subió, con la URL en
Cotizapp y la atribución. **Ese archivo hay que guardarlo**: es el registro
de qué foto vino de dónde (ver Licencia).

## Licencia (CC BY-SA)

En OFF los datos son ODbL y las **imágenes son CC BY-SA 3.0**
(<https://creativecommons.org/licenses/by-sa/3.0/deed.es>). Usarlas obliga a:

- **Atribuir**: autor (el usuario de OFF que subió la foto, columna `autor`),
  "Open Food Facts", el enlace a la página del producto en OFF y la licencia.
  La columna `atribucion` ya trae el texto armado, por ejemplo:
  `Foto: <autor> / Open Food Facts (https://world.openfoodfacts.org/product/<ean>), CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/deed.es)`.
- **Compartir igual**: si alguien edita la foto (recorte, retoque), la
  versión editada sigue siendo CC BY-SA. El script no la modifica.

**Dónde se ve la atribución** (desde el 2026-12-08):

- **Se guarda con la foto.** `--aplicar` manda en `PUT /productos/:id/imagenes`
  el campo `atribucion`:

  ```json
  { "fuente": "Open Food Facts", "autor": "<usuario>", "licencia": "CC BY-SA 3.0",
    "licenciaUrl": "https://creativecommons.org/...", "urlFuente": "https://world.openfoodfacts.org/product/<ean>" }
  ```

  Para una fila de la demo queda, por ejemplo,
  `{ "fuente": "Jumbo.cl", "autor": "Jumbo.cl", "licencia": "Imagen referencial, solo demo", "licenciaUrl": null, "urlFuente": "https://www.jumbo.cl/.../p" }`
  (ver "Fotos que no son de OFF").

  Queda dentro del JSON `producto.imagenes`, sin migración. El dominio lo
  valida (`atribucionImagenSchema`, URL solo http/https). Si un PUT llega sin
  ese campo (el admin-site lo hace al reordenar o editar el texto
  alternativo), la atribución que ya tenía esa misma URL se conserva.
  `atribucion: null` la quita.
- **Sale en la ficha pública.** `GET /catalogo/productos/:id` la devuelve
  como `imagenAtribucion` de la imagen principal; es `null` si la foto es
  propia.
- **Ecommerce:** un texto chico bajo la foto de la ficha, "Foto: Open Food
  Facts (autor) · CC BY-SA 3.0", con enlace a la página del producto en OFF
  y a la licencia (`shared/atribucion-imagen`).
- **App móvil:** lo mismo, discreto bajo la foto de la ficha. Al tocarlo
  abre la página de origen en el navegador (`AtribucionFoto`).

Las tarjetas del listado muestran la foto en miniatura sin atribución. La
ficha, donde la foto se ve en grande, sí la lleva. Si el equipo quiere
también en las tarjetas, `imagenAtribucion` habría que agregarlo al listado
del catálogo.

`aplicadas.csv` sigue siendo el registro local de lo subido. Con esto ya se
pueden aplicar fotos de OFF en QA. Las fotos subidas **antes** de este
cambio no tienen atribución: hay que volver a registrarlas (por ejemplo,
borrar la foto en el admin-site y repetir `--aplicar` con el mismo CSV).

## Uso respetuoso de OFF

- `User-Agent: Cotizapp-FotosProductos/1.0 (proyecto academico)`: identifica
  la app sin datos personales (se cambia con `OFF_USER_AGENT`).
- Límite de tasa propio, más lento que el de OFF (100 lecturas de producto y
  10 búsquedas por minuto): 1 lectura de producto por segundo, 1 búsqueda
  cada 7 segundos y 1 descarga de foto por segundo. Si OFF responde `429`, el
  script se detiene.
- Solo descarga de `images.openfoodfacts.org`.

## Tests

`pnpm --filter @cotizapp/infrastructure test` corre
`scripts/fotos-off/fotos-off.test.ts`, con `fetch` simulado (ni OFF ni la API
reales): elección de la foto, ancho mínimo, atribución, límite de tasa,
User-Agent, que `--prueba` no descargue ni suba nada, el CSV de revisión, que
`--aplicar` suba solo las aprobadas y no pise una foto existente, y la
atribución de cada fila. Una fila de OFF queda con "Open Food Facts" y
CC BY-SA aunque no traiga `fuente`. Una de demo (Jumbo.cl, Unsplash) queda
con su fuente, su licencia y sin enlace a CC BY-SA. Una que no es de OFF y no
trae fuente no se sube.
