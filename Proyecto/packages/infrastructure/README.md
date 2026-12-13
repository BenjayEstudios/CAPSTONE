# @cotizapp/infrastructure

Implementación real de las interfaces de repositorio definidas en
`@cotizapp/domain`, usando Drizzle ORM + MySQL (driver `mysql2`).

## Estructura

```
src/
├── db/
│   ├── client.ts        # createDbClient(): pool de mysql2 + instancia de drizzle
│   ├── schema/            # tablas de Drizzle (mysqlTable), una por entidad
│   ├── seed/              # datos de prueba (pnpm db:seed)
│   ├── particiones/       # mantenimiento de particiones (pnpm db:particiones);
│   │                        asegurar.ts lo reusa el paso de migraciones
│   └── migrar/            # paso de migraciones del deploy (sin drizzle-kit)
├── repositories/           # implementaciones concretas (Drizzle) de las
│                            interfaces de @cotizapp/domain/repositories
├── pagos/                  # adaptadores de PasarelaPago (Webpay Plus, PayPal, simulada, en memoria)
├── courier/                # adaptadores de ServicioCourier (KAN-215): simulado y Envíame
│                            (esqueleto sin probar contra la red)
├── ia/                     # ExtractorListaPrecios (KAN-236): Claude con @anthropic-ai/sdk (vision, salida estructurada) y uno falso determinista
├── webhook/                # EmisorWebhook (KAN-228): fetch con timeout, solo https y sin red local; y uno en memoria
├── correo/                 # adaptadores de ServicioCorreo: CorreoConsola (dev), CorreoSmtp (nodemailer),
│                            CorreoRedirigido (MAIL_REDIRIGIR_A, KAN-234; una o varias casillas en "Para") y CorreoEnMemoria (tests)
├── cron/                   # EvaluadorCron (KAN-235) con croner: valida expresiones de 5 campos y calcula
│                            las proximas ejecuciones en una zona IANA (lo usa el planificador del backend)
├── storage/                # AlmacenArchivos: AlmacenLocal (disco, UPLOADS_DIR). Desde KAN-259 tambien
│                            leer(clave) y claveDeUrl(url), sin salir de la raiz, para servir los documentos
│                            del proveedor por un endpoint con permisos
test/                         # tests de integración (vitest) contra el seed local
scripts/fotos-off/            # fotos de productos desde Open Food Facts (pnpm fotos:off, KAN-222)
scripts/generar-schema-init.sh  # regenera DataBase/init/01-schema.sql (migraciones) y 02-seed.sql (db:seed)
scripts/qa/                     # SQL de datos para bases vivas (QA), idempotentes; los aplica Samuel o el agente infra con su OK
docs/                         # CONSULTAS_ANALITICA.md (planes con EXPLAIN) + volumen.sql
drizzle.config.ts            # config de drizzle-kit (schema, migraciones, dialecto mysql)
migrations/                   # migraciones SQL generadas por drizzle-kit
```

El schema traduce 1:1 el modelo de `../../DataBase/dbDiagram.sql`
(organizacion, usuario, producto, oferta, carro, orden, liquidacion, etc.).

## Comandos

```bash
cp .env.example .env
pnpm db:generate   # genera una migración a partir de cambios en db/schema
pnpm db:migrate    # aplica migraciones pendientes contra DATABASE_URL
pnpm db:seed       # VACÍA todas las tablas y carga datos de prueba
pnpm db:particiones  # crea las particiones mensuales de evento_analitico que falten
bash scripts/generar-schema-init.sh --probar  # regenera DataBase/init/01-schema.sql y 02-seed.sql (tras una migracion o cambio del seed)
pnpm fotos:off     # fotos de productos desde Open Food Facts (por defecto --prueba)
```

