# Rol `admin_general` en todo el código y dashboard del editor de catálogo

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** KAN-223

## Qué cambió

### El rol administrador se llama `admin_general` en todas partes

El seed principal (`pnpm db:seed`, `packages/infrastructure/src/db/seed/`), las
cuentas de prueba, QA y mobile ya usaban `admin_general`, pero quedaban piezas
que comparaban contra `administrador` o lo creaban:

| Dónde | Antes | Ahora |
|---|---|---|
| `packages/application/src/use-cases/roles.use-cases.ts` (`ROL_ADMINISTRADOR`) | `"administrador"`: el bloqueo `BLOQUEO_ADMIN` (el rol administrador no puede perder `cambiar_permisos`) **no protegía** al `admin_general` del seed | `"admin_general"` |
| `apps/admin-site/.../roles/roles.util.ts` (`ROL_ADMIN`) | La celda bloqueada de la matriz de permisos no se marcaba para `admin_general` | `"admin_general"` |
| `apps/admin-site/.../core/models/auth.models.ts` (`ROL_ADMINISTRADOR`, usado por `SessionState.esAdministrador`) | `"administrador"` | `"admin_general"` |
| `packages/infrastructure/src/seed/seed.ts` (`pnpm db:seed:admin`) | Creaba el rol `administrador` | Crea `admin_general`; si encuentra el rol con el código antiguo, lo **renombra** en vez de crear otro |
| `DataBase/init/02-seed.sql` (arranque del MySQL de Docker) | Rol 1 = `administrador` | Rol 1 = `admin_general` |
| Comentarios de `routes/categorias/create.ts`, `update.ts` y `plugins/auth.ts`; `README.md`, `CLAUDE.md` | Decían que `POST /categorias` pide el rol `administrador` | Pide el permiso `crear_producto` (`requirePermiso`), como ya hacía el código |
| Tests de application, backend y admin-site | Usaban `administrador` como código de rol | `admin_general`, como en la base real |

**Qué seed es cuál:**

- **`pnpm db:seed`** (`src/db/seed/run.ts`) es el principal: vacía todas las
  tablas y carga la demo (las cuentas de
  [CUENTAS-DE-PRUEBA.md](../desarrollo/CUENTAS-DE-PRUEBA.md)). Lo usan local,
  QA y los tests de integración.
- **`pnpm db:seed:admin`** (`src/seed/seed.ts`) crea solo la organización
  interna, el rol administrador y un usuario con `SEED_ADMIN_EMAIL` /
  `SEED_ADMIN_PASSWORD`, sin borrar nada: es para una base sin demo.
- **`DataBase/init/02-seed.sql`** solo corre cuando el MySQL de Docker arranca
  con el volumen vacío; trae otras cuentas (clave `cotizapp123`) y lo
  reemplaza el primer `db:seed`.

### Dashboard del editor de catálogo

El editor de catálogo (`editor_catalogo`) no tiene permisos de órdenes, así
que no podía ver el dashboard (`GET /dashboard/resumen` pide
`ver_todas_ordenes` → 403). Ahora tiene uno propio, sin órdenes ni montos:

- **API:** `GET /dashboard/catalogo?mes=YYYY-MM`, protegido con
  `requirePermiso(...REQUISITOS_LECTURA_CATALOGO)` (`crear_producto`, o
  `cargar_imagenes` en total), el mismo requisito que leer el catálogo de
  administración. Lo ven `editor_catalogo` y `admin_general`; soporte no.
  Devuelve:
  - `saludCatalogo`: productos publicados sin imagen, sin ofertas publicadas y
    posibles duplicados (mismo EAN, o mismo nombre y formato normalizados), con
    un detalle de hasta 20 fichas. Es el mismo cálculo del dashboard del
    administrador, ahora en una función compartida (`saludCatalogo` en
    `dashboard.use-cases.ts`).
  - `busquedas`: búsquedas del mes, cuántas no devolvieron resultados, la tasa
    y los 10 términos sin resultado más buscados. Expone
    `AnaliticaRepository.terminosSinResultados` (KAN-143), que no tenía ruta,
    y agrega `AnaliticaRepository.resumenBusquedas` (conteo por el índice de
    `tipo_evento` y solo las particiones del mes).
