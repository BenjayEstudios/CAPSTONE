# apps/backend

Backend Fastify + TypeScript. Es la **capa de interfaz HTTP**: expone rutas
que llaman a los casos de uso de `@cotizapp/application`, ya conectados a sus
dependencias reales en el composition root.

## Estructura

```
src/
├── server/
│   ├── index.ts   # entrypoint: carga env, arma la app, escucha el puerto
│   └── app.ts      # buildApp(): composition root — arma repos de
│                    infrastructure, los pasa a los casos de uso de
│                    application, registra plugins y el error handler
├── routes/          # un grupo de rutas por módulo de negocio
│   ├── auth/          # login, registro, recuperacion de clave y 2FA TOTP
│   ├── cuenta/        # "Mi perfil": GET/PATCH /cuenta/perfil y POST /cuenta/contrasena (2026-12-12)
│   ├── catalogo/       # catalogo publico del comprador y comparador (KAN-145)
│   ├── ofertas/        # ofertas del proveedor (KAN-146); importar.ts: carga desde Excel (KAN-227); importar-ia.ts: lista de precios con IA (KAN-236)
│   ├── inventario/     # inventario del proveedor con lector de codigos (KAN-230)
│   ├── pedidos/        # (pendiente)
│   └── pagos/           # (pendiente)
├── plugins/          # plugins de Fastify (auth, rate-limit, etc.)
├── config/
│   └── env.ts        # validación de variables de entorno con zod
└── types/
    └── fastify.d.ts   # augmentation de FastifyInstance (decorators)
```

## Cómo correrlo

```bash
cp .env.example .env
pnpm dev            # tsx watch, puerto 3000 por defecto
pnpm test
pnpm test:coverage  # las mismas pruebas, con cobertura en coverage/ (KAN-240)
pnpm build && pnpm start
```

## Dónde va cada cosa

- **Lógica de negocio** (casos de uso) → `packages/application`, no acá.
- **Entidades/DTOs/interfaces de repositorio** → `packages/domain`, no acá.
- **Acceso a MySQL/Drizzle** → `packages/infrastructure`, no acá.
- Acá solo va: parseo de request/response, wiring de dependencias (composition
  root), middlewares/plugins HTTP, manejo de errores.

## Manejo de errores

`app.ts` registra un `setErrorHandler` centralizado que devuelve
`{ error: { code, message } }` con el status HTTP correspondiente.

## Autorizacion por permisos

`requirePermiso(...requisitos)` (`src/plugins/auth.ts`) se compone despues de
`requireAuth`. Lee el rol y el estado del usuario desde la DB en cada request
(no del JWT) y evalua la matriz `rol.permisos`. 401 si el usuario no existe o
no esta activo; 403 `FORBIDDEN` si el nivel es `ninguno`/ausente. Acepta
`"codigo"` (parcial o total) o `{ codigo, minimo: "total" }`; basta cumplir uno.

### Proveedor en revision (KAN-259)

Un proveedor con la organizacion `en_revision` puede iniciar sesion
(`POST /auth/login` y `GET /auth/me` traen `usuario.organizacion.estado`),
pero con acceso restringido:

- `requirePermiso` aplica `exigirOrganizacionOperativa` (application) con el
  estado de la organizacion leido de la DB: proveedor en revision -> 403
  `PROVEEDOR_EN_REVISION`; proveedor suspendido -> 403 `PROVEEDOR_SUSPENDIDO`
  (antes un JWT vigente seguia funcionando hasta vencer). Clientes e internos
  no cambian.
- **Lista blanca:** solo las rutas con `requirePermisoEnRevision` dejan pasar
  al proveedor en revision: `GET/POST /proveedor/documentos`,
  `GET /proveedor/documentos/:id/archivo` y `GET/PATCH /proveedor/perfil`.
  `GET /auth/me` solo usa `requireAuth`.
- `requireSesion` (despues de `requireAuth`) aplica la misma regla a las rutas
  que piden sesion sin permiso de la matriz (hoy `GET /despachos/cotizar`).
- La API de integracion (`requireTokenProveedor`) tambien responde 403
  `PROVEEDOR_EN_REVISION` al token de un proveedor en revision.
- `src/routes/proveedor-en-revision.test.ts` recorre **todas** las rutas de
  `routes/index.ts` con un usuario en revision que tiene todos los permisos
  en `total`: toda ruta con `requireAuth` fuera de la lista blanca debe
  responder `PROVEEDOR_EN_REVISION`, y toda ruta sin `requireAuth` debe estar
  clasificada como publica o con otra autenticacion. Una ruta nueva hace
  fallar la prueba hasta clasificarla.

| Ruta | Requisito |
| --- | --- |
| POST/PATCH `/productos`, POST/PATCH `/categorias` | `crear_producto` |
| GET `/productos`, GET `/productos/:id`, GET `/categorias?incluirOcultas=true` | `crear_producto` o `cargar_imagenes` en `total` |
| PUT `/productos/:id/imagenes`, POST `/productos/:id/imagenes/archivo` | `cargar_imagenes` en `total` |
| POST `/productos/publicacion` (despublicar/publicar en lote, 2026-12-12) | `crear_producto` |
| GET `/admin/pendientes` (contadores del menú del admin, 2026-12-12) | sesión de una organización `interna`; cada contador según su permiso |

`cargar_imagenes: parcial` (rol proveedor) no basta: no hay modelo de
pertenencia producto-proveedor todavia.

## Subida de imagenes de producto

Atribucion (KAN-222): cada imagen de `PUT /productos/:id/imagenes` acepta
`atribucion` opcional `{ fuente, licencia, autor?, licenciaUrl?, urlFuente? }`
(URL solo http/https) para fotos ajenas, p. ej. de Open Food Facts (CC BY-SA).
Es aditivo: sin el campo se conserva la que ya tenia la misma URL (el
admin-site no la conoce) y `null` la quita. Se guarda en el JSON
`producto.imagenes`, sin migracion, y la ficha publica
(`GET /catalogo/productos/:id`) la entrega como `imagenAtribucion` de la
imagen principal. Tests en `src/routes/productos/imagenes-atribucion.test.ts`.

`POST /productos/:id/imagenes/archivo` (multipart, un archivo): valida firma
binaria JPG/PNG, tamano maximo y ancho minimo 1200 px; genera el nombre en el
servidor y responde `201 { url, clave, ancho, alto }`. No registra la imagen:
el cliente llama despues a `PUT /productos/:id/imagenes` con esos metadatos.
Los archivos se sirven (solo lectura, sin listado) en `/uploads/...`.

Variables de entorno:

| Variable | Default | Descripcion |
| --- | --- | --- |
| `CORS_ORIGIN` | `http://localhost:4200,http://localhost:4300` | Origenes permitidos por CORS; admite una lista separada por comas (se toleran espacios). |
| `LOG_FORMAT` | `json` con `NODE_ENV=production`, si no `pretty` | `json`: una línea JSON por evento y log de cada request (pino de Fastify, URL sin query string; `/health-check` solo si falla). `pretty`: el formato legible de siempre, sin log de requests (dev y tests). `src/lib/logger.ts`, KAN-163. |
| `LOG_LEVEL` | `info` | Nivel del formato `json` (`fatal`…`trace`, `silent`). |
| `SECURITY_HEADERS` | `true` | Cabeceras de seguridad con `@fastify/helmet` (ver "Cabeceras de seguridad"). `false` solo para depurar. |
| `STORAGE_DRIVER` | `local` | Adaptador de `AlmacenArchivos`. Hoy solo `local`. |
| `UPLOADS_DIR` | `./uploads` | Directorio de archivos (docker-compose: `/data/uploads`, volumen `backend-uploads`). |
| `UPLOADS_MAX_MB` | `5` | Tamano maximo por archivo. |
| `PUBLIC_BASE_URL` | `http://localhost:8000` | Base absoluta de las URL devueltas. También arma la URL de retorno de Webpay (`/pagos/webpay/retorno`), así que debe ser la URL pública del backend. |
| `WEBPAY_ENTORNO` | `integracion` | Ambiente de Webpay Plus (`integracion` o `produccion`). En integración, sin credenciales, usa las públicas de prueba de Transbank. |
| `WEBPAY_CODIGO_COMERCIO` / `WEBPAY_API_KEY` | (vacíos) | Credenciales de Webpay; obligatorias con `WEBPAY_ENTORNO=produccion`. |
| `PASARELA` | `webpay` | `simulada` (KAN-164) aprueba todo pago sin Transbank: la "página de pago" es el retorno del backend. Para las pruebas end-to-end y demos; el servidor no arranca con `simulada` en producción (`NODE_ENV=production` o `WEBPAY_ENTORNO=produccion`). |
| `PASARELAS` | (vacía) | KAN-233: varias pasarelas separadas por coma, en orden de preferencia (`webpay,paypal`); la primera es la por defecto y el comprador elige al pagar. Si se define, manda sobre `PASARELA`. Valida códigos conocidos, sin repetir, credenciales de PayPal si la incluye y nada de `simulada` en producción. |

Extension a DigitalOcean Spaces (no implementado): crear `AlmacenSpaces`
(S3-compatible) en `packages/infrastructure` que implemente `AlmacenArchivos`
(`packages/domain/src/services`), agregar `spaces` a `STORAGE_DRIVER` y un
`case` en `src/lib/storage.ts`.

## Cabeceras de seguridad (KAN-224)

`src/plugins/seguridad.ts` registra `@fastify/helmet` en `buildApp`, antes de
las rutas y del static de `/uploads`, asi que aplica a todas las respuestas
(404 incluidos). Nginx no agrega cabeceras de seguridad en `/api/`, solo en
`/uploads/` (que en produccion sirve el mismo Nginx), asi que no se duplican.