`scripts/generar-schema-init.sh` crea una base temporal en el MySQL local de
Docker, le aplica las migraciones con `db:migrate`, vuelca el esquema
(`mysqldump --no-data`) más las filas de `__drizzle_migrations` en
`DataBase/init/01-schema.sql` y borra la base temporal; nunca toca la base
`cotizapp`. Con `--probar` carga el resultado en otra base temporal y corre el
migrador del deploy y `db:migrate` encima, que no deben aplicar nada.
Además corre `db:seed` en la base temporal y vuelca sus datos en
`DataBase/init/02-seed.sql`, así que un volumen nuevo arranca con las cuentas
de prueba. Se vuelve a correr al cambiar una migración o el seed.

`fotos:off` (KAN-222) no toca la base directamente: habla con la API
(login de admin) y con Open Food Facts. Uso, revisión de fotos y licencia en
[docs/desarrollo/FOTOS-DE-PRODUCTOS.md](../../docs/desarrollo/FOTOS-DE-PRODUCTOS.md).
Sus tests (`scripts/fotos-off/fotos-off.test.ts`) simulan `fetch`: no usan
red ni MySQL.

**No usar `drizzle-kit push`**: hay DDL que drizzle-kit no conoce y que
`push` borraría al comparar el schema contra la base — el FULLTEXT de
`producto.nombre` (migración 0003) y las particiones de `evento_analitico`
(0004), ambos escritos a mano en la migración. `generate` no los toca.

### Particiones de `evento_analitico`

Particionada por mes en `creado_en` (`pAAAAMM` + `pmax` de resguardo).
`pnpm db:particiones` parte `pmax` para que existan las particiones del mes
actual y los 3 siguientes (`pnpm db:particiones -- --meses 6` para otro
horizonte). Es idempotente y no borra datos; hay que correrlo una vez al
mes contra cada base. Si nadie lo corre no se pierde nada: los eventos caen
en `pmax`, solo se deja de ganar el pruning por mes. Por ser particionada,
la tabla no tiene FKs (ver `DataBase/dbDiagram.sql`).

## Migraciones en el deploy