- **admin-site:** el dashboard elige qué mostrar según la matriz de permisos
  de la sesión (`vistaDashboard` en `dashboard.util.ts`): quien ve órdenes ve
  el de la plataforma; quien gestiona catálogo sin ver órdenes ve el de
  catálogo (`DashboardCatalogoComponent`: cuatro indicadores, salud del
  catálogo y búsquedas sin resultado, con selector de mes); el resto, la
  bienvenida. Los paneles "Salud del catálogo" y "Búsquedas sin resultado"
  quedaron como componentes que comparten ambos dashboards.

## Por qué así

- **Se renombra el código del rol y no se agregan alias.** La decisión del
  2026-12-08 ([Alcance de cada rol](../decisiones/DECISIONES-CERRADAS.md#alcance-de-cada-rol-2026-12-08))
  fija `admin_general`. Aceptar los dos códigos dejaría la duda abierta; el
  script `db:seed:admin` renombra el rol antiguo para que ninguna base quede
  con el código viejo.
- **El dashboard se elige por permisos, no por código de rol.** Es la regla
  del proyecto ([Permisos por matriz](../decisiones/DECISIONES-CERRADAS.md#permisos-por-matriz-no-por-código-de-rol)):
  si mañana se le da `crear_producto` a otro rol, ve el dashboard de catálogo
  sin tocar código.
- **No se creó un permiso nuevo.** La matriz tiene 11 códigos fijos (seed,
  `CATALOGO_PERMISOS` del dominio y la pantalla de roles). El dashboard de
  catálogo solo lee datos del catálogo y búsquedas, lo mismo que ya habilita
  `crear_producto`.
- **Endpoint aparte y no un `/dashboard/resumen` recortado.** El resumen está
  hecho alrededor de las órdenes; uno propio deja claro qué ve cada rol y
  evita mandar montos a quien no debe verlos.

## Archivos

- `packages/application/src/use-cases/roles.use-cases.ts`, `dashboard.use-cases.ts` (+ tests)
- `packages/domain/src/entities/analitica.entity.ts`, `repositories/analitica.repository.ts`
- `packages/infrastructure/src/repositories/analitica.repository.ts`, `src/seed/seed.ts`, `test/analitica.repository.test.ts`, `README.md`
- `apps/backend/src/routes/dashboard/{index,resumen,catalogo}.ts`, `dashboard.test.ts`; comentarios en `routes/categorias/` y `plugins/auth.ts`; tests de rutas con el código de rol
- `apps/admin-site/src/app/features/dashboard/` (`dashboard-catalogo.component.*`, `salud-catalogo.component.*`, `busquedas-sin-resultado.component.*`, `dashboard.util.ts`, `dashboard.service.ts`, specs), `core/models/{auth,dashboard}.models.ts`, `features/roles/roles.util.ts`, specs de sesión y guards
- `DataBase/init/02-seed.sql`
- `README.md`, `CLAUDE.md`, `apps/backend/README.md`, `apps/admin-site/README.md`, `docs/desarrollo/CUENTAS-DE-PRUEBA.md`

## Pendiente

- `DataBase/init/02-seed.sql` tiene otra matriz para soporte (sin
  `aprobar_proveedor`) y otras cuentas que el seed principal. Solo se cambió el
  código del rol; si se quiere alinear del todo, conviene generarlo desde
  `db:seed`.
- Si alguna base fuera de local y QA se creó con `db:seed:admin` antes de este
  cambio, tiene el rol `administrador`: correr `pnpm db:seed:admin` otra vez lo
  renombra.