| Cabecera | Valor | Por que |
| --- | --- | --- |
| `Content-Security-Policy` | `default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` | La API responde JSON y redirecciones (los retornos de pago son `303` al ecommerce): nada se carga ni se enmarca desde ella. Una ruta que sirva HTML declara su propia politica con `helmet: { contentSecurityPolicy: ... }` en sus `RouteOptions`. |
| `Cross-Origin-Resource-Policy` | `cross-origin` | Los frontends cargan `/uploads/...` desde otro origen en dev. La API no usa cookies, asi que no protege nada en el JSON. |
| `Strict-Transport-Security` | `max-age=15552000` | Solo si `PUBLIC_BASE_URL` es `https` (en prod lo arma `PUBLIC_SCHEME`). Sin `includeSubDomains` ni `preload`, para poder volver a HTTP en QA. |
| `X-Frame-Options` | `DENY` | Navegadores sin `frame-ancestors`. |
| `Referrer-Policy` | `no-referrer` | |
| `X-Content-Type-Options` | `nosniff` | |
| `Cross-Origin-Opener-Policy` | `same-origin` | |

Ademas quedan las de helmet por defecto (`Origin-Agent-Cluster`,
`X-DNS-Prefetch-Control`, `X-Download-Options`,
`X-Permitted-Cross-Domain-Policies`, `X-XSS-Protection: 0`). Tests en
`src/plugins/seguridad.test.ts`.

## Moderacion y auditoria automatica

Endpoints (permiso `aprobar_proveedor`): `GET /moderacion/casos` (filtros `tipo`, `estado`, `asignadoA=<id>|sin_asignar`, `pagina`, `tamano`; abiertos primero, mas antiguos primero), `GET /moderacion/casos/:id`, `POST /moderacion/casos/:id/{asignar,resolver,descartar}` y `GET /moderacion/usuarios-internos`. Cada accion escribe `auditoria_log` (entidad `moderacion_caso`, accion `editar`, `datos_despues.operacion` = `asignar_caso|resolver_caso|descartar_caso`) en la misma transaccion. La nota/motivo vive solo en la auditoria (la tabla no tiene columna).

Para encolar un caso desde otro modulo (alta de proveedor, precio fuera de rango, reembolso, ficha duplicada) usa el caso de uso reutilizable de `@cotizapp/application`:

```ts
const { caso, creado } = await abrirCasoModeracion({ moderacionRepository: new DrizzleModeracionRepository(db) })(
  "precio_fuera_rango", "oferta", ofertaId, "Precio 40% sobre referencia", usuarioId /* opcional, null = sistema */
);
```

No duplica: si ya existe un caso `abierto` del mismo tipo + entidad + entidadId lo devuelve con `creado: false`. Registra `auditoria_log` (accion `crear`, operacion `abrir_caso`) en la misma transaccion.

Ficha de producto: crear, editar (incluye publicar/archivar, `operacion` = `publicar_producto|archivar_producto|editar_producto`) y reemplazo de imagenes escriben `auditoria_log` (entidad `producto`) en la misma transaccion, solo con los campos cambiados (la descripcion deja solo `descripcionModificada`).

## Usuarios y correo transaccional

Endpoints (`crear_usuario`: lectura en cualquier nivel, escritura en `total`): `GET /usuarios` (filtros `rolId`, `organizacionId`, `estado`, `q`, `orden` = `reciente|antiguo|nombre_asc|nombre_desc`, `pagina`, `tamano` max 100), `GET /usuarios/opciones` (solo roles), `GET /usuarios/organizaciones` (typeahead: `q` por nombre o RUT, o `id`; `limite` max 50), `GET /usuarios/:id`, `POST /usuarios`, `PATCH /usuarios/:id`, `POST /usuarios/:id/{suspender,reactivar}`. Nunca devuelven `hash_clave`. Cada escritura registra `auditoria_log` (entidad `usuario`) en la misma transaccion, sin claves.

Escalabilidad del listado: la busqueda `q` usa FULLTEXT en modo booleano por prefijo de palabra (`+garc* +juan*`, indices `usuario_busqueda_ft` y `organizacion_busqueda_ft`, migracion 0001) y cae a prefijo indexado si el texto tiene menos de 3 letras; nunca `LIKE '%x%'`. El conteo se acota a 10.000 (`total` + `totalExacto:false` = "mas de 10.000") y `hayMas` se obtiene leyendo una fila de mas. Medido con 500 mil usuarios: busqueda 1,3 s -> 2-230 ms, conteo 40-220 ms -> 7 ms.

`POST /usuarios` genera una clave temporal (CSPRNG, 14 caracteres), guarda solo su hash bcrypt y deja al usuario `invitado`. Con `modo: "clave_temporal"` la respuesta la incluye UNA vez (`claveTemporal`); con `modo: "invitacion"` se envia por correo (`correoEnviado` indica si el envio funciono) y no se devuelve. El login admin acepta `invitado` y lo pasa a `activo` en el primer ingreso. Reglas: no puedes suspenderte ni cambiar tu propio rol/organizacion; no se suspende ni degrada al ultimo administrador activo (`cambiar_permisos` total) -> 409 `ULTIMO_ADMIN`. El cambio de clave propia queda para una historia posterior.

Correo (`ServicioCorreo`, `packages/domain/src/services`; selector en `src/lib/mail.ts`):

| Variable | Default | Descripcion |
| --- | --- | --- |
| `MAIL_DRIVER` | `consola` | `consola` (no envia; registra destinatario y asunto, nunca el cuerpo) o `smtp` (nodemailer). |
| `MAIL_OUT_DIR` | vacio | Solo `consola`: si se define, escribe el cuerpo de cada correo como .txt (y .html si trae HTML) en ese directorio (util en dev para ver la clave temporal). No usar en produccion. |
| `SMTP_HOST`, `SMTP_PORT` (587), `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | - | Con `smtp`, `SMTP_HOST` y `SMTP_FROM` son obligatorios. Credenciales solo por entorno. `SMTP_FROM` debe ser el remitente verificado en el proveedor (Brevo o Gmail: [CORREO.md](../../docs/desarrollo/CORREO.md)). |
| `SMTP_SECURE` | vacio | `true` = TLS desde el inicio; vacio = automatico (solo con el puerto 465). Con 587 se sube a TLS con STARTTLS. |
| `MAIL_REDIRIGIR_A` | vacio | Solo demo/QA (KAN-234): TODOS los correos van a esta casilla y el asunto lleva el destinatario original (`[para: compras@elfogon.test] ...`). Acepta hasta 5 casillas separadas por coma (`'a@x.cl, b@y.cl, c@z.cl'`, entre comillas simples si lleva espacios): un solo envio con todas en "Para"; sin espacios ni duplicados; un correo invalido o mas de 5 impiden arrancar. |
| `ADMIN_SITE_URL` | `http://localhost:4300` | Enlace al panel en la invitacion. |

Correos que envia el sistema: invitacion al panel (`POST /usuarios` con `modo: "invitacion"`), confirmacion de compra al comprador y aviso de venta a cada proveedor (`alPagar` del retorno de la pasarela) y recuperacion de clave (`POST /auth/recuperar`). Salen con el diseño de Cotizapp (marco, logo, bloques; ver `docs/desarrollo/CORREO-DISENO.md`); el texto de `packages/application/src/use-cases/correos.ts` es el último respaldo. Tests usan `CorreoEnMemoria`.

### Plantillas de correo (KAN-234)

`src/lib/mail.ts` arma el `ServicioCorreo` en capas: **plantillas** (`conPlantillasCorreo` de application, con `DrizzlePlantillaCorreoRepository`) → **redireccion** (`CorreoRedirigido`, si hay `MAIL_REDIRIGIR_A`) → **transporte** (consola o SMTP). Cada correo lleva la clave de su evento y sus variables: si en `plantilla_correo` hay una fila **activa** con esa clave, el asunto y los cuerpos salen de ella (`{{variable}}`, escapada en el HTML); si no existe, esta inactiva o la base falla, sale el contenido por defecto del catalogo. En los dos casos el cuerpo (HTML parcial) va envuelto en el diseño de Cotizapp; la tienda y el logo (`ECOMMERCE_URL/marca/logo-correo.png`) salen de `marcaCorreo(env)`, que tambien se decora como `app.marcaCorreo` para la vista previa y la prueba. Un correo nunca deja de enviarse por la plantilla.

Endpoints para el admin-site (`src/routes/plantillas-correo/`), todos con `requirePermiso({ codigo: "cambiar_permisos", minimo: "total" })`, el mismo de la matriz de roles:

- `GET /plantillas-correo` -> `{ plantillas: [...] }`: una por correo del sistema (catalogo de domain), con `guardada` (existe la fila), `modificada` (difiere del original), `activa`, `variables` `[{ nombre, descripcion, ejemplo }]` y ultima edicion.
- `GET /plantillas-correo/:clave` -> la plantilla. `404 PLANTILLA_NO_ENCONTRADA` si la clave no es del sistema.
- `PUT /plantillas-correo/:clave { asunto, cuerpoHtml, cuerpoTexto?, activa? }` -> `{ plantilla, cambiado }`. Crea la fila si no existe. `400 VARIABLE_DESCONOCIDA` si usa una variable que el evento no entrega. Auditoria `plantilla_correo` (crear/editar, solo los campos que cambian) en la misma transaccion.
- `POST /plantillas-correo/:clave/restaurar` -> vuelve al contenido original (mantiene `activa`). Auditado.
- `POST /plantillas-correo/:clave/vista-previa { asunto?, cuerpoHtml?, cuerpoTexto? }` -> `{ asunto, html, texto, variablesDesconocidas }` con los datos de ejemplo; `html` es el documento completo con el diseño. No guarda.
- `POST /plantillas-correo/:clave/prueba { para, asunto?, cuerpoHtml?, cuerpoTexto? }` -> `{ enviado, para, destinatarios, asunto }`: envia el borrador con datos de ejemplo y `[Prueba]` en el asunto por el `ServicioCorreo` real (respeta `MAIL_REDIRIGIR_A`). `para` es uno o varios correos (hasta 5): string separado por coma (`"a@x.cl, b@y.cl"`, o uno solo como siempre) o arreglo; sin espacios ni duplicados, un solo envio con todos. En la respuesta, `para` es la lista unida por `", "` y `destinatarios` el arreglo. `400 VALIDACION` (`para: Correo invalido: x` / `para: Maximo 5 correos distintos ...`); `502 CORREO_NO_ENVIADO` con el motivo si el SMTP falla. Cada intento deja una fila `correo_prueba` en `auditoria_log` con `para` y `destinatarios`.