En producción no hay `drizzle-kit` (es devDependency): la imagen del backend
trae `migrations/` y el script compilado `dist/db/migrar/run.js`, que usa el
**mismo migrator de drizzle-orm** (`drizzle-orm/mysql2/migrator`) que
`drizzle-kit migrate`. La tabla `__drizzle_migrations` queda igual con
cualquiera de los dos (`hash` = sha256 del `.sql`, `created_at` = `when` del
journal), así que son intercambiables. El deploy lo corre como contenedor de
una sola vez antes de levantar el backend nuevo (ver
[infra/README.md](../../infra/README.md#deploy-devyml--imágenes-en-ghcr-y-deploy-al-droplet)):

```bash
# en el droplet / stack de producción
docker compose -f docker-compose.prod.yml run --rm --no-deps backend \
  node packages/infrastructure/dist/db/migrar/run.js
# en local, contra DATABASE_URL (o el MySQL local)
pnpm build && node dist/db/migrar/run.js
```

Antes de migrar revisa el historial **completo** (`src/db/migrar/historial.ts`,
con tests en `test/migrar.test.ts`), porque el migrator de drizzle solo mira la
última fila y con un historial ajeno falla en silencio. El script **se niega a
migrar** (sale con código 1, sin tocar tablas) si:

- `__drizzle_migrations` tiene filas cuyo `hash` no corresponde a ninguna
  migración de `migrations/` (base con migraciones viejas o editadas, como
  pasó en Aiven);
- una migración local no está aplicada pero es anterior a la última del
  historial (drizzle se la saltaría);
- la base tiene tablas pero no `__drizzle_migrations` (creada con `push`).

Qué hacer: comparar `SELECT hash, created_at FROM __drizzle_migrations` con
`sha256sum migrations/*.sql`. Si la base es descartable, recrearla; si no,
alinear el historial a mano después de confirmar que el esquema coincide.

Después de migrar asegura las particiones de `evento_analitico` (mes actual +
3), igual que `pnpm db:particiones`. Va en el mismo paso porque es
idempotente, no borra datos y así cada deploy deja la tabla cubierta; **no
reemplaza** la corrida mensual (los deploys no tienen fecha fija).

## Datos de prueba (`db:seed`)

`src/db/seed/` carga un escenario coherente para desarrollar y hacer demos:
7 organizaciones (Cotizapp interna, 4 proveedores — uno en revisión — y 2
clientes), 9 usuarios, 17 productos en 15 categorías, 34 ofertas (cada
producto con 1-3 proveedores a precios distintos, para el comparador; el
precio de la oferta es el de **una caja** y las cantidades de carro y órdenes
van en cajas, KAN-212). El catálogo de la demo es solo de alimentos
(KAN-222): las fichas de las categorías de `CATEGORIAS_ARCHIVADAS`
(`src/db/seed/catalogo.ts`; hoy solo "Aseo y desechables", o sea los guantes
ASE-0001) quedan **archivadas**, sus ofertas **pausadas** y la categoría
**oculta** (`GET /categorias` no la devuelve), sin borrarse,
porque las órdenes históricas las referencian; quedan 16 productos y 30
ofertas visibles. 11
órdenes multiproveedor (septiembre-octubre 2026: 9 entregadas, 1 en
preparación, 1 recién pagada) con sus envíos, líneas, cortes de liquidación
semanales y DTE, 16 calificaciones de envíos entregados (Los Andes 4,67 · 6,
FrigoSur 4,40 · 5, Valle Central 3,80 · 5; los dos envíos de CM-10010 quedan
sin calificar), más cobertura, documentos, auditoría y casos de moderación, una
plantilla de correo activa por cada correo del sistema (`plantilla_correo`,
KAN-234, con el contenido original de `CATALOGO_PLANTILLAS_CORREO`), más ~2.000 eventos
de analítica sintéticos (1-sep al 22-oct, semilla fija: siempre salen
iguales). Los IDs son fijos, así que se pueden referenciar desde los
frontends (las órdenes 1 y 2 conservan los de la versión anterior).

Los montos son coherentes entre sí: el subtotal de cada envío es la suma de
sus líneas, el despacho es 0 si es retiro o si supera el umbral de despacho
gratis del proveedor (si no, la tarifa RM de `proveedor_cobertura`), y cada
liquidación suma lo entregado por ese proveedor en su semana (lun-dom, en
UTC como guarda Drizzle los `datetime`).

Todos los usuarios comparten la clave `Cotizapp.2026` (constante
`CLAVE_PRUEBA` en `src/db/seed/seed.ts`). Correos:

| Usuario | Rol | Organización |
|---|---|---|
| admin@cotizapp.test | admin_general | Cotizapp |
| catalogo@cotizapp.test | editor_catalogo | Cotizapp |
| soporte@cotizapp.test | soporte | Cotizapp |
| ventas@losandes.test | proveedor | Los Andes Food Service |
| pedidos@vallecentral.test | proveedor | Valle Central Mayorista |
| comercial@frigosur.test | proveedor | FrigoSur |
| contacto@laspalmas.test | proveedor (invitado) | Las Palmas (en revisión) |
| compras@elfogon.test | comprador | Restaurante El Fogón |
| compras@dulcehogar.test | comprador | Pastelería Dulce Hogar |

Igual que `drizzle.config.ts`, usa `DATABASE_URL` del entorno y, si no está
definida, el MySQL local del `docker-compose.yml`. Si el host no es local
(p. ej. Aiven) se niega a correr salvo que se pase `--allow-remote`
(`pnpm db:seed -- --allow-remote`), porque borra todo lo que haya.

## Repositorios

- `DrizzleCategoriaRepository`: ejemplo de referencia.
- `DrizzleCalificacionRepository` (KAN-142): registrar una calificación,
  promedio/cantidad por proveedor para el comparador, últimas reseñas.
- `DrizzlePlantillaCorreoRepository` (KAN-234): plantillas de correo por
  clave; `guardar` hace upsert y escribe `auditoria_log` en la misma
  transacción.
- `DrizzleCatalogoRepository` (KAN-145): catálogo público con SQL a mano
  (FULLTEXT, precio por unidad). Desde el 2026-12-12 el listado, la
  búsqueda y el resumen solo cuentan ofertas **con stock** (`ofertaConStock`:
  `cajas_disponibles` NULL, o al menos el mínimo de compra); un producto sin
  ninguna no aparece. La ficha trae todas las ofertas publicadas, porque el
  carro las necesita; el ecommerce marca las agotadas.
- `DrizzleOrdenRepository`: además del listado y el cambio de estado, desde
  el 2026-12-12 los filtros de `ventasDeProveedor` (fechas pasadas como texto
  UTC, `LIKE` con `%` y `_` escapados), `facetasVentas`, `resumenVentas`,
  `extrasVenta` (contacto, auditoría del envío, documentos y liquidación) y
  `anularLineas` (bloquea envío, orden y líneas `FOR UPDATE`; persiste líneas,
  subtotal, comisión, estados y auditoría en una transacción). Columnas de
  anulación en `orden_linea` (migración `0010_anulacion_lineas.sql`; en su rama era `0009` y se renumeró en la integración del 12-12).
- `DrizzleAnaliticaRepository` (KAN-143): ventas por semana y por producto
  y embudo vista → click → conversión del panel proveedor; KPIs y búsquedas
  sin resultados del panel admin. Planes de ejecución revisados con EXPLAIN
  en [`docs/CONSULTAS_ANALITICA.md`](docs/CONSULTAS_ANALITICA.md).

Si escribes SQL a mano con `` sql`...` `` y le pasas un `Date`, conviértelo
antes a texto UTC: mysql2 lo formatea en hora local y Drizzle guarda los
`datetime` en UTC (ver `analitica.repository.ts`). Para leer filas de un
SELECT crudo usa `consultar<T>(db, sql)` de `src/db/client.ts`.

## Tests (`pnpm test`)

`test/` tiene tests de integración de los repositorios contra el MySQL
local **con el seed cargado** (`pnpm db:migrate && pnpm db:seed`). Cada test
corre en una transacción de Drizzle que se revierte, así que no ensucian los
datos; si el repositorio abre la suya, queda como `SAVEPOINT` adentro y
también se revierte. No uses `START TRANSACTION`/`ROLLBACK` crudos en un test:
en MySQL un `BEGIN` confirma la transacción en curso.
Se niegan a correr contra un host que no sea local. En CI (`CI` definida)
no hay MySQL: si la base no responde, la suite se salta; en local, falla
diciendo por qué. `check-types` también revisa `test/` (`test/tsconfig.json`).

`pnpm test:coverage` corre lo mismo midiendo la cobertura (`coverage/`,
KAN-240). En el CI mide bastante menos que en local, porque las suites con
base se saltan.

## Regla de dependencia

Depende de `@cotizapp/domain` (implementa sus interfaces). `domain` nunca
depende de este paquete.

## Seed del administrador (`db:seed:admin`)

`src/seed/seed.ts` no es el seed de demo (ese es `db:seed`, en `src/db/seed/`).
Crea, de forma idempotente y **sin borrar nada**, la organizacion `interna`, el
rol `admin_general` (`es_sistema=1`, todos los permisos del catalogo en nivel
`total`) y un usuario administrador; sirve para una base sin datos de demo. Si
encuentra el rol con el codigo antiguo `administrador` (versiones anteriores
del script), lo renombra a `admin_general` (KAN-223). Las credenciales NO viven
en el repo; se pasan por entorno:

| Variable | Obligatoria | Descripcion |
| --- | --- | --- |
| `SEED_ADMIN_EMAIL` | si | Email del administrador |
| `SEED_ADMIN_PASSWORD` | si | Clave (se guarda con bcrypt) |
| `SEED_ADMIN_NOMBRE` | no | Nombre (por defecto `Administrador`) |
| `DATABASE_URL` | si | Conexion MySQL |

Si falta alguna obligatoria el script termina con codigo 1 sin crear nada.
Si el usuario ya existe no se modifica. Ejemplo (desde `packages/infrastructure`):

```bash
SEED_ADMIN_EMAIL=admin@ejemplo.cl SEED_ADMIN_PASSWORD='<clave>' pnpm db:seed:admin
```
