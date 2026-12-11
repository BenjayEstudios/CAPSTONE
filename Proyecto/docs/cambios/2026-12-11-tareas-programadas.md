# Tareas programadas configurables desde el admin

**Fecha:** 2026-12-11 · **Épica:** KAN-88 · **Ticket:** KAN-235

## Por qué

Los jobs del backend corrían solo con el crontab del droplet:

- `webhooks`, cada minuto;
- `particiones`, el día 1;
- `liquidaciones` y `vigencia-documentos`, documentados para cron pero sin
  instalar.

Para cambiar un horario, pausar uno o saber si corrió había que entrar por
SSH y leer `~/logs`. Samuel quiere configurarlos y monitorearlos desde el
admin.

## Qué cambió

- **Modelo.** Dos tablas nuevas, `tarea_programada` y `tarea_ejecucion`, en
  la migración `0008_kan235_tareas_programadas.sql`. Se escribió como `0007`
  en paralelo con KAN-234 y, al integrar las ramas el 11-12, quedó como
  `0008` (después de `0007_kan234_plantillas_correo`): se regeneró con
  `db:generate` sobre los schemas de ambas y el SQL escrito a mano se agregó
  al final tal cual.
  - A mano, inserta las 4 tareas (`INSERT IGNORE`) y agrega el permiso
    `gestionar_tareas` a `rol.permisos`: `total` para `admin_general` y
    `ninguno` para el resto.
  - El seed carga lo mismo.
  - Detalle en
    [MODELO-DE-DATOS.md](../arquitectura/MODELO-DE-DATOS.md#tareas-programadas-kan-235)
    y en `DataBase/dbDiagram.sql`, grupo 5.13 (el 5.12 es el correo, KAN-234).
- **Planificador dentro del backend.** Lo enciende `SCHEDULER_ENABLED`, que
  por defecto es `false`: en local y en los tests no se ejecuta nada.
  - Cada 30 s relee la base y corre lo que venció. Para validar expresiones y
    calcular fechas usa croner, con zonas IANA.
  - Se detiene limpio en el `preClose` de Fastify.
- **Candado en la base.** Es un UPDATE condicional sobre
  `en_ejecucion`/`bloqueada_desde`: de dos intentos simultáneos gana uno, aun
  con dos backends o con el cron del sistema activo. Si el proceso muere, el
  candado vence a los 30 min.
- **Jobs como funciones.** Están en `apps/backend/src/lib/tareas-programadas.ts`
  y los usan el planificador, "Ejecutar ahora" y los scripts. La lógica sigue
  en sus casos de uso; no se duplicó.
  - Los scripts `job:liquidaciones`, `job:vigencia-documentos` y
    `job:webhooks` imprimen lo mismo y salen con el mismo código que antes.
  - Ahora toman el candado (si la tarea ya corre, salen con `omitida`) y
    quedan en el historial con origen `cron`.
  - Nuevo: `job:particiones`.
- **API con permiso `gestionar_tareas`:** se lee con nivel parcial y se
  escribe con total.
  - `GET /tareas-programadas`
  - `GET /tareas-programadas/previsualizar`
  - `PATCH /tareas-programadas/:clave`
  - `POST /tareas-programadas/:clave/ejecutar`
  - `GET /tareas-programadas/ejecuciones`

  Las ediciones y las ejecuciones manuales quedan en `auditoria_log`. El
  contrato está en
  [TAREAS-PROGRAMADAS.md](../desarrollo/TAREAS-PROGRAMADAS.md#api-admin).
- **Admin.** Módulo nuevo, **Tareas programadas**, con:
  - la tabla de tareas con su estado, la última y la próxima ejecución y el
    resultado;
  - el interruptor para activar o pausar;
  - el editor de horario, con ejemplos y una vista previa en lenguaje natural
    ("Cada lunes a las 03:00") con las próximas 3 ejecuciones;
  - "Ejecutar ahora" con confirmación;
  - el historial paginado.
- **Infra:**
  - `SCHEDULER_ENABLED` en `infra/docker-compose.prod.yml` (por defecto
    `false`) y en `infra/.env.example`;
  - un aviso en `crontab.ejemplo`;
  - en `infra/deploy/README.md`, la sección para activarlo quitando las
    líneas de los jobs del crontab.

**Sin cambios de comportamiento** en el checkout, los pagos ni las
liquidaciones. Las liquidaciones generan exactamente lo mismo; solo cambia
quién las dispara y que queda historial.

## Decisiones

- **Planificador propio con intervalo de 30 s,** en vez de un timer de croner
  por tarea. Leer la base en cada vuelta toma los cambios del admin y de otras
  instancias sin reiniciar ni sincronizar timers. Croner se usa solo para
  validar y calcular fechas.
- **Horarios por defecto en hora de Chile:**
  - webhooks cada minuto;
  - liquidaciones los martes a las 06:00 y vigencia cada día a las 05:00,
    los que sugería el README del backend;
  - particiones el día 1 a la 01:00, que equivale a las 04:00 UTC del crontab
    en horario de verano.
- **Una ejecución atrasada más de 24 h no se recupera** (backend apagado): se
  salta a la siguiente.
- **Se conservan las últimas 500 ejecuciones por tarea,** porque webhooks
  suma 1.440 al día.
- **Permiso nuevo `gestionar_tareas`** en vez de reutilizar
  `cambiar_permisos`: pausar las liquidaciones no debería depender de poder
  editar roles.

## Archivos

- **Dominio:**
  - `packages/domain/src/entities/tarea-programada.entity.ts`
  - `dtos/tarea-programada.dto.ts`
  - `repositories/tarea-programada.repository.ts`
  - `services/evaluador-cron.ts`
  - `dtos/rol.dto.ts`
- **Aplicación:**
  - `packages/application/src/use-cases/tareas-programadas.use-cases.ts`
  - `planificador.ts`
  - `describir-cron.ts`
  - sus tests
- **Infraestructura:**
  - `packages/infrastructure/src/db/schema/tarea-{programada,ejecucion}.schema.ts`
  - `repositories/tarea-programada.repository.ts`
  - `cron/evaluador-croner.ts`
  - el seed
  - `migrations/0008_kan235_tareas_programadas.sql`
  - `test/tarea-programada.repository.test.ts`
  - la dependencia `croner`
- **Backend:**
  - `apps/backend/src/lib/tareas-programadas.ts`
  - `jobs/correr-tarea.ts`, `jobs/*.ts`
  - `routes/tareas-programadas/`
  - `server/app.ts`
  - `config/env.ts`
- **Admin:**
  - `apps/admin-site/src/app/features/tareas-programadas/`
  - `core/models/tareas-programadas.models.ts`
  - `modulos.config.ts`
  - `app.routes.ts`
- **Base e infra:**
  - `DataBase/dbDiagram.sql`
  - `DataBase/init/` (regenerado)
  - `infra/docker-compose.prod.yml`
  - `infra/.env.example`
  - `infra/deploy/README.md`
  - `infra/deploy/crontab.ejemplo`
- **Docs:**
  - [desarrollo/TAREAS-PROGRAMADAS.md](../desarrollo/TAREAS-PROGRAMADAS.md)
  - arquitectura/MODELO-DE-DATOS.md
  - los README de backend, application e infrastructure

## Pendiente

- **Activarlo en QA,** con el OK de Samuel:
  1. Desplegar; el deploy aplica la migración.
  2. Poner `SCHEDULER_ENABLED=true`.
  3. Quitar del crontab las líneas de webhooks y particiones.

  Los pasos están en
  [TAREAS-PROGRAMADAS.md](../desarrollo/TAREAS-PROGRAMADAS.md#activarlo-en-qa-y-convivir-con-el-cron-del-droplet).