## Ofertas del proveedor (KAN-146)

`/ofertas` (requireAuth + `publicar_precio_stock`), siempre sobre las ofertas de la organizacion de la sesion (proveedor; otro tipo -> `403 SOLO_PROVEEDORES`; oferta ajena -> 404):

- `GET /ofertas?estado&q&pagina&tamano`, `GET /ofertas/:id`, `GET /ofertas/productos-disponibles?q&categoriaId` (productos publicados aun sin oferta mia). La oferta trae `producto.contenido` y `producto.topeSobreReferenciaPct` (KAN-103), y `precioPorUnidad` (KAN-212).
- `GET /ofertas/:id/historial`: ultimos 20 cambios de precio y stock (`oferta_precio_historial`) con quien los hizo (KAN-103).
- `GET /ofertas/comparacion`: por cada oferta publicada mia, posicion entre las publicadas del mismo producto (proveedores activos), total, precio mas bajo y diferencia (KAN-104). Desde KAN-212 la posicion es por precio por unidad; `precioMasBajo` es el precio por unidad mas bajo llevado a mi caja y `diferencia = miPrecio - precioMasBajo`; aditivos `unidadesPorCaja`, `miPrecioPorUnidad`, `precioMasBajoPorUnidad`, `diferenciaPorUnidad`.
- `POST /ofertas { productoId, precioUnitario, unidadesPorCaja?, cajasDisponibles?, minimoCompra?, plazoHoras?, modalidadEntrega, notasCliente?, estado? }` (`precioUnitario` = precio de la caja, `minimoCompra` en cajas) -> `201 { oferta, revisionPrecio }`. Una por producto x proveedor (`409 OFERTA_DUPLICADA`).
- `PATCH /ofertas/:id` (mismos campos + `estado: publicada|pausada` + `motivo?`). `DELETE /ofertas/:id` solo borradores sin ventas.
- `POST /ofertas/importar?simular=true|false` (KAN-227, `routes/ofertas/importar.ts`): multipart con un `.xlsx` (`lib/planilla-ofertas.ts` lo lee; hoja `Ofertas` o la primera). Columnas `sku` o `ean` (producto del catalogo; si vienen los dos deben ser del mismo), `precio_caja`, `minimo_cajas`, `cajas_disponibles`, `unidades_por_caja` y `estado` (`publicada|pausada`); los encabezados se reconocen sin importar tildes ni mayusculas. `simular=true` (default) solo valida; `false` aplica fila a fila. Si el proveedor ya tiene oferta para el producto la actualiza (solo lo que cambia; celda vacia = no se cambia, salvo `cajas_disponibles` con la columna presente = sin cifra); si no, la crea (`precio_caja` obligatorio, `modalidadEntrega: ambos`, `plazoHoras: 24`, publicada por defecto; pedida `pausada` nace `borrador`). Cada fila pasa por las reglas de `POST`/`PATCH` (tope, empresa activa, producto publicado) y deja su fila de `oferta_precio_historial` (motivo `Importacion desde Excel`). Respuesta `{ simulacion, totalFilas, resumen: { creadas, actualizadas, sinCambios, errores }, filas: [{ fila, sku, ean, producto?, accion: crear|actualizar|sin_cambios|error, ofertaId?, estado?, cambios?, aviso?, revisionPrecio?, error? }] }`. Errores de toda la carga: `400 ARCHIVO_REQUERIDO|ARCHIVO_INVALIDO|PLANTILLA_INVALIDA|ARCHIVO_VACIO|DEMASIADAS_FILAS` (maximo 2000 filas), `413` si supera `UPLOADS_MAX_MB`.
- `POST /ofertas/importar-ia?simular=true|false` (KAN-236, `routes/ofertas/importar-ia.ts`): carga de la lista de precios con IA. Multipart con `archivo` (JPG, PNG, PDF, `.txt`/`.csv`, tipo por los bytes) o el campo `texto`; o JSON `{ texto }` / `{ filas }` (filas confirmadas de la simulacion: aplica sin llamar a la IA). El extractor (`request.server.extractorListaPrecios`, `lib/ia.ts`: `IA_EXTRACTOR`, `ANTHROPIC_API_KEY`, `IA_MODELO`, `IA_TIMEOUT_MS`) lee filas, `importarOfertasIA` las asocia al catalogo (EAN, SKU o nombre + marca, con confianza) y las pasa por `importarOfertas` de KAN-227. Sin clave: `503 IA_NO_CONFIGURADA`. Limite por usuario `IA_RATE_LIMIT_MAX` por `IA_RATE_LIMIT_WINDOW_SEC` (solo las lecturas con IA). El archivo no se guarda. Detalle en `docs/cambios/2026-12-11-lista-de-precios-con-ia.md`.
- `GET /ofertas/importar/plantilla` (KAN-227): `plantilla-ofertas.xlsx` con la hoja `Ofertas` (encabezados y una fila de ejemplo con un SKU que no existe) y la hoja `Instrucciones`.

Precio sobre referencia + tope %: la referencia es por unidad, asi que se compara el **precio por unidad** de la caja (KAN-212; cambiar `unidadesPorCaja` tambien se revisa). Una oferta que queda publicada responde `409 PRECIO_SOBRE_TOPE` (`detalle.precioMaximo` por unidad, `precioPorUnidad`, `unidadesPorCaja`, `precioMaximoPorCaja`); `revisionPrecio` agrega `precioPorUnidad` y `precioMaximoPorCaja`; como borrador o pausada se guarda y abre el caso `precio_fuera_rango` (uno por oferta abierto) con `revisionPrecio != null` (KAN-102). `GET /ofertas/productos-disponibles` trae `contenido`. `GET /proveedor/cobertura` (`miCobertura`): corte, despacho gratis desde y zonas del proveedor de la sesion. Cada alta y cada cambio de precio o cajas inserta en `oferta_precio_historial` en la misma transaccion.

## Inventario del proveedor (KAN-230)

Modulo opcional (plan Empresa en vista previa, sin cobro ni gating). `/inventario` (requireAuth + `publicar_precio_stock`), siempre sobre la organizacion de la sesion (proveedor; otro tipo -> `403 SOLO_PROVEEDORES`). Stock en cajas en `inventario_stock`, bitacora en `inventario_movimiento`, auditoria en `auditoria_log`:

- `GET /inventario/codigo/:codigo`: lo que leyo el lector (EAN de 8 a 14 digitos; UPC-A y EAN-13 con 0 adelante son equivalentes) -> `{ producto, cajas, reservadas, cupoLibre, oferta, diferencia }`. No esta en el catalogo maestro (o es borrador) -> `404 CODIGO_NO_ENCONTRADO`.
- `POST /inventario/movimientos { productoId, tipo: entrada|venta_local|ajuste, cantidad, nota? }` -> `201 { movimiento, stock }`. En un ajuste `cantidad` es lo contado. El stock nunca queda negativo: `409 STOCK_INSUFICIENTE`.
- `GET /inventario` (stock con el cupo de la oferta) y `GET /inventario/movimientos?productoId&limite`.
- `POST /inventario/productos/:id/igualar-cupo { cajas? }` -> `{ oferta, stock }`: pasa por `actualizarOferta` (historial + `auditoria_log`). Sin `cajas` = stock libre (stock - reservadas por ordenes por pagar); mas que eso -> `409 CUPO_SOBRE_STOCK`.
- Al aprobarse un pago, `confirmarRetornoPago` llama a `alDescontarInventario` (`registrarVentasCotizapp`): `venta_cotizapp` solo para productos que el proveedor tiene en su inventario, una vez por orden, hasta 0; nunca lanza ni cambia el resultado del pago.

## Ordenes de venta del proveedor (KAN-105)

`GET /proveedor/ventas?estado=&pagina=&tamano=` (`ver_ordenes_propias`, solo organizaciones proveedor; otra = `403 SOLO_PROVEEDORES`): los envios del proveedor de la sesion de ordenes ya pagadas (sin `pendiente_pago`), del mas reciente al mas antiguo. Cada fila: `envioId`, `ordenId`, `folio`, `cliente`, `modalidad`, `comuna` (de la direccion de entrega o del punto de retiro), `fecha` (pago), `lineas`, `cajas`, `monto` (subtotal + despacho del envio), `estado`, `ordenEstado` y `siguiente` (proximo estado hacia la entrega, sin cancelar; `null` si termino o la orden se reembolso). Trae `conteo` por estado del envio (sin el filtro) para los filtros. Solo el tramo del proveedor: nunca el total de la orden. El estado se avanza con `PATCH /ordenes/envios/:id/estado`.

2026-12-12 (`routes/ventas-proveedor/`, casos de uso en `application/use-cases/ventas-proveedor.use-cases.ts`; contrato en `docs/desarrollo/API-ORDENES-PROVEEDOR.md`):

- Filtros de `GET /proveedor/ventas`: `desde`/`hasta` (dia de pago en hora de Chile, inclusive), `cliente` (organizacion), `comuna`, `folio`, `q` (folio, cliente o producto). El `conteo` respeta todos menos `estado`; la respuesta suma `facetas` (clientes y comunas), `clienteId` y `lineasAnuladas`; `lineas` y `cajas` cuentan solo las vigentes.
- `GET /proveedor/ventas/resumen`: `porDespachar`, `enPreparacion`, `pendientes` y `ultima` (la venta pagada mas reciente), para el badge y el aviso de nueva orden.
- `GET /proveedor/ventas/:id`: detalle del envio (cliente con contacto, entrega, lineas con su anulacion, montos hasta lo que recibe, documentos, historial desde `auditoria_log` y calificacion). Envio ajeno = 404.
- `POST /proveedor/ventas/:id/anular { lineas, motivo, detalle? }`: anula lineas antes de despachar; reembolsa por `crearReembolso` (nota de credito ligada al envio + pasarela del pago) y avisa al comprador (`productos_anulados`). Logica en `docs/decisiones/REEMBOLSOS-Y-ANULACIONES.md`.
- `PATCH /ordenes/envios/:id/estado` usa `cambiarEstadoEnvioConAviso`: despues del cambio (y del courier) manda `estado_pedido` al comprador y responde `correoComprador` ("ok" | "error" | "omitido"); un correo fallido no cambia el resultado y queda en `auditoria_log` (`correo_estado_envio`). Un proveedor que pide `cancelado` recibe 409 `USAR_ANULACION`.
- `GET /documentos-tributarios/:id/pdf`: el proveedor tambien descarga las notas de credito ligadas a su envio.

