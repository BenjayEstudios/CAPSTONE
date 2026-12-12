# Tareas programadas (KAN-235)

Los jobs del backend se configuran y se monitorean desde el admin (módulo
**Tareas programadas**). Los corre un planificador dentro del propio backend,
que se enciende con `SCHEDULER_ENABLED=true`. Mientras esté apagado, siguen
corriendo con el cron del sistema, como antes.

| Clave | Qué hace | Horario por defecto (hora de Chile) | Script equivalente |
|---|---|---|---|
| `webhooks` | Envía los avisos de venta pendientes a los proveedores (KAN-228) | `* * * * *`, cada minuto | `job:webhooks` |
| `liquidaciones` | Liquidaciones de la semana anterior (KAN-152); no duplica. Desde el 2026-12-12 también arma el Excel de nómina y lo envía a `LIQUIDACIONES_CORREO_BANCO` ([NOMINA-DE-PAGO.md](NOMINA-DE-PAGO.md)); el depósito anticipado del proveedor toma su mismo candado | `0 6 * * 2`, martes 06:00 | `job:liquidaciones` |
| `vigencia-documentos` | Vigencia de los documentos de proveedores (KAN-150) | `0 5 * * *`, cada día 05:00 | `job:vigencia-documentos` |
| `particiones` | Particiones mensuales de `evento_analitico` (KAN-140), 3 meses hacia adelante | `0 1 1 * *`, día 1 a la 01:00 | `job:particiones` o `db:particiones` |

Los horarios de liquidaciones y vigencia son los que sugería el README del
backend para cron. Particiones a la 01:00 de Chile equivale a las 04:00 UTC
del crontab del droplet en horario de verano.

## Cómo funciona

