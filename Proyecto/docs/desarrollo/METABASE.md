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

En el asistente inicial de Metabase (o en *Admin → Bases de datos → Agregar*):

| Campo | Valor |
|---|---|
| Tipo | MySQL |
| Host | `mysql` (el nombre del servicio en la red del compose) |
| Puerto | `3306` |
| Base de datos | `cotizapp` |
| Usuario | `cotizapp_bi` |
| Clave | la de `CLAVE_BI` |

Las fechas se guardan en UTC. Los SQL de abajo agrupan en UTC, igual que el
backend; para Santiago, *Admin → Localización → Zona horaria del informe*.

## Tableros

Cada pregunta es *Nueva → Consulta SQL*. Los `[[ ... {{desde}} ]]` son filtros
opcionales de Metabase: crean una variable de tipo fecha y, si se deja vacía,
la línea no se aplica. Para correr el SQL en el cliente `mysql`, borrar esas
líneas. Todas usan tablas reales del esquema
(`packages/infrastructure/src/db/schema`).

### 1. Ventas por semana

Orden contada = pagada y no reembolsada, como `GET /dashboard/resumen`.
Visualización: barras (`semana` en X, `monto_transado` en Y).

```sql
SELECT DATE_FORMAT(DATE(o.creada_en) - INTERVAL WEEKDAY(o.creada_en) DAY, '%Y-%m-%d') AS semana,
       COUNT(*) AS ordenes,
       SUM(o.total) AS monto_transado,
       SUM(o.comision_total) AS comision,
       ROUND(AVG(o.total)) AS ticket_promedio
FROM orden o
WHERE o.estado_pago = 'pagado' AND o.estado <> 'reembolsada'
  [[AND o.creada_en >= {{desde}}]]
  [[AND o.creada_en < {{hasta}}]]
GROUP BY semana
ORDER BY semana;
```

### 2. Embudo vista → clic → compra

Una compra es un clic con `convirtio = 1`, que marca el backend cuando se paga
una orden con esa oferta (KAN-220). Visualización: tabla o "Embudo" con
`vistas`, `clics` y `compras_tras_clic`.

```sql
SELECT DATE_FORMAT(e.creado_en, '%Y-%m') AS mes,
       SUM(e.tipo_evento = 'vista_producto') AS vistas,
       SUM(e.tipo_evento = 'click_oferta') AS clics,
       SUM(e.tipo_evento = 'click_oferta' AND e.convirtio = 1) AS compras_tras_clic,
       ROUND(100 * SUM(e.tipo_evento = 'click_oferta') / NULLIF(SUM(e.tipo_evento = 'vista_producto'), 0), 1) AS pct_vista_clic,
       ROUND(100 * SUM(e.tipo_evento = 'click_oferta' AND e.convirtio = 1) / NULLIF(SUM(e.tipo_evento = 'click_oferta'), 0), 1) AS pct_clic_compra,
       ROUND(100 * SUM(e.tipo_evento = 'click_oferta' AND e.convirtio = 1) / NULLIF(SUM(e.tipo_evento = 'vista_producto'), 0), 2) AS pct_vista_compra
FROM evento_analitico e
WHERE e.creado_en >= '2026-09-01'  -- acota las particiones mensuales que se leen
  [[AND e.creado_en >= {{desde}}]]
GROUP BY mes
ORDER BY mes;
```

### 3. Búsquedas sin resultado

Lo que los compradores buscan y el catálogo no tiene. Dos preguntas: el
ranking de términos (tabla) y la tasa semanal (línea con `pct_sin_resultado`).

```sql
SELECT LOWER(TRIM(e.termino)) AS termino, COUNT(*) AS veces, MAX(e.creado_en) AS ultima_vez
FROM evento_analitico e
WHERE e.tipo_evento = 'busqueda' AND e.resultados = 0
  AND e.creado_en >= '2026-09-01'
  [[AND e.creado_en >= {{desde}}]]
GROUP BY LOWER(TRIM(e.termino))
ORDER BY veces DESC, termino
LIMIT 20;
```

```sql
SELECT DATE_FORMAT(DATE(e.creado_en) - INTERVAL WEEKDAY(e.creado_en) DAY, '%Y-%m-%d') AS semana,
       COUNT(*) AS busquedas,
       SUM(e.resultados = 0) AS sin_resultado,
       ROUND(100 * SUM(e.resultados = 0) / COUNT(*), 1) AS pct_sin_resultado
FROM evento_analitico e
WHERE e.tipo_evento = 'busqueda' AND e.creado_en >= '2026-09-01'
GROUP BY semana
ORDER BY semana;
```

### 4. Demanda por comuna

Compras pagadas por la comuna donde se entregan: la dirección del envío si es
despacho, o la del cliente si retira. Visualización: barras horizontales, o
mapa de regiones agrupando por `region`.

```sql
SELECT c.region_nombre AS region,
       c.nombre AS comuna,
       COUNT(DISTINCT o.id) AS ordenes,
       COUNT(DISTINCT o.organizacion_id) AS clientes,
       SUM(oe.subtotal) AS monto_productos
FROM orden o
JOIN orden_envio oe ON oe.orden_id = o.id AND oe.estado <> 'cancelado'
JOIN organizacion cli ON cli.id = o.organizacion_id
LEFT JOIN direccion de ON de.id = oe.direccion_entrega_id
LEFT JOIN direccion dc ON dc.id = cli.direccion_id
JOIN comuna c ON c.id = COALESCE(de.comuna_id, dc.comuna_id)
WHERE o.estado_pago = 'pagado' AND o.estado <> 'reembolsada'
  [[AND o.creada_en >= {{desde}}]]
GROUP BY c.region_nombre, c.nombre
ORDER BY monto_productos DESC;
```

Con las cuatro preguntas guardadas: *Nuevo → Tablero* "Cotizapp · BI", y
agregarlas. Un filtro de fecha del tablero se puede conectar a las variables
`desde`/`hasta` de cada pregunta.

## Para tener en cuenta

- Con el seed (`db:seed`) los datos son de septiembre y octubre de 2026, y las
  conversiones del seed son sintéticas (se insertan directo en la tabla). Las
  compras que se paguen en local quedan marcadas de verdad.
- Los SQL se probaron con `cotizapp_bi` contra la MySQL local con el seed
  cargado (2026-12-08).
- Si se cambia el esquema de una tabla usada acá, revisar estas consultas y los
  `GRANT` de `DataBase/bi/usuario-solo-lectura.sql`.