## Tus clientes (KAN-106)

`GET /proveedor/clientes?pagina=&tamano=` (`ver_ordenes_propias`, solo proveedores): las organizaciones con al menos una orden pagada o esperando pago (sin pago fallido) en la que el proveedor tenga un envio, de la que mas compro a la que menos. Cada fila: `nombre`, `tipo` (Empresa, Persona o Institución, deducido del RUT y el giro; decision abierta #17), `comuna`, `ordenes` (pagadas), `pendientes` (por pagar), `monto` (envios no cancelados del proveedor en ordenes pagadas), `ultimaCompra` y `recompra` (Por pagar, Primera vez, Semanal, Quincenal, Mensual, Esporádica). `contacto` (`razonSocial`, `rut`, `email`, `telefono`) es `null` hasta la primera orden pagada: el dato no sale del backend.

## Demanda y cobertura (KAN-107)

`GET /proveedor/demanda?desde&hasta` (`publicar_precio_stock`; organizacion del token; por defecto los ultimos 30 dias, maximo 366) devuelve:

- `productos`: una fila por oferta (sin borradores sin actividad), de la mas vista a la menos. Trae `vistas` (`vista_producto` del producto), `clicks` (eventos de la oferta), `conversion` (clicks / vistas en %, con tope de 100) y `cajasVendidas` (envios no cancelados de ordenes pagadas, fechados por la orden).
- `restantes`: las ofertas publicadas con `cajas`, `cajasInicioMes` (ultimo cambio de stock anterior al dia 1 en `oferta_precio_historial`, o las cajas iniciales) y `porcentaje`, de menor a mayor.
- `potenciales`: por comuna, cuantas organizaciones vieron (con sesion) un producto que el proveedor ofrece y en el rango se lo compraron a otro, ubicadas por la comuna de entrega de esa orden. `cubre` indica si el proveedor despacha ahi segun `proveedor_cobertura`.

Tambien trae `desde`, `hasta` e `inicioMes`. Se arma con `AnaliticaRepository.embudoPorProducto`, `stockDelMes` y `potencialesPorComuna`.

### Busquedas sin resultado (KAN-241)

`GET /proveedor/demanda/busquedas-sin-resultado?desde&hasta` (mismo permiso, organizacion del token y rango que `/proveedor/demanda`; `busquedasSinResultadoProveedor` en application) devuelve lo que buscaron compradores de las comunas que el proveedor cubre y no encontraron, relacionado con lo que vende:

- **Comuna de la busqueda:** la del evento (`comuna_id`) o, si no la trae, la de la direccion de la organizacion del comprador. Se cuenta si el proveedor la cubre por comuna o por region (`proveedor_cobertura`); sin comuna conocida no se cuenta (`AnaliticaRepository.terminosSinResultadosEnCobertura`).
- **Categoria:** un evento sin resultado no trae categoria, asi que se relaciona por texto (`categoriaDelTermino`). Una palabra clave del termino (4 letras o mas, sin tildes, singular o plural, sin palabras vacias como "sin" o "extra") tiene que coincidir con el nombre de una categoria que vende (las de sus ofertas no borrador y su padre) o de un producto del catalogo en ella (`vocabularioDeMisCategorias`). Ejemplo: "leche sin lactosa" se relaciona con "Leche entera", de Leches y cremas.
- **Respuesta:** `totalEnCobertura` (todas las sin resultado de sus comunas), `enMisCategorias` (las relacionadas) y `terminos` (top 10: `termino`, `veces`, `categoria`, `comunas` (3) y `otrasComunas`).

## Perfil de empresa (KAN-108)

`GET /proveedor/perfil` y `PATCH /proveedor/perfil` (`publicar_precio_stock`; la organizacion sale del token).

- **GET** devuelve:
  - Datos legales y de contacto.
  - `direccion` y `bodega`: el punto de retiro principal, que es el activo de menor id.
  - Plazos, hora de corte, despacho gratis desde y modalidades.
  - Banco y cuenta.
  - Estado, comision, entregas a tiempo y `creadaEn`.
  - `regiones` con cobertura.
  - `equipo`: los usuarios activos de la empresa.
- **PATCH** recibe solo lo que cambia y devuelve el perfil actualizado. Valida con `actualizarPerfilProveedorSchema`, que es `strict`: `razonSocial` o `rut` dan 400.
  - Una `direccion` o `bodega` nueva inserta otra fila de `direccion` y se apunta a ella; nunca se edita la anterior.
  - Si no hay punto de retiro, `bodega` lo crea.
  - `409 SIN_MODALIDAD` si quedaria sin despacho ni retiro; `409 RETIRO_SIN_BODEGA` si ofrece retiro sin bodega.
  - Una comuna inexistente da 400.
  - Audita en `auditoria_log` (`editar_perfil_proveedor`) solo lo que cambio, con la cuenta bancaria enmascarada.

## Cobertura de despacho y puntos de retiro (KAN-109)

Todo con `publicar_precio_stock`; la organizacion sale del token y una fila de otro proveedor responde 404. Cada escritura deja su fila en `auditoria_log` (`proveedor_cobertura` o `punto_retiro`) en la misma transaccion.

- `GET /proveedor/cobertura`: las zonas traen `id` (aditivo). `GET /proveedor/cobertura/regiones`: regiones con sus comunas, para elegir una zona.
- `POST /proveedor/cobertura/zonas` (`{ comunaId? | regionCodigo, costoDespacho, plazoHoras? }`, 201 `{ id }`).
  - Con comuna, la region sale de la comuna; sin comuna, la zona es toda la region.
  - `409 ZONA_DUPLICADA` si ya hay una zona igual. El UNIQUE de MySQL no ataja dos regiones enteras, porque `comuna_id` NULL no choca.
- `PATCH /proveedor/cobertura/zonas/:id` (costo y plazo) y `DELETE` (204).
- `GET /proveedor/puntos-retiro`: todos, activos primero, con `usado` (lo cita algun envio).
- `POST /proveedor/puntos-retiro` (`{ nombre, horario?, direccion, activo? }`) y `PATCH /proveedor/puntos-retiro/:id` (nombre, horario, `direccion` o `activo`).
  - Una direccion nueva inserta otra fila, como en el perfil.
  - `409 ULTIMO_PUNTO_RETIRO` si quien ofrece retiro quedaria sin puntos activos.
- `DELETE /proveedor/puntos-retiro/:id` (204): solo sin envios; si no, `409 PUNTO_USADO` (se desactiva).
- `GET /carro/opciones-entrega` agrega `coberturas` (zonas de los proveedores del carro) y `regionCodigo` en cada direccion, para que el checkout solo ofrezca despacho a una comuna cubierta. Es la misma regla de `planificarOrden`.

## Documentos del proveedor (KAN-110)

Con `publicar_precio_stock`; la organizacion sale del token. El proveedor en revision tambien los usa (KAN-259).

- `GET /proveedor/documentos`: una fila por documento exigido (inicio de actividades, resolucion sanitaria, certificado de vigencia; desde el 2026-12-12 el inicio de actividades reemplaza a la carpeta tributaria).
  - Cada fila trae `nombre`, `descripcion` (que es) y `dondeObtener` (de `CATALOGO_DOCUMENTOS_PROVEEDOR` en domain) y `revision` (`sin_subir` | `pendiente` | `aprobado` | `rechazado`); la respuesta trae `resumen` (`aprobados`, `pendientes`, `rechazados`, `sinSubir`, `completo`).
  - Cada fila trae el ultimo subido (`actual`): `venceEn`, `vigencia` calculada hoy (45 dias, como las alertas), `diasParaVencer`, `revisionEstado` y `motivoRechazo`.
  - Tambien `estado` (`al_dia` | `por_vencer` | `vencido` | `falta`), `requiereVencimiento` y `anteriores`.
- `POST /proveedor/documentos?tipo=&venceEn=` (multipart, un archivo): PDF, JPG o PNG por firma binaria, hasta `UPLOADS_MAX_MB`.
  - Lo guarda en `AlmacenArchivos` como `proveedores/{id}/documentos/{tipo}-{uuid}.{ext}` y lo inserta en revision `pendiente` con auditoria (201).
  - 400 `VENCIMIENTO_REQUERIDO` (resolucion y vigencia), `DOCUMENTO_VENCIDO`, `FORMATO_NO_SOPORTADO`, `ARCHIVO_VACIO` o `ARCHIVO_REQUERIDO`; 413 si es muy grande.
  - Si falla el registro, borra el archivo.
- La revision sigue en `PATCH /proveedores/:id/documentos/:documentoId/revision` (admin). Desde el 2026-12-12 avisa al proveedor por correo (plantilla `revision_documento_proveedor`, al email de contacto); si el correo falla, la revision igual queda.
- **Abrir el archivo (KAN-259):** nunca por URL publica. El backend no sirve `/uploads/proveedores/...` (`allowedPath` en `server/app.ts`; en QA nginx ya respondia 404).
  - `GET /proveedor/documentos/:id/archivo`: el proveedor dueño (tambien en revision). Documento ajeno o inexistente: 404 `DOCUMENTO_NO_ENCONTRADO`.
  - `GET /proveedores/:id/documentos/:documentoId/archivo`: admin con `aprobar_proveedor`. El documento debe ser del proveedor de la URL. La descarga se registra en el log del backend (no en `auditoria_log`: su enum no tiene una accion "ver").
  - Los dos usan `leerArchivoDocumento` (application), que lee con `AlmacenArchivos.claveDeUrl` + `leer` y solo sirve claves bajo `proveedores/{id}/documentos/`. Responden el binario con el Content-Type detectado por firma, `Content-Disposition: inline; filename="<tipo>-<id>.<ext>"` y `Cache-Control: no-store` (`src/lib/archivo-documento.ts`).
  - 404 `ARCHIVO_NO_DISPONIBLE` si la URL guardada no es del almacen (las del seed son de ejemplo) o el archivo ya no existe.

## Catalogo publico y comparador (KAN-145)

Rutas publicas (sin token), distintas del listado de administracion `/productos`:

- `GET /catalogo/productos?q&categoriaId&plazoMaxHoras&maxUnidadesPorCaja&orden&pagina&porPagina` -> `{ items, total, pagina, porPagina }`. Cada item con `precioDesde`, `precioHasta` (precio por **caja**), `precioPorUnidadDesde`, `precioPorUnidadHasta` (KAN-212), `ofertas` y `plazoMinHoras` calculados sobre las ofertas visibles (y que cumplen los filtros de plazo y caja). `orden`: `relevancia` (default), `precio` (por precio por unidad), `diferencia` (por unidad; solo 2+ ofertas; lo usa el inicio), `nombre`.
- Filtros extra de `GET /catalogo/productos` (KAN-90/91): `maxMinimoCompra`, `conRetiro=true`, `marca`. Cada item trae `proveedorMasBarato { id, nombre }` (el de menor precio por unidad) y la respuesta `marcas [{ marca, productos }]` (sin aplicar el filtro de marca).
- `GET /catalogo/resumen` -> `{ proveedoresActivos, productosComparados, categorias }` para el inicio del ecommerce (KAN-89): arbol de categorias activas con sus productos visibles (el padre suma los de sus hijas).
- `GET /catalogo/productos/:id` -> ficha con `ofertas` por **precio por unidad** ascendente, cada una con `precioUnitario` (precio de la caja), `precioPorUnidad`, `precioNormalizado` (por kg/L/unidad, a partir del precio por unidad), proveedor, calificacion y `costoDespacho`. `404 PRODUCTO_NO_ENCONTRADO`.

Precio por mayor (KAN-212): `oferta.precio_unitario` es el precio de **una caja** y la cantidad del carro y de la orden va en cajas (la orden cobra `precio_unitario x cantidad`). `precioPorUnidad = round(precio_unitario / unidades_por_caja)`, con `unidades_por_caja` NULL o 0 tratado como 1 (`precioPorUnidad` y `unidadesDeCaja` en `packages/domain`). Todo lo que compara proveedores (comparador, mas barato, orden por precio, `GET /ofertas/comparacion`, tope de moderacion) usa el precio por unidad.

Visible = producto `publicado` en categoria `activa` (y padre activo), oferta `publicada`, proveedor con organizacion `activa`. Busqueda: FULLTEXT `ix_producto_nombre_fulltext` con prefijo y plural simple (`terminoFulltext` en el repositorio) mas `LIKE` en nombre y marca. Tarifa de despacho: con token de comprador, la comuna de su organizacion (`leerAuthOpcional` en `plugins/auth.ts`; un token invalido no da error); sin sesion, la RM (region `13`). SQL a mano en `DrizzleCatalogoRepository`.

## Mi perfil y cambio de contrasena (2026-12-12)

Rutas en `src/routes/cuenta/`, con `requireAuth` + `requireSesion` (el proveedor en revision o suspendido recibe 403). Casos de uso en `packages/application/src/use-cases/perfil-cuenta.use-cases.ts`.

- `GET /cuenta/perfil` -> `{ usuario, organizacion (con editable), direccion, direcciones }`. `direcciones` = principal primero + las usadas en ordenes.
- `PATCH /cuenta/perfil { nombre?, telefono?, empresa?: { razonSocial?, rut?, nombreFantasia?, giro?, telefono? }, direccion?: { comunaId, calle, numero?, complemento?, referencia? } }` -> perfil actualizado. `403 ORGANIZACION_NO_EDITABLE` si una organizacion que no es cliente manda `empresa` o `direccion`; `409 RUT_EN_USO`; la direccion nueva es una fila nueva (no pisa la de ordenes pasadas). Audita en `auditoria_log` (`editar_perfil_comprador`) solo lo que cambio, separado por `usuario` y `organizacion`.
- `POST /cuenta/contrasena { claveActual, claveNueva }` -> `200 { ok: true }`. `400 CLAVE_ACTUAL_INCORRECTA` / `400 CLAVE_REPETIDA` (400 y no 401, para no cerrar la sesion del cliente). 10 intentos por usuario cada 15 min. Audita `cambiar_clave` (nunca la clave).

El checkout (`GET /carro/opciones-entrega`) ahora devuelve primero la direccion principal de la organizacion (la que se edita en Mi perfil), y por eso es la que preselecciona.

## Cuentas: login, registro y recuperacion de clave (KAN-144)

Rutas publicas, todas con limite por IP:

- `POST /auth/login { email, clave }` -> `{ token, usuario }` con `usuario.organizacion = { id, nombre, tipo }`. Sirve a ecommerce, mobile y admin-site (no filtra por rol). `401 CREDENCIALES_INVALIDAS` (mismo error si el correo no existe), `403 USUARIO_NO_ACTIVO` si el usuario esta suspendido o la organizacion no esta `activa`. Internos con 2FA activo: responde `{ mfaRequerido, desafio }` y se sigue en `POST /auth/admin/mfa`.
- `POST /auth/registro/comprador { nombre, email, clave, rut, telefono?, empresa? }` -> `201 { token, usuario }`. Sin `empresa` es persona (la organizacion lleva su nombre y RUT).
- `POST /auth/registro/proveedor { nombre, email, clave, rut?, telefono?, empresa }` -> `201 { organizacionId, estado: "en_revision", mensaje }`, sin sesion hasta la aprobacion. Abre el caso de moderacion `alta_proveedor` de la organizacion (KAN-100; si falla, se registra en el log y la solicitud queda igual).
- `POST /auth/recuperar { email }` -> `202 { ok: true }` siempre. Envia `<ECOMMERCE_URL o ADMIN_SITE_URL>/restablecer-clave?token=...` (internos: admin-site). Rate limit: 5 por IP y 3 por correo cada 15 min (`429 RATE_LIMIT`). Audita `solicitar_recuperacion_clave` en `auditoria_log` si la cuenta existe.
- `POST /auth/restablecer { token, clave }` -> `200 { ok: true }`; `400 ENLACE_INVALIDO` si expiro (30 min) o ya se uso. Audita `restablecer_clave` en la misma transaccion que el cambio.

RUT con digito verificador (se guarda como `12345678-5`), telefono chileno (se guarda como `+56 9 1234 5678`) y politica de contrasena desde el 12-12: 12 a 72 caracteres con mayuscula, minuscula, numero y simbolo. Todo sale de `packages/domain/src/dtos/validaciones.ts` (reglas en `domain/src/validaciones/reglas-cuenta.ts`, que el ecommerce y el admin-site importan por el alias `@cotizapp/reglas-cuenta`). El login **no** aplica la politica (las cuentas existentes siguen entrando). El enlace de recuperacion no usa tabla: es un JWT con una huella HMAC del `hash_clave` vigente, asi que deja de servir apenas cambia la clave.

## Segundo factor (2FA) TOTP (KAN-144)

Solo usuarios internos. Reemplaza el codigo por correo de KAN-112. El usuario usa una app autenticadora (Google Authenticator, Microsoft Authenticator, Authy); el algoritmo (RFC 6238: HMAC-SHA1, 6 digitos, pasos de 30 s) esta en `src/lib/totp.ts`, sin dependencias.

Estados de `usuario.mfa_estado`: `pendiente` = 2FA exigido sin enrolar (asi queda un usuario creado con `mfa: "activo"`); `activo` = enrolado, con `mfa_secreto`; `opcional`/`inactivo` = el login no pide 2FA. Un `activo` sin secreto se trata como `pendiente`.

Login (`POST /auth/admin/login` o `POST /auth/login`) de un interno con 2FA exigido responde `200 { mfaRequerido: true, enrolar, desafio }`, sin token:

- `enrolar = false` -> `POST /auth/admin/mfa { desafio, codigo }` -> sesion.
- `enrolar = true` -> `POST /auth/admin/mfa/enrolar { desafio }` -> `{ secreto, otpauthUrl, qrDataUrl, desafio }` (QR en PNG data URL) -> `POST /auth/admin/mfa/confirmar { desafio, codigo }` -> deja `mfa_estado = activo` y entrega la sesion. Al pedir el QR el secreto se guarda cifrado con `mfa_estado = pendiente`; si el usuario sale y vuelve a entrar antes de confirmar recibe el mismo QR (la cuenta que ya agrego a su app sigue sirviendo).

Desafios: JWT firmados con `{ sub, tipo, jti }`, de 5 min (`mfa`) o 10 min (`mfa_enrolamiento`, `mfa_confirmacion`); un tipo no sirve en la ruta de otro. Se acepta el codigo del paso actual y el de +-30 s. Un codigo aceptado no se acepta de nuevo en su ventana. Errores genericos: `401 MFA_INVALIDO`, `429 MFA_DEMASIADOS_INTENTOS` (5 fallos por usuario en 10 min; ademas hay limite por IP).

Secreto en BD: `usuario.mfa_secreto` cifrado con AES-256-GCM (`v1:` + base64 de iv, tag y texto cifrado; `src/lib/mfa.ts`). La clave es `MFA_CLAVE_CIFRADO` (32 bytes en base64) o, si no esta, una derivada de `JWT_SECRET`. Si cambia la clave, los secretos dejan de poder leerse y hay que re-enrolar.

Telefono perdido: un administrador cambia el `mfaEstado` del usuario a `pendiente` (`PATCH /usuarios/:id`); cualquier cambio de `mfa_estado` que no sea `activo` borra el secreto, y en su proximo ingreso el usuario vuelve a ver el QR.

Limitaciones (sin estado servidor): los contadores de intentos y los codigos/desafios ya usados viven en memoria del proceso (se pierden al reiniciar y no se comparten entre replicas). Tras un reinicio, un codigo ya usado podria reutilizarse dentro de su ventana de 30 s. Para un control global moverlo a Redis o a una tabla.

## Liquidaciones semanales (KAN-152)

- Caso de uso `generarLiquidaciones`: agrupa por proveedor los `orden_envio` en estado `entregado`, sin `liquidacion_id`, cuyo cierre (`actualizado_en` al pasar a entregado) cae en el periodo. Crea una `liquidacion` por proveedor (una transaccion por proveedor), llena `monto_*_liquidado` en cada envio y registra `auditoria_log`.
- **Zona horaria: America/Santiago.** Semana = lunes 00:00 a domingo 23:59:59 hora de Chile (maneja horario de verano). Los datetime de la DB se tratan como instantes UTC.
- Montos por envio: bruto = `subtotal + costo_despacho`; comision = `comision_monto` del envio (NULL = 0, la comision aun no esta decidida por el negocio); neto = bruto - comision.
- Idempotente: un envio con `liquidacion_id` no se vuelve a liquidar; re-ejecutar el mismo periodo no crea nada.
- Ejecucion manual: `pnpm job:liquidaciones` (semana anterior) o `pnpm job:liquidaciones 2026-10-12 [2026-10-18]`. Sale con codigo 1 si algun proveedor falla.
- API: `POST /liquidaciones/generar {desde?,hasta?}`, `GET /liquidaciones`, `GET /liquidaciones/:id`, `POST /liquidaciones/:id/pagar {fechaPago}`, `GET /liquidaciones/mias` y `GET /liquidaciones/mias/:id` (proveedor: solo las de su organizacion, con los envios en el detalle; una ajena = 404, KAN-111). Permiso `liquidar_proveedor` (lectura cualquier nivel, escritura total).
- **Nomina de pago (2026-12-12):** `generarLiquidacionesConNomina` (la tarea y `POST /liquidaciones/generar`) ademas registra la corrida (`liquidacion_corrida`), arma el Excel (`src/lib/nomina-pago.ts`, exceljs) y lo envia adjunto a `LIQUIDACIONES_CORREO_BANCO` (vacia = no envia). `GET /liquidaciones/corridas` y `GET /liquidaciones/corridas/:id/nomina` (admin). Formato en [NOMINA-DE-PAGO.md](../../docs/desarrollo/NOMINA-DE-PAGO.md).
- **Deposito anticipado (2026-12-12, con seleccion y aprobacion del admin):** el proveedor activo (`ver_ordenes_propias`) ve sus entregas elegibles y el calculo de una seleccion en `GET /liquidaciones/anticipada[?envios=1,2]` y solicita con `POST /liquidaciones/anticipada {envios?, netoConfirmado}`: queda una `liquidacion_solicitud` pendiente con las entregas reservadas (no liquida); la cancela con `POST /liquidaciones/anticipada/solicitudes/:id/cancelar`. El admin (`liquidar_proveedor`) la lista y ve en `GET /liquidaciones/solicitudes[/:id]`, la aprueba con `POST /liquidaciones/solicitudes/:id/aprobar {netoConfirmado}` (liquida bajo el candado de la tarea `liquidaciones`, `candadoDeTarea`, y genera su nomina) o la rechaza con `POST /liquidaciones/solicitudes/:id/rechazar {motivo}`. Casos de uso en `packages/application/src/use-cases/anticipos.use-cases.ts`. Regla en [LIQUIDACION-ANTICIPADA.md](../../docs/decisiones/LIQUIDACION-ANTICIPADA.md).
- **Programarlo en produccion**: desde KAN-235 lo corre el planificador del backend (`SCHEDULER_ENABLED=true`, martes 06:00 hora de Chile, editable en el admin); ver [Tareas programadas](#tareas-programadas-kan-235). Con el planificador apagado, cron del host/contenedor, hora de Chile:
  `0 6 * * 2  cd /app/apps/backend && TZ=America/Santiago node dist/jobs/liquidaciones.js >> /var/log/liquidaciones.log 2>&1`
  (tras `pnpm build`; en dev `pnpm job:liquidaciones` usa tsx). Alternativas: Cron Job de DigitalOcean App Platform o GitHub Actions `schedule` ejecutando el mismo comando. Al ser idempotente, es seguro reintentar.

### Vigencia de documentos de proveedores (KAN-150)

- Caso de uso `actualizarVigenciaDocumentos`: recalcula `proveedor_documento.estado` (`al_dia` / `por_vencer` / `vencido`) con la misma regla que usa el panel (`vigenciaDocumento`: vencido si la fecha ya pasó, por vencer si faltan <= 45 días). Fecha de hoy en hora de Chile. Solo toca los documentos cuya vigencia guardada difiere de la calculada y deja cada cambio en `auditoria_log` (entidad `proveedor_documento`, usuario null).
- Idempotente; un documento que falla no frena a los demás; sale con código 1 si hubo errores.
- Ejecución manual: `pnpm job:vigencia-documentos` (imprime un JSON con revisados, actualizados y cuántos pasaron a cada vigencia).
- **Programarlo en producción**: desde KAN-235 lo corre el planificador del backend (05:00 hora de Chile, editable en el admin). Con el planificador apagado, una vez al día por cron, hora de Chile:
  `0 5 * * *  cd /app/apps/backend && TZ=America/Santiago node dist/jobs/vigencia-documentos.js >> /var/log/vigencia-documentos.log 2>&1`

### Datos de prueba de movimientos

- `pnpm --filter=@cotizapp/backend job:datos-de-prueba` carga compras y su ciclo completo en la base local para probar los paneles: 8 órdenes de 3 compradores (`qa-aromos`, `qa-sanjose`, `qa-vega` `@cotizapp.test`, clave `Cotizapp.2026`) con pagos aprobados, rechazado, anulado y sin iniciar; envíos en distintos estados; factura y boleta; reembolso parcial y total; calificaciones; liquidaciones (una pagada); casos de moderación y eventos analíticos.
- Solo corre contra una base local y con `NODE_ENV` distinto de `production`. Usa la API real (el backend debe estar arriba, `API_URL` por defecto `http://localhost:8000`) con el administrador de `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (sin 2FA). Los pagos no pasan por PayPal: se ejecutan los casos de uso del retorno con una pasarela en memoria que se audita como `paypal-prueba`.
- Es de una sola vez: si ya existen las cuentas `qa-*`, no hace nada.

### Webhooks de aviso de venta (KAN-228)

- `pnpm --filter=@cotizapp/backend job:webhooks` (`src/jobs/webhooks.ts`): envía las entregas de `proveedor_webhook_entrega` cuyo próximo intento venció, con backoff exponencial (1, 2, 4... min, tope 6 h) hasta 10 intentos. Imprime `{"procesadas","entregadas","reprogramadas","fallidas","errores"}`; sale con 1 si hubo errores de base.
- **Programarlo cada minuto**: desde KAN-235 lo hace el planificador del backend (`SCHEDULER_ENABLED=true`). Con el planificador apagado, en el droplet corre dentro del contenedor del backend (`node apps/backend/dist/jobs/webhooks.js`); la línea lista está en `infra/deploy/crontab.ejemplo`. Es seguro en paralelo con el backend (la tarea tiene candado y la toma de cada entrega es un UPDATE condicional).

### Tareas programadas (KAN-235)

- **Planificador dentro del backend**, apagado por defecto. Se enciende con `SCHEDULER_ENABLED=true` (`SCHEDULER_INTERVAL_MS`, por defecto 30 s, solo para pruebas).
  - Corre `webhooks`, `liquidaciones`, `vigencia-documentos` y `particiones` según `tarea_programada`, que se edita en el admin.
  - Se arma en `server/app.ts`: arranca en `onReady` y se detiene en `preClose`, antes de cerrar el pool, esperando la ejecución en curso.
- **Lógica:**
  - Jobs invocables: `src/lib/tareas-programadas.ts` (`crearEjecutoresTareas`). Es la única implementación de cada job.
  - Reglas, candado e historial: `@cotizapp/application` (`tareas-programadas.use-cases.ts` y `planificador.ts`).
- **Scripts `job:liquidaciones`, `job:vigencia-documentos`, `job:webhooks` y `job:particiones`** (nuevo). Pasan por `src/jobs/correr-tarea.ts`:
  - toman el mismo candado y, si la tarea ya corre, imprimen `{"omitida":true,...}` y salen con 0;
  - quedan en el historial con origen `cron`;
  - imprimen el mismo JSON que antes.

  Sin la migración 0008 corren directo, como antes.
- **API** (permiso `gestionar_tareas`: leer con parcial, escribir con total):
  - `GET /tareas-programadas`;
  - `GET /tareas-programadas/previsualizar?expresion=&zona=`;
  - `PATCH /tareas-programadas/:clave` con `{ expresionCron?, zonaHoraria?, activa? }`;
  - `POST /tareas-programadas/:clave/ejecutar` (200, 202 o 409);
  - `GET /tareas-programadas/ejecuciones?clave=&pagina=&tamano=`.

  Ejemplos, operación y cómo activarlo en QA, en [docs/desarrollo/TAREAS-PROGRAMADAS.md](../../docs/desarrollo/TAREAS-PROGRAMADAS.md).

## API para proveedores (KAN-228)

- **Panel** (JWT + `publicar_precio_stock` total, `REQUISITO_INTEGRACIONES`), en `src/routes/integracion/{tokens,webhook}.ts`: `GET|POST /proveedor/integracion/tokens`, `DELETE /proveedor/integracion/tokens/:id`, `GET|PUT /proveedor/integracion/webhook`, `POST /proveedor/integracion/webhook/secreto`, `POST /proveedor/integracion/webhook/prueba`, `GET /proveedor/integracion/webhook/entregas`. Crear devuelve el token completo una vez (`Cache-Control: no-store`).
- **API** (`src/routes/integracion/api-v1.ts`, prefijo `/integracion/v1`): `GET /yo`, `GET /ofertas`, `PATCH /ofertas` (lote). Guardias: límite por IP, `requireTokenProveedor` (`src/plugins/auth.ts`: token `ctz_...` buscado por SHA-256, revocado 401, suspendido 403) y límite por token (`crearLimitadorTasa({ clave })`, `INTEGRACION_RATE_LIMIT_MAX`/`_WINDOW_SEC`).
- **Aviso de venta**: `src/lib/integracion.ts` (`avisarVentaPagada`) se llama en `alPagar` del retorno de la pasarela, después de los correos: encola y lanza el primer envío sin esperarlo; nunca lanza. Emisor: `EmisorWebhookFetch` (`WEBHOOK_TIMEOUT_MS`; `WEBHOOK_PERMITIR_RED_LOCAL=true` solo en desarrollo, prohibido con `NODE_ENV=production`). Primitivas criptográficas (`criptoIntegracion`) inyectadas a `application`.
- Contrato y ejemplos: `docs/desarrollo/API-PARA-PROVEEDORES.md`. Tests: `src/routes/integracion/integracion.test.ts`.

## Dashboard (KAN-113)

`GET /dashboard/resumen?mes=YYYY-MM` (permiso `ver_todas_ordenes`, solo lectura; mes por defecto = actual en America/Santiago).

- Orden contada: `estado_pago = pagado` y `estado <> reembolsada`, asignada al mes (de Chile) por `creada_en`. Monto transado = suma de `orden.total` menos sus reembolsos parciales (notas de crédito, DTE 61), desde el 2026-12-09; el GMV de `/dashboard/kpis` usa el mismo neto. Meses y días en hora de Chile.
- Comision = suma de `comision_monto` de envios no cancelados de ordenes contadas.
- Proveedores activos = proveedores `activa` con al menos un envio no cancelado en el mes.
- Proveedores por volumen (top 10): monto = suma de `subtotal` de sus envios; SKU = productos distintos vendidos.
- Semanas lunes a domingo recortadas al mes. Variacion % vs mes anterior (null si el anterior fue 0).
- Catalogo: sin imagen / sin ofertas publicadas (productos publicados); duplicada = mismo EAN o mismo nombre normalizado + formato (no archivados). Detalle maximo 20.

`GET /dashboard/kpis?mes=YYYY-MM` (KAN-220, permiso `ver_todas_ordenes`): expone `kpisPlataforma` y `terminosSinResultados` (KAN-143), que no tenian ruta.

- `ventas`: `ordenesPagadas` (`estado_pago = pagado`, por `creada_en`), `gmv`, `ticketPromedio`, `comisiones`, `proveedoresConVentas`, `clientesConCompras`.
- `embudo`: `vistas` (`vista_producto`), `clicks` (`click_oferta`) y `conversiones` (clics con `convirtio = 1`), fechados por el evento; `tasaClick` = clicks/vistas, `tasaConversion` = conversiones/clicks, `tasaVistaConversion` = conversiones/vistas, y `tasaVistaOrden` = ordenes pagadas/vistas para contrastar. Tasas en [0, 1], null si el denominador es 0.
- **Conversion real:** `POST /eventos` y `/eventos/lote` guardan todo `click_oferta` con `convirtio = 0` (el valor del cliente se ignora). Al aprobarse un pago (`registrarResultadoPago`), el backend marca `convirtio = 1` en el ultimo clic de cada oferta comprada hecho por el comprador (su `usuario_id`, o una sesion anonima donde despues tuvo eventos con sesion iniciada) entre 7 dias antes de crear la orden y el pago. Un fallo al marcar no revierte el pago.
- `busquedas`: igual que en `/dashboard/catalogo`.

`GET /dashboard/catalogo?mes=YYYY-MM` (KAN-223): dashboard del editor de catalogo, **sin ordenes ni montos**. Pide lo mismo que leer el catalogo de administracion (`REQUISITOS_LECTURA_CATALOGO`: `crear_producto`, o `cargar_imagenes` en total): lo ven `editor_catalogo` y `admin_general`; soporte no.

- `saludCatalogo`: el mismo bloque que en `/dashboard/resumen` (estado actual, no depende del mes).
- `busquedas`: `{ total, sinResultados, tasaSinResultados, terminos }` del mes. `total` = eventos `busqueda`; `sinResultados` = los con `resultados = 0`; `tasaSinResultados` en [0, 1] (null sin busquedas); `terminos` = top 10 de terminos sin resultado (`LOWER(TRIM(termino))`).

`GET /dashboard/analisis?periodo=7d|30d|90d|mes[&mes=AAAA-MM]` (BI descriptivo, 2026-12-12, permiso `ver_todas_ordenes`, solo lectura): responde "¿qué ha sucedido?" en el período contra el anterior de igual largo, con una frase interpretativa por bloque (`analisisDescriptivo` en `application/use-cases/analisis-descriptivo.use-cases.ts`; SQL en `DrizzleAnalisisRepository`).

- Período: `7d`/`30d`/`90d` = los últimos N días de Chile hasta hoy (inclusive) vs los N días previos; `mes` = el mes completo vs el anterior completo, y si es el mes en curso, del 1 a hoy vs el mismo tramo del mes anterior. Por defecto `30d`.
- Mismo criterio de orden contada que `/dashboard/resumen`. `ventas` (GMV neto de notas de crédito, órdenes, ticket promedio, comisión de envíos no cancelados) con `variacionPct`; `serie` diaria alineada por posición con el período anterior (`fechaAnterior` null si el anterior es más corto).
- `categorias` (de primer nivel; las subcategorías suman al padre), `productos` y `proveedores`: montos brutos de líneas/envíos no cancelados (sin restar notas de crédito parciales), top 5, con `participacion` sobre el total de líneas. La frase de ventas nombra la categoría que más explica la variación.
- `compradores`: organizaciones con órdenes contadas; nuevo = su primera orden pagada cae en el período.
- `busquedas` y `conversion` (conversiones/vistas) desde `evento_analitico`; `comunas`: comuna de la dirección de entrega de la orden (las de retiro no cuentan).
- `listaPreciosIA`: uso de la lectura con IA (KAN-236) leído de `auditoria_log` (entidad `lista_precios_ia`, ver abajo), con `coincidencia` = filas reconocidas / leídas y `minutosAhorrados` = ofertas creadas + actualizadas × `segundosPorFila` (60 s, supuesto documentado en `docs/cambios/2026-12-12-bi-descriptivo-y-tecnologia-emergente.md`).

**Registro de uso de la IA:** cada `POST /ofertas/importar-ia` que termina bien inserta una fila `crear` en `auditoria_log` con `entidad = 'lista_precios_ia'`, `entidad_id` = el proveedor y en `datos_despues` `{ leyoIA, simulacion, filas, reconocidas, noEncontradas, creadas, actualizadas, sinCambios, errores, modelo, tipoArchivo }` (`DrizzleUsoListaIARepository`). Va en un try/catch: si falla, la carga responde igual.

## Documentos tributarios simulados (KAN-153) y reembolsos (KAN-120)

**Simulacion**: no hay integracion real con el SII (fuera del MVP). Los DTE se "aceptan" al emitirse (`estado_sii = aceptado`, `track_id_sii = SIM-<tipo>-<folio>`), y el PDF
(generado al vuelo con un escritor PDF propio, sin dependencias; no se almacena, `pdf_url`/`xml_url` quedan null) lleva el texto "DOCUMENTO SIMULADO - SIN VALIDEZ TRIBUTARIA".

- Emision: `emitirDocumentosOrden(deps)(ordenId, usuarioId?)` (`@cotizapp/application`). **KAN-148 debe llamarlo al confirmar un pago** (orden con `estado_pago = pagado`; si no, 409 `ORDEN_NO_PAGADA`).
  Emite boleta (39) o factura (33 si `requiere_factura`) por orden y una guia de despacho (52) por envio no cancelado; es idempotente. Hoy un admin puede dispararlo con `POST /ordenes/:id/documentos` (ver_todas_ordenes total).
- Emisores: boleta/factura/nota de credito = plataforma (`SII_EMISOR_RUT`, por defecto `76000000-0`); guia = RUT del proveedor del envio. Neto = total/1,19 (los montos de la orden incluyen IVA).
- Folios: correlativos por (tipo, emisor) con `MAX(folio)+1` bajo lock dentro de la transaccion (orden bloqueada `FOR UPDATE`) y reintento ante clave duplicada/deadlock sobre el indice unico (tipo, folio, emisor).
- `GET /documentos-tributarios?ordenId=&tipo=&pagina=&tamano=` y `GET /documentos-tributarios/:id/pdf`: admin (ver_todas_ordenes) todo; cliente (ver_ordenes_propias) los de sus ordenes; proveedor solo guias de sus envios (lo ajeno = 404).
- Reembolsos (`emitir_reembolso`; escribir exige nivel total, leer cualquiera): `POST /ordenes/:id/reembolsos {monto?, motivo}` (sin monto = total del saldo), `GET /ordenes/:id/reembolsos`, `GET /reembolsos/buscar?codigo=CM-xxxx`.
  Cada reembolso emite una nota de credito (61) y registra `auditoria_log` (accion `reembolsar`, antes/despues, motivo) en la misma transaccion. 409 `ORDEN_NO_PAGADA` / `MONTO_EXCEDE_SALDO`.
  Sin tabla de reembolsos: el acumulado es la suma de las notas de credito. Parcial: `estado_pago` sigue `pagado` (el enum no tiene "parcial"); al cubrir el total: `estado_pago = reembolsado` y `orden.estado = reembolsada`.
- Devolucion del dinero por la pasarela (KAN-148): `crearReembolso` recibe `devolverDinero`, que la ruta arma con `PasarelaPago.devolver` de la pasarela activa (Webpay: `POST .../v1.2/transactions/{token}/refunds` con `{ amount }`, `REVERSED` o `NULLIFIED`; PayPal: refund de la captura; la simulada aprueba). Se llama DESPUES de confirmar la nota de credito y el estado: si la pasarela falla, el reembolso queda registrado y la devolucion queda `error` para hacerla a mano. El resultado (`ok`/`error`, pasarela, token de la orden, referencia de la devolucion, tipo y error) se guarda en `auditoria_log` (`accion = editar`, `operacion = devolucion_pasarela`) y sale en `devolucionPasarela` y en `items[].devolucion` (`no_integrada` si no se intento).

## Checkout y pago con Webpay (KAN-95)

- `GET /carro/opciones-entrega` (cliente): direcciones de la organización (con `regionCodigo`) y puntos de retiro activos y zonas de despacho (`coberturas`, KAN-109) de los proveedores del carro.
- `GET /comunas` (público): comunas con su región, para una dirección nueva.
- `POST /ordenes/:id/pago` (cliente dueño): crea la transacción en Webpay Plus (`iniciarPago`) y devuelve `urlPago` y `token`.
- `GET|POST /pagos/webpay/retorno` (público, lo llama el navegador al volver de Webpay): `confirmarRetornoPago` confirma, marca la orden y emite documentos; redirige a `ECOMMERCE_URL/checkout/resultado`. Acepta el formulario `x-www-form-urlencoded` de Webpay (parser en `server/app.ts`).
- **Desde la app mobile** (KAN-148): si el body de `POST /ordenes/:id/pago` trae `urlRetorno` que empieza exactamente con `cotizapp://app/`, la `return_url` de la pasarela lleva `?origen=app` (Webpay y PayPal; sin columnas nuevas). El retorno con `origen=app` responde una página HTML (`src/lib/paginas-pago.ts`) con el resultado y el botón "Volver a Cotizapp" a `cotizapp://app/comprador/pedidos/<ordenId>/pago`, armado por el backend; nunca redirige al `urlRetorno` del cliente. `GET /pagos/webpay/ir?token_ws=` (público, `formularioPago`) responde el formulario auto-enviado que hace el POST de `token_ws` a Webpay (`PasarelaPago.urlFormulario`), porque la app solo abre URLs con GET. Valida el formato del token, exige que sea el de una orden pendiente y escapa todo; las páginas llevan CSP con nonce y `Cache-Control: no-store`.

La pasarela es el puerto `PasarelaPago`; `src/lib/pasarela.ts` arma `WebpayPlus` según `WEBPAY_ENTORNO`, o `PasarelaSimulada` con `PASARELA=simulada` (KAN-164).

**Pasarela elegible (KAN-233).** Con `PASARELAS=webpay,paypal`, `crearPasarelasPago` arma un adaptador por pasarela y `app.ts` los decora en `pasarelasPago` (la primera también en `pasarelaPago`, la por defecto). `GET /pagos/metodos` (público) lista las habilitadas con su nombre visible (`{ metodos: [{ codigo, nombre }], porDefecto }`) y `POST /ordenes/:id/pago` acepta `pasarela` (400 `PASARELA_NO_HABILITADA` si no está habilitada; sin ella, la por defecto). Cada pasarela vuelve a su ruta (PayPal a `/pagos/paypal/retorno`, Webpay y la simulada a `/pagos/webpay/retorno`) y el retorno, `GET /pagos/webpay/ir` y la devolución de un reembolso usan la pasarela que inició el pago de la orden, deducida de la forma de `referencia_pasarela` (`pasarelaDeOrden`, sin columnas nuevas); con una sola habilitada todo funciona como antes. En tests se usa `PasarelaEnMemoria`. El ambiente de integración de Transbank bloquea (Imperva, 403) un POST cuyo `Origin` es `http://[::1]:…`: para probar en local usar `http://localhost:4200`.

## Courier preparado vía Envíame (KAN-215)

Puerto `ServicioCourier` (`packages/domain/src/services/servicio-courier.ts`): `cotizar`, `crearEnvio` y `seguimiento`. `src/lib/courier.ts` elige el adaptador con `COURIER_DRIVER`:

- `simulado` (default): `CourierSimulado`, determinista y sin red. Tarifa por tramo (misma comuna $2.990/24 h, misma región $3.990/48 h, otra región $6.990/72 h, región extrema $9.990/120 h) + $1.000 por bulto adicional + $150 por kg sobre 20. El código `SIM-<minuto>-<huella>` lleva su hora de creación y el seguimiento avanza solo (creado, retirado, en tránsito, en reparto, entregado a las 48 h).
- `enviame`: `Enviame` (stage o producción, carrier `BLX` = Blue Express). Las llamadas están escritas según docs.enviame.io pero **sin probar contra la red**; sin `ENVIAME_API_KEY` queda apagado y se usa el simulado.

Rutas:

- `GET /despachos/cotizar?comunaDestino=&proveedorId=&bultos=&pesoKg=` (cualquier sesión): cotización referencial desde la bodega del proveedor (su dirección o su primer punto de retiro activo). Sin `pesoKg`, 10 kg por bulto. No cambia el costo de despacho del checkout. Errores: `400`, `404 PROVEEDOR_SIN_ORIGEN`, `404 COMUNA_NO_ENCONTRADA`, `502 COURIER_NO_DISPONIBLE`.
- `PATCH /ordenes/envios/:id/estado` a `despachado` (modalidad despacho): además crea el envío en el courier y responde `envioCourier: { integracion, courier, codigoSeguimiento, etiquetaUrl }` (o `null` si el courier falló; el estado cambia igual). `COURIER_CREAR_AL_DESPACHAR=false` lo apaga.
- `GET /ordenes/envios/:id/seguimiento` (comprador dueño, proveedor del envío o admin): código y estado en el courier. `404 SIN_ENVIO_COURIER` si no se despachó por courier.

Sin migración: el envío del courier se guarda en `auditoria_log` (`entidad = orden_envio`, `operacion = crear_envio_courier`), con `DrizzleDespachoRepository`.

## Panel del proveedor (KAN-101)

- `GET /estadisticas/proveedor?desde&hasta` (`estadisticasProveedor`): vistas y clicks de las ofertas del proveedor por día y por oferta, y `porComuna` (`{ comunaId, comuna, vistas, clicks, cubre }`). Días de Chile (`resolverRangoChile`; los conteos llegan por hora UTC). Relee la organización con `ProveedorRepository.buscarPorId`: si no es proveedor (un comprador), `403 FORBIDDEN`.
- `GET /estadisticas/proveedor/ventas?desde&hasta` (`ventasProveedor`): totales, semanas (lunes, con ceros) y top de productos, sobre `AnaliticaRepository.ventasPorSemana/ventasPorProducto`. Días y semanas en hora de Chile (`resolverRangoChile`, KAN-218), igual que `/proveedor/demanda`. Venta = envío no cancelado de una orden pagada.
- `GET /alertas/proveedor` (`alertasProveedor`): vigencia de documentos calculada hoy (y los que faltan), stock bajo, por cobrar con la próxima liquidación (martes), envíos por despachar y conteo de ofertas (`AnaliticaRepository.pendientesProveedor`). Umbrales en `UMBRAL_STOCK_BAJO` (20) y `DIAS_POR_VENCER` (45). Desde KAN-213 agrega `preciosSobreCompetencia`: mis ofertas publicadas cuyo precio por unidad supera al más barato del mismo producto por más del umbral (el mayor entre `ALERTA_PRECIO_UMBRAL_CLP`, default $1.000, y `ALERTA_PRECIO_UMBRAL_PCT`, default 5 %, del más barato), con producto, mi precio por unidad, el más barato por unidad, la diferencia en $ y %, el umbral, posición y total. No dice qué proveedor es el más barato. Sale de la misma consulta que `GET /ofertas/comparacion` (`OfertaRepository.comparacion`), que también marca cada fila con `alerta: { umbral, diferenciaPct } | null`. La regla está en `packages/application/src/use-cases/alerta-precio.ts`.
- Ambas usan la organización del token (`ver_ordenes_propias`); las consume el ecommerce y la app móvil.

## Calificaciones (KAN-99)

- `POST /ordenes/envios/:id/calificacion` (cliente): `calificarEnvio` registra puntaje 1-5 y comentario opcional. La regla (envío entregado, de la organización del usuario, una vez) la impone `DrizzleCalificacionRepository.registrar` con un `INSERT … SELECT` y el `UNIQUE` por envío; el caso de uso traduce `CalificacionError` a `409 YA_CALIFICADO` / `409 ENVIO_NO_CALIFICABLE`.
- El detalle `GET /ordenes/:id` trae `envios[].calificacion` para el cliente. El promedio por proveedor se calcula al vuelo (`resumenPorProveedor`) y sale en la ficha del catálogo.

## Imagen de producción (`Dockerfile`)

Multi-stage, construida desde `Proyecto/` (el CI la publica en
`ghcr.io/benjayestudios/cotizapp-backend`, ver `infra/README.md`). En runtime
quedan solo los `dist/`, las dependencias de producción y
`packages/infrastructure/migrations/`, que usa el paso de migraciones del
deploy (`node packages/infrastructure/dist/db/migrar/run.js`, ver
`packages/infrastructure/README.md`). Corre como `node`, en el puerto 8000, y
guarda los archivos subidos en `/data/uploads`.

## Publicacion del catalogo y pendientes del admin (2026-12-12)

- `POST /productos/publicacion { accion: despublicar|publicar, motivo, ids? | seleccion?: { sinImagen?, categoriaId? } }`
  -> `{ accion, solicitados, cambiados[], omitidos[] }`. Despublicar deja la
  ficha `archivado` (fuera de catalogo, busqueda, ficha publica y carro, sin
  borrar nada); publicar exige los minimos de `validarPublicable`. Una fila
  `editar` en `auditoria_log` por ficha, en la misma transaccion.
- `GET /productos?sinImagen=true`, `GET /moderacion/casos?q=`,
  `GET /auditoria?entidadId=`, `GET /tareas-programadas/ejecuciones?estado=`,
  `GET /admin/ordenes?problema=1`: filtros nuevos del admin.
- `GET /admin/pendientes` -> `{ moderacion?, proveedores?, ordenes?, reembolsos?, liquidaciones? }`
  (solo las claves que el permiso deja ver). Reglas en
  `DrizzlePendientesRepository`; "ordenes con problema" = pago fallido sin
  pagar o pagadas hace mas de 48 h sin despachar (`HORAS_ATRASO_DESPACHO`).