- **Configuración en la base.** Está en `tarea_programada`, una fila por
  tarea, con la expresión cron de 5 campos, la zona IANA, si está activa y
  el estado de la última y la próxima ejecución. La migración 0008 crea las 4
  filas, y el seed también. El modelo está en
  [MODELO-DE-DATOS.md](../arquitectura/MODELO-DE-DATOS.md#tareas-programadas-kan-235).
- **Planificador.** Está en `packages/application/src/use-cases/planificador.ts`.
  Cada 30 s (`SCHEDULER_INTERVAL_MS`) relee la tabla, así que un cambio
  hecho en el admin o en otra instancia se toma sin reiniciar. Además, el
  PATCH lo despierta enseguida. Corre las tareas activas cuya
  `proxima_ejecucion` ya pasó.
  - Si una tarea quedó atrasada más de 24 h (el backend estuvo apagado), no
    se recupera: se salta a la siguiente.
  - Para validar las expresiones y calcular las fechas usa
    [croner](https://github.com/hexagon/croner), con zonas horarias y cambio
    de horario de verano.
- **Candado.** Ninguna tarea corre dos veces a la vez, ni siquiera con dos
  backends o con el cron del sistema todavía activo.
  - Cada ejecución, del planificador, de "Ejecutar ahora" o de un script
    `job:*`, toma el candado con un UPDATE condicional sobre
    `en_ejecucion`/`bloqueada_desde`. De dos intentos simultáneos gana uno
    solo; el otro no hace nada.
  - Si un proceso muere a mitad de una ejecución, el candado vence a los 30
    minutos y se puede retomar.
- **Historial.** Cada ejecución queda en `tarea_ejecucion` con:
  - inicio, fin y duración;
  - estado: `en_curso`, `ok` o `error`;
  - origen: `planificador`, `manual` o `cron`;
  - el resumen y el error, truncado a 1000 caracteres.

  Se guardan las últimas 500 por tarea.
- **Auditoría.** Editar una tarea queda en `auditoria_log` como
  `tarea_programada` (`editar`, o `suspender` al pausar). "Ejecutar ahora"
  queda como `tarea_ejecucion` (`crear`), con el usuario.
- **Permiso.** `gestionar_tareas`: con `parcial` solo se ve; con `total` se
  edita, se pausa y se ejecuta. La migración 0008 se lo da en `total` a
  `admin_general` y en `ninguno` al resto de los roles.
- **Apagado.** Al cerrar el backend (SIGTERM o SIGINT), el `preClose` de
  Fastify detiene el planificador y espera hasta 10 s a la ejecución en
  curso antes de cerrar el pool.

## Scripts `job:*`

Siguen funcionando igual: imprimen el mismo JSON y salen con 1 si el job
terminó con errores. La lógica de cada job está una sola vez, en
`apps/backend/src/lib/tareas-programadas.ts`, y la comparten el planificador,
"Ejecutar ahora" y los scripts. Hay dos diferencias con lo de antes:

- **Usan el candado.** Si el planificador está corriendo esa tarea, el script
  imprime `{"omitida":true,...}` y sale con 0.
- **Quedan en el historial** con origen `cron`.

Si la base todavía no tiene `tarea_programada` (falta la migración 0008),
corren directo, sin candado ni historial, como antes.

Nuevo: `pnpm --filter=@cotizapp/backend job:particiones`. Hace lo mismo que
`db:particiones`, pero con candado e historial.

## API (admin)

| Método y ruta | Permiso | Qué hace |
|---|---|---|
| `GET /tareas-programadas` | `gestionar_tareas` (parcial o total) | `{ planificadorActivo, items }`. Cada tarea trae `descripcionHorario` ("Cada martes a las 06:00") y `proximas` (3 fechas). |
| `GET /tareas-programadas/previsualizar?expresion=&zona=` | parcial o total | `{ valida: true, descripcion, proximas }` o `{ valida: false, error }`. Es la vista previa del editor. |
| `PATCH /tareas-programadas/:clave` | total | Cuerpo `{ expresionCron?, zonaHoraria?, activa? }`. Valida y devuelve la tarea con sus próximas 3 ejecuciones. Errores: 400 `EXPRESION_CRON_INVALIDA`, `ZONA_HORARIA_INVALIDA` o `VALIDACION`; 404 `TAREA_NO_ENCONTRADA`. |
| `POST /tareas-programadas/:clave/ejecutar` | total | "Ejecutar ahora": 200 `{ estado: "ok"\|"error", ejecucion }` si termina dentro de 20 s; 202 `{ estado: "en_curso" }` si sigue; 409 `TAREA_EN_EJECUCION` si ya está corriendo. |
| `GET /tareas-programadas/ejecuciones?clave=&pagina=&tamano=` | parcial o total | Historial paginado, del más reciente al más antiguo (`tamano` hasta 100). |

Ejemplos:

```bash
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:8000/tareas-programadas
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"expresionCron":"0 3 * * 1"}' http://localhost:8000/tareas-programadas/vigencia-documentos
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{}' http://localhost:8000/tareas-programadas/vigencia-documentos/ejecutar
```

## Local

`SCHEDULER_ENABLED` vale `false` por defecto, así que ni el backend local ni
los tests ejecutan nada solos. Para probar el planificador:

```bash
cd apps/backend
DATABASE_URL=mysql://root:cotizapp@127.0.0.1:3306/<tu_base> SCHEDULER_ENABLED=true \
  SCHEDULER_INTERVAL_MS=5000 PORT=8000 JWT_SECRET=... npx tsx src/server/index.ts
```

Al iniciar, el log muestra "Planificador de tareas programadas iniciado". En
el admin, webhooks aparece en el historial cada minuto con origen
`planificador`.

## Activarlo en QA (y convivir con el cron del droplet)

Hoy el crontab del usuario `deploy` en el droplet corre `webhooks` (cada
minuto) y `particiones` (día 1), y puede tener también líneas de
`liquidaciones` o `vigencia-documentos`. **Al activar
`SCHEDULER_ENABLED=true` hay que QUITAR del crontab las líneas de webhooks,
particiones, liquidaciones y vigencia.** Quedan solo `respaldar.sh` y
`vigilar.sh`, que son tareas del sistema operativo (respaldo de MySQL y de
los volúmenes, y vigilancia del host): el backend no las puede hacer.

Si se olvida quitarlas, no se ejecuta nada dos veces a la vez: el candado lo
evita, y el script del cron sale con `omitida`. Pero se duplica el trabajo y
el historial se llena de ejecuciones de origen `cron`.

Pasos, en el droplet como `deploy`, **con el OK de Samuel**, después de
desplegar la versión que trae la migración 0008 (el deploy corre las
migraciones):

```bash
cd /opt/cotizapp/Proyecto/infra

# 1. Encender el planificador en el backend.
grep -q '^SCHEDULER_ENABLED=' .env \
  && sed -i 's/^SCHEDULER_ENABLED=.*/SCHEDULER_ENABLED=true/' .env \
  || echo 'SCHEDULER_ENABLED=true' >> .env
docker compose -f docker-compose.prod.yml up -d backend
docker compose -f docker-compose.prod.yml logs --since 2m backend | grep -i planificador
#    -> "Planificador de tareas programadas iniciado"

# 2. Respaldar el crontab y quitar las líneas de los jobs del backend.
crontab -l > ~/crontab.antes-kan235
crontab -l \
  | grep -vE 'jobs/(webhooks|liquidaciones|vigencia-documentos|particiones)\.js|db/particiones/run\.js|job:(webhooks|liquidaciones|vigencia-documentos|particiones)' \
  | crontab -
crontab -l
#    -> deben quedar solo SHELL, PATH, respaldar.sh y vigilar.sh (más los comentarios)
diff ~/crontab.antes-kan235 <(crontab -l)
#    -> solo las líneas de particiones y webhooks (y liquidaciones o vigencia si estaban)
```

3. Verificar en el admin, en https://admin.cotizapp.duckdns.org, con
   **Tareas programadas**:
   - el aviso de "planificador apagado" ya no aparece;
   - webhooks suma una ejecución por minuto con origen **Planificador**;
   - después de quitar las líneas, no aparecen más de origen **Cron del
     sistema**.

**Volver atrás:** `SCHEDULER_ENABLED=false` en `infra/.env`, luego
`docker compose -f docker-compose.prod.yml up -d backend`, y
`crontab ~/crontab.antes-kan235`.

`infra/deploy/crontab.ejemplo` sigue con las líneas de webhooks y
particiones, porque es la configuración con el planificador apagado, que es
el valor por defecto. Con el planificador encendido, no se instala tal cual:
se instala y después se corre el paso 2.
