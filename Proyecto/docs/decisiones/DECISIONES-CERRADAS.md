# Decisiones cerradas

Cada una con su motivo, para no re-discutirla desde cero más adelante.

## Producto y apps

### Una app web para cliente y proveedor; el admin aparte

`apps/ecommerce` sirve a clientes y proveedores con rutas y guards por rol:
comparten sesión, catálogo y componentes. `apps/admin-site` es otra app
porque sirve al equipo interno y no debe compartir build ni deploy con el
frontend público.

### Una app mobile para los dos perfiles

La épica KAN-87 pide comprador **y** distribuidor en la misma app; navega
según el rol. Antes se pensaba solo para distribuidores (así decían el
scaffold y la arquitectura hasta KAN-125).

### Las apps se nombran por su rol

`backend`, `ecommerce`, `admin-site` en vez de `rest` y `web`: el nombre
dice para quién es la app, no su protocolo.

### Mobile avanza con fakes y un contrato escrito

Mientras un endpoint no existe, la app usa un datasource fake que devuelve
**exactamente** el JSON de `apps/mobile/API_CONTRACT.md`, armado con una
copia del seed. Así mobile no espera al backend, y el backend tiene la forma
exacta a implementar. Pasar a la API real es `USE_FAKES=false`.

### Los roles internos no entran a la app mobile

El login del backend no filtra por rol (sirve también a admin-site); la app
rechaza por su cuenta `admin_general`, `editor_catalogo`, `soporte` y las
cuentas no activas.

### Alcance de cada rol (2026-12-08)

Se revisó la matriz de permisos con el equipo antes de la presentación.

- **Fotos de producto: solo el equipo interno** (administrador y editor de
  catálogo). El producto es del catálogo maestro y su foto la ven todos los
  proveedores que lo ofrecen; si un proveedor pudiera cambiarla, afectaría a
  sus competidores. "El proveedor propone y el editor aprueba" queda como hoja
  de ruta.
- **El editor de catálogo tiene un dashboard de catálogo**, sin órdenes: salud
  del catálogo (sin foto, sin ofertas, duplicados) y búsquedas sin resultado.
  Corrige el 403 que veía (KAN-223).
- **El rol administrador se llama `admin_general`**, que es el del seed
  principal, las cuentas de prueba y QA. Se corrigen el seed de Docker y el
  código que comparaba contra `administrador` (KAN-223).
- **Reembolsos y liquidaciones los emite solo el administrador.** Soporte los
  ve y deriva. Es separación de funciones: quien atiende el caso no es quien
  mueve el dinero.
- **Un usuario por organización en esta versión.** Solo el administrador crea
  usuarios; que un proveedor o comprador invite a sus colegas queda como hoja
  de ruta.

## Backend

### Clean Architecture sin contenedor de DI

`apps/backend` → `application` → `domain` ← `infrastructure`. Todo se
conecta explícitamente en el composition root, sin service-locator ni
estado global. El dominio no conoce Drizzle, MySQL ni el JWT, y los casos de
uso se prueban con dobles.

### Auth como `preHandler` por ruta, no hook global

Cada ruta declara lo que exige (`requireAuth`, `requireRol(...)`) en su
propio `RouteOptions`. Lo que protege una ruta se lee en la misma
definición, sin ir a buscar una lista de excepciones aparte, y cada ruta
puede pedir roles distintos. Las públicas (catálogo) quedan explícitas por no
llevar `preHandler`.

### El proveedor en revisión entra, con una lista blanca de rutas (KAN-259)

Hasta el 11-12 el login rechazaba toda organización que no estuviera activa,
pero subir documentos exige sesión y aprobar exige los tres documentos
aprobados: un proveedor nuevo **nunca** podía ser aprobado (los de la demo
funcionaban porque el seed trae sus documentos). Se resolvió así:

- **Login:** entra la organización activa y también el proveedor
  `en_revision`; el suspendido y el cliente o interno no activo siguen con
  `403 USUARIO_NO_ACTIVO`. `usuario.organizacion.estado` va en el login y en
  `/auth/me` para que los frontends muestren el panel en revisión.
- **Bloqueo central, leído de la base:** `requirePermiso` aplica
  `exigirOrganizacionOperativa` (application) con el estado de la
  organización leído de la DB, no del JWT. Por defecto un proveedor en
  revisión recibe `403 PROVEEDOR_EN_REVISION` y uno suspendido
  `403 PROVEEDOR_SUSPENDIDO`. Solo las rutas que usan
  `requirePermisoEnRevision` lo dejan pasar: listar, subir y abrir sus
  documentos, y ver y editar su perfil (más `/auth/me`).
