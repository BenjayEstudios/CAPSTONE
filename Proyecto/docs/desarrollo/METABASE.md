# Metabase: BI sobre la base de Cotizapp

**Ticket:** KAN-221 · **Decisión:** tecnología emergente, análisis descriptivo
y BI ([decisión abierta 14](../decisiones/DECISIONES-ABIERTAS.md#14-tecnología-emergente-que-pide-la-rúbrica)).

Metabase arma preguntas y tableros sobre la MySQL del proyecto con un usuario
de **solo lectura**. No reemplaza los dashboards del admin-site: los repite en
una herramienta de BI para explorar (filtros, cortes, exportar) sin programar.

## Dónde corre: solo en local

La JVM de Metabase pide alrededor de 1 GB de RAM y el droplet de QA tiene
1 GB en total (MySQL, backend y Nginx ya lo usan). **No se despliega en QA:
para la demo corre en el computador de quien presenta**, contra la MySQL del
compose con el seed cargado. No está en `infra/docker-compose.prod.yml`.

## Levantarlo

Desde `Proyecto/`. El servicio `metabase` del `docker-compose.yml` tiene el
perfil `bi`, así que un `docker compose up` normal no lo arranca.

```bash
docker compose up -d mysql            # con el override local: docker compose --profile local-db up -d mysql
pnpm --filter @cotizapp/infrastructure db:seed   # datos de la demo, si la base está vacía
docker compose --profile bi up -d metabase
docker compose logs -f metabase       # el primer arranque tarda 1-2 minutos
```

Abrir <http://localhost:3001> (el contenedor escucha en 3000; se publica en
3001 para no chocar con nada del proyecto). La imagen está fijada en
`metabase/metabase:v0.58.9`; para actualizar, cambiar el tag a propósito.

La configuración de Metabase (cuenta de administrador, conexión, preguntas y
tableros) queda en el volumen `metabase-data`. Para apagarlo:
`docker compose --profile bi stop metabase`. Para empezar de cero:
`docker compose --profile bi rm -sf metabase && docker volume rm proyecto_metabase-data`
(el nombre del volumen lleva el prefijo del proyecto de compose).

## Usuario de solo lectura

`DataBase/bi/usuario-solo-lectura.sql` crea `cotizapp_bi` con `SELECT` solo
sobre las tablas que usan los tableros. No ve `usuario` (hashes de clave,
secretos 2FA) ni las columnas bancarias de `organizacion`. La clave no está en
el archivo: se pasa al ejecutarlo, y sin ella no se crea nada.

```bash
export CLAVE_BI='elige-una-clave-larga'   # no la subas al repo
docker exec -i cotizapp-mysql mysql -uroot -pcotizapp \
  --init-command="SET @clave_bi='$CLAVE_BI'" cotizapp < DataBase/bi/usuario-solo-lectura.sql
```

(`-pcotizapp` es la clave de root del compose de desarrollo.) Se puede volver
a correr: cambia la clave y repite los permisos.

## Conectarlo a la base

El script de abajo crea la conexión solo. A mano, en *Admin → Bases de
datos → Agregar*:

| Campo | Valor |
|---|---|
| Tipo | MySQL |
| Host | `mysql` (el nombre del servicio en la red del compose) |
| Puerto | `3306` |
| Base de datos | `cotizapp`, o `cotizapp_metabase` (ver abajo) |
| Usuario | `cotizapp_bi` |
| Clave | la de `CLAVE_BI` |
| Opciones JDBC | `allowPublicKeyRetrieval=true` (MySQL 8 con `caching_sha2_password`) |

## Base con datos de la demo

Con solo el seed hay 11 órdenes y los gráficos se ven vacíos. Para que el
tablero muestre lo mismo que QA, se arma una base aparte,
`cotizapp_metabase`, con el esquema actual, el seed y los datos extra de QA
(`packages/infrastructure/datos-qa/`). Esa base es solo para BI; la de
desarrollo (`cotizapp`) no se toca. Desde `Proyecto/`:

```bash
M="docker exec -i cotizapp-mysql mysql -uroot -pcotizapp"
$M -e "DROP DATABASE IF EXISTS cotizapp_metabase; CREATE DATABASE cotizapp_metabase"
for f in DataBase/init/01-schema.sql DataBase/init/02-seed.sql packages/infrastructure/datos-qa/0*.sql; do
  $M cotizapp_metabase < "$f" || break
done
# usuario de solo lectura sobre esa base
sed 's/cotizapp\./cotizapp_metabase./g' DataBase/bi/usuario-solo-lectura.sql | \
  docker exec -i cotizapp-mysql mysql -uroot -pcotizapp --init-command="SET @clave_bi='$CLAVE_BI'" cotizapp_metabase
```

Quedan 53 órdenes (50 pagadas) y unos 6.250 eventos, del 21-ago al
18-nov-2026. Para usar la base de desarrollo, omitir este paso y correr el
script del usuario tal como está (sección anterior).

## Armar el tablero con un comando

`DataBase/bi/armar-tableros.py` (Python, solo biblioteca estándar) hace todo
por la API de Metabase:

1. el asistente inicial, con la cuenta `metabase@cotizapp.test` (ver
   [CUENTAS-DE-PRUEBA.md](CUENTAS-DE-PRUEBA.md));
2. la conexión a MySQL con `cotizapp_bi`;
3. la zona horaria America/Santiago y el formato chileno ($ 1.234.567 y
   fechas en español con hora de 24 h);
4. borra el contenido de ejemplo que trae Metabase;
5. crea una pregunta por cada `DataBase/bi/tableros/*.sql`;
6. arma el tablero **Cotizapp · BI** con un filtro **Desde**.

Con Metabase recién levantado (volumen vacío):

```bash
CLAVE_BI="$CLAVE_BI" BD=cotizapp_metabase python3 DataBase/bi/armar-tableros.py
```

Abrir <http://localhost:3001/dashboard/2>. Si el tablero ya existe, el script
no cambia nada; para rehacerlo, borrar el volumen (ver "Levantarlo") y
correrlo de nuevo. Así se ve con la base de la demo:

![Tablero Cotizapp · BI](metabase-tablero.png)

## Tableros

El SQL vive en `DataBase/bi/tableros/`, un archivo por pregunta. Cada
archivo empieza con comentarios `-- clave: valor` que el script usa:

- `titulo` y `descripcion`;
- `visualizacion`: `scalar`, `bar`, `line`, `row`, `funnel` o `table`;
- `x` e `y`: los ejes;
- `moneda`: columnas que se muestran en pesos;
- `eje_x` y `eje_y`: títulos de los ejes;
- `columnas`: títulos de las columnas.

Para crear una pregunta a mano, copiar el SQL en *Nuevo → Consulta SQL*.

| Archivo | Pregunta | Gráfico |
|---|---|---|
| `01` a `03` | Monto transado, órdenes pagadas y comisión de Cotizapp | número |
| `04-ventas-por-semana` | Órdenes pagadas y no reembolsadas por semana, como `GET /dashboard/resumen` | barras |
| `05-embudo` | Vistas → clics → compras tras el clic (`convirtio = 1`, KAN-220) | embudo |
| `06-embudo-por-mes` | Las tasas del embudo mes a mes | tabla |
| `07-demanda-por-comuna` | Compras pagadas por comuna de entrega: la del envío si es despacho, la del cliente si retira | barras horizontales |
| `08-busquedas-sin-resultado` | Los 20 términos más buscados que el catálogo no tiene | tabla |
| `09-tasa-sin-resultado` | Porcentaje semanal de búsquedas sin resultado | línea |

**Filtros.** Los `[[ ... {{desde}} ]]` son filtros opcionales de Metabase:
si la variable queda vacía, la línea no se aplica. Para correr el SQL en el
cliente `mysql`, borrar esas líneas. El filtro **Desde** del tablero está
conectado a la variable `desde` de las nueve preguntas.

**Fechas.** Se guardan en UTC y las semanas se agrupan en UTC, igual que en
el backend. El `>= '2026-09-01'` de los eventos acota las particiones
mensuales que se leen.

## Para tener en cuenta

- **Datos de prueba.** Las conversiones del seed y de `datos-qa` se insertan
  directo en la tabla, sin compras reales. Las compras que se pagan en local
  sí quedan marcadas de verdad. El tablero muestra la capacidad, no el
  mercado real; así se dice en la presentación.
- **"Hubo un problema al mostrar este gráfico".** Pasa justo después de
  correr el script, si la pestaña quedó abierta de una instancia anterior o
  la base todavía se está sincronizando. Se arregla recargando la página.
- **El gráfico `row` (barras horizontales) falla con títulos de eje en la
  v0.58.** Por eso el script no se los pone.
- **Se probó el 2026-12-09.** Las nueve preguntas corrieron con
  `cotizapp_bi` contra `cotizapp_metabase`, sin errores de permisos, y con
  el filtro **Desde**.
- **Cambios de esquema.** Si cambia una tabla que se usa acá, revisar los
  `.sql` de `tableros/` y los `GRANT` de
  `DataBase/bi/usuario-solo-lectura.sql`.