- **Por qué lista blanca y no lista negra:** una ruta nueva con
  `requirePermiso` queda cerrada para el proveedor en revisión aunque nadie
  se acuerde de él. La prueba `apps/backend/src/routes/proveedor-en-revision.test.ts`
  recorre todas las rutas registradas con un usuario que tiene todos los
  permisos en `total` y falla si alguna con sesión no responde
  `PROVEEDOR_EN_REVISION` fuera de la lista blanca, o si aparece una ruta sin
  `requireAuth` que no esté clasificada como pública.
- **Por qué no un hook global:** la regla de la casa es `preHandler` por
  ruta; `requirePermiso` ya está en todas las rutas con sesión y ya leía el
  usuario de la base, así que la regla no agrega consultas.
- **API de integración:** el token de un proveedor en revisión también
  responde `403 PROVEEDOR_EN_REVISION`.

### Documentos del proveedor por un endpoint con permisos (era la abierta 19)

Los documentos (carpeta tributaria, resolución sanitaria, certificado de
vigencia) tienen datos tributarios: no pueden quedar en una URL pública. Se
sirven por dos endpoints que leen el archivo con el puerto
`AlmacenArchivos` (`leer` y `claveDeUrl`, KAN-259):

- `GET /proveedor/documentos/:id/archivo`: solo el proveedor dueño (la
  organización sale del token; un documento ajeno responde 404, igual que
  uno inexistente).
- `GET /proveedores/:id/documentos/:documentoId/archivo`: el admin con
  `aprobar_proveedor` (parcial o total, el mismo nivel que ver la ficha y
  revisar documentos). La descarga queda en el log del backend; no va a
  `auditoria_log` porque su enum no tiene una acción "ver" y agregarla pide
  migración.

Los dos responden con el Content-Type detectado por firma, `inline` con un
nombre armado por el servidor y `Cache-Control: no-store`, y solo sirven
archivos bajo `proveedores/<id>/documentos/`. El backend dejó de servir
`/uploads/proveedores/...` en desarrollo (en QA nginx ya respondía 404). Se
eligió el endpoint en vez de esperar las URLs firmadas de Spaces porque
cierra el flujo hoy sin infraestructura nueva. **Sigue pendiente Spaces**:
cuando exista el bucket privado, el endpoint puede redirigir a una URL
firmada de corta duración sin cambiar el contrato
([INFRA-COMO-CODIGO.md](../arquitectura/INFRA-COMO-CODIGO.md#almacenamiento-de-archivos)).
2026-12-11, KAN-259.

### Rutas como `RouteOptions` sueltos

Un archivo por operación, agrupados por módulo y registrados en un loop. Es
la forma que el equipo ya usa en otros proyectos.

### Nos quedamos en Fastify (KAN-169)

Cerrada el 2026-11-21. Dos de los tres integrantes conocían Express y no
Fastify; se evaluó migrar `apps/backend` antes de que entrara más API y se
decidió **no migrar**.

**Por qué:** el costo de migrar ya no es el de un ejemplo con `categoria`:
hoy hay rutas de productos, órdenes, pagos, moderación, liquidaciones,
reembolsos, panel del proveedor y auth, todas con `preHandler`, validación
Zod y manejo de errores propios. La lógica de negocio no depende del
framework (`domain`, `application` e `infrastructure` no importan Fastify),
así que lo único que se reescribiría es la capa HTTP, sin ganar nada
funcional. Además el patrón de rutas (`RouteOptions`), los `preHandler` de
auth, el composition root y la validación de entorno ya están documentados
sobre Fastify.

**Plan de onboarding para quien no lo conoce** (equivale a Express con otra
sintaxis):

- Una ruta es un objeto `RouteOptions` (`method`, `url`, `preHandler`,
  `handler`) en vez de `app.get(...)`. Se parte copiando
  `apps/backend/src/routes/categorias/`, que es la implementación de
  referencia de las 4 capas.
- `preHandler: [requireAuth, requirePermiso(...)]` cumple el papel de los
  middlewares de Express, pero se declara por ruta, no con `app.use`.
- El `handler` recibe `request` y `reply`; devuelve el valor o usa
  `reply.status(n).send(...)`. Los errores de aplicación (`ErrorAplicacion`)
  los serializa `src/lib/error-handler.ts`; no se atrapan en cada ruta.
- La lógica va en `packages/application`, no en el handler: quien sabe
  Express puede escribir casos de uso sin tocar Fastify.
- Guía completa de convenciones: `Proyecto/CLAUDE.md` y
  `arquitectura/ARQUITECTURA.md`.

### Config validada al arrancar

Todo pasa por Zod en `src/config/env.ts`. Una variable faltante (como pasó
con `JWT_SECRET`) tiene que romper el arranque, no el primer request.

### Puerto 8000 en todos lados

`.env.example`, compose de desarrollo, Dockerfile, compose de producción,
upstream de Nginx y defaults de mobile. El compose de producción lo fija
explícito, así que no depende del default del código.

### CORS como lista

`CORS_ORIGINS` separada por coma, porque hay dos frontends locales (4200 y
4300). Una sola variable; la singular se eliminó.

### Permisos por matriz, no por código de rol

Las rutas usan `requirePermiso`, que lee `rol.permisos` desde la base en
cada request (por ejemplo, `POST /categorias` pide `crear_producto`).
`requireRol` queda disponible, pero ninguna ruta lo usa. Esto cierra la
duda de que `POST /categorias` pedía `requireRol("administrador")`
cuando el código del seed es `admin_general` (KAN-144).

### Login único en `POST /auth/login`

Para compradores, proveedores e internos; cada app decide qué roles acepta.
`POST /auth/admin/login` se mantiene para admin-site (KAN-144,
[entrada](../cambios/2026-11-18-login-registro-y-recuperacion-de-clave.md)).

## Catálogo

### Catálogo público en `/catalogo/productos`

`GET /productos` sigue siendo el listado de administración. El comprador usa
`GET /catalogo/productos` y `GET /catalogo/productos/:id`, públicos, tal como
los especificó mobile; el ecommerce usa los mismos (KAN-145,
[entrada](../cambios/2026-11-20-catalogo-publico-y-comparador.md)).

### Búsqueda con prefijo y plural simple

FULLTEXT en modo booleano con comodín de prefijo y una regla de plural del
español ("quesos" → `queso*`, "aceites" → `aceit*`), más `LIKE` en nombre y
marca para palabras de menos de 3 letras. Sin tildes ni mayúsculas gracias a
la collation. Descartado: un motor de búsqueda aparte (Elasticsearch,
Meilisearch) para un catálogo de este tamaño.

### `vista_producto` lo registran las apps, no la ficha

El contrato sugería registrar la visita en `GET /catalogo/productos/:id`, pero
las apps ya la mandan por `POST /eventos/lote`: registrarla en los dos lados
la contaría doble en la analítica del proveedor.

### La conversión la marca el backend al pagarse la orden (KAN-220)

Cerrada el 2026-12-08. El ecommerce mandaba siempre `convirtio: false` y la
ingesta de eventos es pública, así que el campo no medía nada (en el seed y en
QA tenía valores sintéticos). Ahora la ingesta ignora lo que mande el cliente y,
al aprobarse un pago, el backend marca como convertido **el último clic** de
cada oferta comprada, hecho por **la misma persona** (su usuario, o una sesión
anónima en la que luego entró a su cuenta), en los **7 días** anteriores a
crear la orden y hasta el pago.

**Por qué:** solo el backend sabe que hubo compra, y no se puede confiar en un
dato que cualquiera puede mandar. Último clic y una sola marca por oferta
evitan contar tres conversiones por una compra. Siete días cubren el "lo vi,
lo comparé y compré después" sin atribuir compras de semanas más tarde. Las
compras sin clic registrado (otra pestaña, la app) no se inventan: el
dashboard muestra al lado las órdenes pagadas del mes para contrastar.

### Precio sobre el tope: no se publica; como borrador, con caso de moderación

Una oferta **publicada** no puede tener precio sobre
`precio_referencia × (1 + tope_sobre_referencia_pct)`: `409 PRECIO_SOBRE_TOPE`
con el máximo. Como borrador (o pausada) sí se guarda, y abre un caso
`precio_fuera_rango` para que un administrador lo revise; para publicarla hay
que bajar el precio. Decidido el 2026-11-20 en KAN-102, cuyo criterio pide
rechazar el precio sobre el tope. Reemplaza la regla de KAN-146 ("publica y
abre caso, sin bloquear"), que se había tomado porque moderación no tiene un
"aprobar precio": con el borrador el caso sigue existiendo sin que el precio
llegue al comprador ([entrada](../cambios/2026-11-20-asignarme-un-producto.md)).

### Una oferta publicada no se borra, se pausa

Puede estar en órdenes y `oferta_precio_historial` es de solo inserción. Solo
un borrador (nunca mostrado y sin ventas) se elimina, con su historial.

## Base de datos

### El DBML es la fuente de verdad del modelo

`DataBase/dbDiagram.sql` se mantiene al día y sus notas explican cada
decisión de tabla; el schema de Drizzle lo traduce 1:1.

### Fusiones del modelo

`pago` vive dentro de `orden`; `liquidacion_detalle` dentro de
`orden_envio` (un envío se liquida una sola vez, relación 1:1 real); vistas,
clics y búsquedas son una sola `evento_analitico`. Menos tablas y un solo set
de índices, a cambio de columnas que quedan NULL según el tipo.

### Retiro/despacho garantizado con un CHECK

`ck_orden_envio_destino` en la base, no solo validación en la aplicación: la
regla vale aunque un caso de uso se equivoque o alguien escriba directo en
la base.

### `evento_analitico` particionada y sin FKs

Particionar exige quitar las FKs (InnoDB no las admite en tablas
particionadas). Se acepta porque es telemetría de solo inserción y producto
y oferta nunca se borran; el backend valida las referencias al insertar. A
cambio: pruning por fecha y retención con `DROP PARTITION`.

### Promedio de calificaciones calculado, no guardado

`AVG`/`COUNT` por proveedor en una consulta, no columnas agregadas en
`organizacion`. Con el volumen esperado (cientos o pocos miles por
proveedor) es barato, y evita mantener sincronizado un agregado con triggers
o en cada caso de uso, o corregir promedios descuadrados al moderar. Si
algún día hace falta, se agrega como caché sin cambiar la tabla.

### La calificación cuelga del envío, no de la orden

Cada envío es de un proveedor distinto. Las reglas que cruzan tablas (envío
entregado, usuario de la organización compradora) las garantiza el
`INSERT ... SELECT` del repositorio.

### Nunca `drizzle-kit push`

Hay DDL a mano (FULLTEXT, particiones) que drizzle-kit no conoce y que
`push` borraría. Siempre `generate` + `migrate`.

### El seed no corre contra una base remota sin permiso explícito

Vacía todas las tablas. Contra un host no local exige `--allow-remote`.

## Pagos

### Split simulado en la base propia

La pasarela (sandbox) cobra una sola vez; el reparto entre proveedores se
registra en `liquidacion`, con cortes semanales. No se depende del split
nativo de ninguna pasarela, así el reparto funciona igual sea cual sea la
elegida. Los datos de tarjeta nunca tocan el backend.

### Webpay Plus de Transbank como pasarela

Era la decisión abierta 3 (Webpay o MercadoPago). Se eligió Webpay Plus
(API REST v1.2) el 2026-11-20 en KAN-95: es el medio de pago que usa la
mayoría de los compradores en Chile, cobra crédito, débito y prepago con un
solo flujo, y su ambiente de integración trae credenciales públicas de prueba,
así que se puede probar sin cuenta comercial. Queda detrás del puerto
`PasarelaPago` (`packages/domain/src/services/pasarela-pago.ts`): cambiar a
MercadoPago sería otro adaptador, sin tocar casos de uso ni apps. El pago se
inicia con la orden ya creada (`POST /carro/confirmar` y luego
`POST /ordenes/:id/pago`), el retorno lo recibe el backend y confirma (commit)
antes de redirigir al ecommerce, y solo se da por pagada si el monto
autorizado es el total de la orden.

### PayPal sandbox como pasarela de prueba mientras no haya cuenta de Webpay

Decidido el 2026-11-21 (KAN-148). Webpay Plus sigue siendo la pasarela
prevista para Chile, pero pasar a producción exige cuenta empresa; para probar
el flujo completo se agregó un segundo adaptador, `PayPal` (Orders API v2,
sandbox), detrás del mismo puerto `PasarelaPago`. Se elige con `PASARELA=paypal`
y no cambia casos de uso ni el flujo de órdenes. Tres diferencias que quedan
absorbidas por el adaptador y la ruta de retorno: PayPal no acepta CLP (se
cobra en USD con `PAYPAL_CLP_POR_USD`, y el monto en pesos viaja en
`custom_id` para verificar contra el total de la orden), el navegador va a la
URL de aprobación con GET en vez de un formulario POST (`metodo: "GET"`), y el
retorno es `/pagos/paypal/retorno` (se traduce a la forma de Webpay). El medio
de pago guardado sigue siendo `tarjeta` (sin migración); la pasarela usada
queda en la auditoría del pago (`pasarela: "paypal"`).

### 2FA solo con TOTP y solo para usuarios internos

Lo fija KAN-144. Compradores y proveedores entran con correo y clave.
Implementado el 2026-11-18: reemplaza el código por correo de KAN-112, que se
había hecho antes de que existiera la columna para el secreto. TOTP no
depende del correo (si roban el correo, el segundo factor sigue a salvo) y
funciona sin conexión. El secreto se guarda cifrado en `usuario.mfa_secreto`
([entrada](../cambios/2026-11-18-login-registro-y-recuperacion-de-clave.md)).

## Infraestructura

### Un solo droplet con Docker Compose

Nginx + backend + MySQL en contenedores, todo definido en `infra/`. Es lo
proporcional al tráfico de un proyecto de título y cabe en el presupuesto.

### `dev` es producción; todo entra por PR

No hay rama `prod` por costos. Ramas personales → PR a `main` → PR a `dev`.
Nunca push directo a `main` ni a `dev`.

### Frontend horneado en la imagen de Nginx

El `ng build` corre dentro de `infra/nginx/Dockerfile`. Descartado:
buildear en el droplet y montar `dist/` (obliga a tener Node y el repo en el
droplet, `ng build` puede quedarse sin RAM, y frontend y config de Nginx
pueden desfasarse) y bucket + CDN (costo y otra pieza sin beneficio real
para este tráfico). Con la imagen, una versión es un tag y el rollback es
volver al anterior.

### admin-site en su propio subdominio

`apps/admin-site` se sirve en `ADMIN_DOMAIN` (ej. `admin.<dominio>`), no en
`/admin/` del ecommerce. El panel guarda su JWT en `localStorage`, que es por
origen: en otro origen, un XSS en el ecommerce (público, más superficie) no
alcanza el token de un administrador. Tampoco hay que tocar la app
(`--base-href`), y el panel se puede restringir por separado. El costo es un
registro DNS más y que el certificado cubra los dos nombres. El control de
acceso real sigue en el backend (`requireAuth` + permisos). KAN-168.

### Archivos subidos en un volumen del droplet, servidos por Nginx

Imágenes de producto (y a futuro documentos) en el volumen Docker
`cotizapp-uploads`, no en DO Spaces. El backend escribe en `/data/uploads`;
Nginx monta el mismo volumen de solo lectura y sirve `/uploads/` sin pasar
por Node, con caché inmutable (nombres con UUID).

Por qué no Spaces, por ahora: el adaptador local ya existe y Spaces no
(habría que escribir `AlmacenSpaces` en el backend); Spaces cuesta US$5/mes
fijos y suma credenciales; el volumen es gratis y se respalda junto con la
base (KAN-160). Lo que se pierde: el CDN y que los archivos sobrevivan aunque
se pierda el droplet (eso lo cubre el respaldo fuera del droplet). Cambiar
después es otro adaptador detrás del puerto `AlmacenArchivos`, sin tocar
casos de uso, más reescribir las URL ya guardadas.

Solo `/uploads/productos/<id>/<uuid>.jpg|png` es público. Los documentos de
proveedor (KAN-150) no deben servirse por `/uploads/` sino por un endpoint
con auth; el static del backend (`/api/uploads/`) queda bloqueado en Nginx.
KAN-157.

### MySQL del compose en producción; Aiven para desarrollo

En producción la base queda en la red interna de Docker, sin exponerse; sin
salto de red a otro proveedor; respaldos bajo nuestro control; costo cero.
El costo es operarla nosotros. Si se quisiera Aiven en producción, basta
cambiar `DATABASE_URL` y no levantar `mysql`.

### Un solo `infra/.env`

Todo lo que cambia entre ambientes, en un archivo. `DATABASE_URL` se arma en
el compose a partir de `MYSQL_PASSWORD` (por eso debe ser alfanumérico).
`apps/backend/.env` no se usa en producción.

### Ningún `.env` entra a una imagen

`Proyecto/.dockerignore` excluye todos los `.env`. Antes la imagen del
backend horneaba credenciales.

### Contenedores de desarrollo con el usuario del host

Para que no dejen archivos de root en el bind mount y rompan builds fuera de
Docker.

### Workflows en la raíz del repo; Flutter solo si cambia mobile

GitHub solo busca `.github/workflows/` en la raíz. El job de Flutter es
caro y casi nunca aplica, así que corre solo si el cambio toca
`apps/mobile`. Solo runners `ubuntu-latest` (repo público, minutos gratis).

### Imágenes construidas en el runner y publicadas en GHCR

El droplet no compila: `deploy-dev.yml` construye backend y nginx en GitHub
Actions (buildx, caché `type=gha`) y los publica en GHCR con tag = SHA del
commit y `dev`; el droplet hace `pull` y `up --no-build`. Un `ng build`
puede quedarse sin RAM en un droplet chico, y con tags por SHA el rollback
es redesplegar un tag anterior sin construir nada. GHCR: gratis para un repo
público y sin credenciales extra (`GITHUB_TOKEN`). KAN-161.

### Migraciones en el deploy con el migrator de drizzle-orm, no drizzle-kit

Un contenedor de una sola vez con la imagen nueva corre
`packages/infrastructure/dist/db/migrar/run.js` antes del `up`. Usa
`drizzle-orm/mysql2/migrator`, el mismo que usa `drizzle-kit migrate`
(historial idéntico, intercambiables), sin meter drizzle-kit (devDependency)
en la imagen. Antes de migrar compara el historial **completo** con
`migrations/` y se niega si hay filas desconocidas, migraciones salteadas o
tablas sin historial: el migrator de drizzle solo mira la última fila y con
un historial ajeno (pasó en Aiven) falla en silencio. Los rollbacks no
corren migraciones: son solo hacia adelante. KAN-161.

### Deploy por SSH con llave dedicada y `known_hosts` fijo

`deploy-dev.yml` usa un usuario `deploy` sin sudo, una llave solo para eso y
el fingerprint del servidor guardado como secret, para no aceptar a ciegas
la llave del host. Queda apagado hasta `DEPLOY_ENABLED=true`.
El fingerprint se verifica contra `ssh-keygen -lf` dentro del droplet antes de
guardarlo (ver `infra/deploy/README.md`).

### QA en Oracle Always Free con workflow propio; Digital Ocean como plan B

La cuenta de DO no tiene créditos (≈ US$7,14/mes con IVA el droplet más
barato que sirve). Oracle Always Free da una VM ARM gratis en Santiago. Se
agrega como destino aparte (`deploy-oracle.yml`, `infra/oracle/`) sin tocar
lo de DO: imágenes `-arm64` construidas en un runner ARM nativo, no
multi-arch con QEMU. Riesgos aceptados: Oracle puede recuperar VMs
inactivas, quedarse sin capacidad o cambiar los límites; por eso DO queda
listo como plan B y los respaldos (KAN-160) van fuera de la VM. KAN-161.

### El `.env` de producción vive en el droplet, no en GitHub Secrets

Las variables de la app en el droplet (`MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`,
`JWT_SECRET`, dominios) están en `/opt/cotizapp/Proyecto/infra/.env`,
generado por el cloud-init dentro del droplet. GitHub Secrets solo guarda lo
necesario para entrar (`DEPLOY_*`). Cada deploy reutiliza ese `.env` sin
tocarlo, así que desplegar seguido no cambia nada. Una variable nueva se
agrega una vez por SSH (y al `docker-compose.prod.yml` en un commit). Se
descartó escribir el `.env` desde Secrets en cada deploy: dependería del
único admin del repo para cada cambio y movería los secretos en cada deploy;
solo valdría la pena si el droplet se recreara seguido. Los `.env` locales y
el de mobile no van a Secrets (no son del servidor). 2026-11-20, KAN-161.

### HTTPS con DuckDNS, certbot por webroot y Nginx

Dominio de QA en DuckDNS (gratis): un subdominio (`cotizapp.duckdns.org`) y
su sub-subdominio `admin.` para el panel. nip.io queda descartado para HTTPS:
Let's Encrypt comparte su límite con todo el mundo. Certificados con el
servicio `certbot` del compose por webroot (HTTP-01), sin API del DNS ni
socket de Docker; Nginx se mantiene y recarga cada 12 h. Un solo interruptor,
`PUBLIC_SCHEME` en `infra/.env`. Si más adelante se compra un dominio, solo
cambian `APP_DOMAIN`/`ADMIN_DOMAIN` y se vuelve a correr
`infra/deploy/certificado.sh`. 2026-11-21, KAN-159.

### `db:particiones` mensual por cron en el droplet (era la abierta 8)

`evento_analitico` necesita una partición por mes. Sin ella los eventos no se
pierden (caen en `pmax`), pero las consultas por fecha dejan de podar
particiones. El paso de migraciones de cada deploy ya asegura el mes actual y
3 más, pero los deploys no tienen fecha fija. Por eso la corrida mensual va
en el crontab del usuario `deploy`: el día 1 a las 04:00 UTC, con
`docker compose exec` dentro del backend que está corriendo (misma imagen y
`DATABASE_URL`; ver `infra/deploy/crontab.ejemplo`). Se eligió el cron y no
un job programado de GitHub Actions porque no necesita secretos fuera del
droplet: el job tendría que entrar por SSH. La tarea es idempotente y no
borra datos. Activo en QA desde el 2026-12-10, con particiones hasta
`p202703`, según verificó Infraestructura. KAN-143, KAN-163.

### Inicio de actividades reemplaza a la carpeta tributaria (2026-12-12)

Los tres documentos que se exigen al proveedor son **Inicio de actividades**
(SII), **Resolución sanitaria** y **Certificado de vigencia**. Samuel lo pidió
en la revisión del 12-12: el inicio de actividades es lo que acredita que la
empresa puede facturar. La carpeta tributaria trae ese dato y más, pero el
proveedor no sabía qué subir.

- **Datos existentes:** la migración amplía el enum, pasa
  `carpeta_tributaria` a `inicio_actividades` **conservando la revisión** y
  quita el valor viejo. Un proveedor activo no pierde su aprobación, porque
  la carpeta tributaria del SII incluye el inicio de actividades.
- **Si se prefiere pedirlo de nuevo:** después de migrar, dejar esos
  documentos en `pendiente` con
  `UPDATE proveedor_documento SET revision_estado='pendiente', revisado_por=NULL, revisado_en=NULL WHERE tipo='inicio_actividades' AND url LIKE '%carpeta_tributaria%'`.
  No se aplica en QA sin el OK de Samuel.
- Nombres, "qué es" y "dónde se obtiene" de cada documento:
  `CATALOGO_DOCUMENTOS_PROVEEDOR` en domain.

## Negocio

El modelo de negocio completo (segmento, comisión, plan premium, quién paga
qué) está en [../negocio/](../negocio/README.md). Acá van solo las decisiones
que cambian el producto.

### El precio de la oferta es el precio por caja

Era la decisión abierta 12. Se cerró el 2026-12-07 en la
[reunión de modelo de negocio](../negocio/ACTA-REUNION-2026-12-07.md).

**Qué se decidió:**

- `precio_unitario` es el **precio de la caja**, es decir, del formato
  mayorista.
- `cantidad` se mide en cajas, y la orden cobra `precio_unitario × cantidad`,
  como ya hace `planificarOrden`.
- Las apps muestran además el precio por unidad calculado
  (`precio_unitario / unidades_por_caja`) para que el comprador compare.
- Los tramos de precio por volumen no entran.

**Motivo:**

- El profesor marcó en Fase 2 que "el precio unitario está mal: debe ser el
  precio por mayor".
- Con la regla anterior, una caja de 4 bidones se cobraba como un bidón.

**Qué se hizo (KAN-212, 2026-12-08,
[entrada](../cambios/2026-12-08-precio-por-caja.md)):**

- El seed, los datos de QA y `DataBase/init/02-seed.sql` cargan el precio de
  la caja (precio por unidad × unidades por caja) y cantidades en cajas.
- El **mínimo de compra va en cajas**: se valida `cantidad >= minimo_compra`,
  igual en el backend, el ecommerce y mobile. Así todo lo que se compra se
  cuenta en la misma unidad que el precio y el stock.
- `precio_referencia` del producto sigue siendo **por unidad** (por formato),
  porque el tamaño de la caja lo decide cada proveedor. El tope de moderación
  compara el precio por unidad de la caja con la referencia.
- Todo lo que compara proveedores (comparador, "más barato", orden por precio,
  "cómo se compara tu precio") usa el precio por unidad, porque dos
  proveedores pueden vender cajas de distinto tamaño. `precioNormalizado`
  divide además por `unidades_por_caja`.
- La API expone `precioPorUnidad` y los rangos por unidad de forma aditiva.
  Ecommerce, admin-site y mobile muestran "$X por caja (N unidades) · $Y c/u",
  y el formulario del proveedor pide precio por caja y unidades por caja.
- No hizo falta cambiar el esquema.

### Regla de los $1.000: alerta al proveedor, no descarte

Se cerró el 2026-12-07 en la misma reunión. Responde al feedback de Fase 2:
"revisar si un producto está $1.000 más caro que el más barato".

**Qué se decidió:**

- Cuando la oferta de un proveedor supera a la más barata del mismo producto
  por más del umbral, **se le avisa al proveedor** en el panel y en mobile.
- La oferta se sigue mostrando en el comparador.
- **Umbral:** el **mayor entre $1.000 y 5 %** de la oferta más barata.

**Motivo:**

- Descartar la oferta reduciría las opciones del comprador justo cuando el
  marketplace necesita oferta.
- Un umbral fijo de $1.000 es un 40 % en un producto de $2.490, pero solo un
  1,25 % en una caja de $80.000. Combinar fijo y relativo evita las dos
  distorsiones.
- La alerta se apoya en "cómo se compara tu precio", que ya existe.

**Qué se hizo (KAN-213, 2026-12-08,
[entrada](../cambios/2026-12-08-alerta-precio-sobre-competencia.md)):**

- Se compara **por unidad** (precio de la caja / unidades por caja), igual
  que el comparador desde KAN-212. Dos proveedores pueden vender cajas de
  distinto tamaño, y comparar cajas avisaría (o callaría) por el tamaño y no
  por el precio. El umbral también es por unidad: el mayor entre $1.000 y
  5 % del precio por unidad más barato. Con eso, el fijo manda bajo $20.000
  por unidad y el relativo sobre eso.
- Hay alerta si la diferencia **supera** el umbral. En el borde (igual) no
  hay, y tampoco sin competencia o siendo el más barato.
- El umbral está en `UMBRAL_ALERTA_PRECIO_CLP` y `UMBRAL_ALERTA_PRECIO_PCT`
  (`packages/application/src/use-cases/alerta-precio.ts`). Se puede cambiar
  sin tocar código con `ALERTA_PRECIO_UMBRAL_CLP` y `ALERTA_PRECIO_UMBRAL_PCT`
  en el backend.
- Aparece en `GET /alertas/proveedor` (`preciosSobreCompetencia`), en
  `GET /ofertas/comparacion` (`alerta`), en "Requiere atención" y en "Cómo se
  compara tu precio" del ecommerce, y en la pestaña Alertas de mobile. No
  revela qué proveedor es el más barato, igual que la comparación.

### Tres planes del proveedor: Básico, Premium y Empresa (2026-12-11)

Decidido por Samuel el 11-12. Antes había un solo plan premium y la
propuesta de abrirlo en niveles estaba sin decidir.

- **Básico:** sin mensualidad, solo la comisión de 8 % + IVA. Incluye todo
  lo que hace funcionar el marketplace (ofertas, pedidos, liquidación,
  panel de ventas, "cómo se compara tu precio", la alerta de los $1.000 o
  5 %, alertas, importar por Excel y calificaciones) y la carga de la lista
  con IA hasta 3 lecturas al mes.
- **Premium, $29.990 + IVA al mes:** suma la analítica avanzada, la IA sin
  tope (uso razonable) y la predicción cuando exista.
- **Empresa, $59.990 + IVA al mes:** suma la API con token y los webhooks,
  el inventario con lector, varios usuarios y soporte prioritario.
- **Gracia:** los primeros 6 meses sin comisión. Los planes pagados se
  cobran desde el día 1.

**Motivo:**

- Lo que hace funcionar el marketplace no se cobra aparte: los planes
  pagados venden información, integración y tiempo.
- La IA va en el Básico porque es la puerta de entrada del proveedor sin
  sistema. El tope de 3 lecturas al mes acota su costo (unos US$0,04 por
  lista de la demo) y deja un motivo para pasar al Premium.
- Cobrar los planes desde el día 1 evita regalar seis meses de funciones
  pagadas; la gracia de la comisión ya baja la barrera.

**Pendiente de implementar (KAN-243):** el plan en la organización,
`requirePlan`, el contador mensual de lecturas con IA (con migración), el
cobro de la mensualidad junto con la liquidación y el aviso del fin de la
gracia. Detalle en
[PLANES-DEL-PROVEEDOR.md](../negocio/PLANES-DEL-PROVEEDOR.md).

### Alcance para la presentación del 12-12 (2026-12-08)

- **Plan premium del proveedor: solo modelo de negocio.** No se implementa
  antes del sábado; se presenta como fuente de ingreso y hoja de ruta. La
  membresía del comprador queda como idea futura.
- **Fotos de productos desde Open Food Facts**, con licencia CC BY-SA y
  atribución, cargadas por script (KAN-222). Sin foto adecuada, queda el ícono
  de categoría.
- **Tecnología emergente: análisis descriptivo, reforzado** con los KPIs y las
  búsquedas sin resultado que ya estaban programados sin ruta, la conversión
  real (KAN-220) y Metabase como herramienta de BI (KAN-221).
- **IA: hoja de ruta concreta, no implementación.** Asistente de catálogo con
  un modelo de lenguaje para normalizar productos y detectar duplicados, y la
  predicción por kiosco. No se implementa con datos sintéticos porque el
  modelo solo aprendería las reglas del generador.
