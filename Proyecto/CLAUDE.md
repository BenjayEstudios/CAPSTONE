# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Cotizapp — multi-provider quotation/purchase ecommerce for food-industry SMEs (Duoc UC capstone project). Monorepo managed with **pnpm workspaces + Turborepo**. Full details in `README.md` and `docs/ARCHITECTURE.md` — read those before making non-trivial changes, they're kept up to date.

This `Proyecto/` directory is the repo root for development purposes. The parent `CAPSTONE/` repo also contains `Fase1/` (phase-1 course deliverables) — never modify anything under `Fase1/`.

## Commands

Run from `Proyecto/` (all proxy through Turborepo to every workspace):

```bash
pnpm dev          # all apps + packages in watch mode (needed for packages/* changes to reach apps/backend)
pnpm build
pnpm lint
pnpm check-types
pnpm test
```

Single package/app, via pnpm filter:

```bash
pnpm --filter=@cotizapp/backend dev        # backend on :8000
pnpm --filter=@cotizapp/ecommerce dev      # ecommerce on :4200
pnpm --filter=@cotizapp/admin-site dev     # admin-site on :4300
pnpm --filter=@cotizapp/backend test       # vitest run --passWithNoTests (same pattern in domain/application/infrastructure)
pnpm --filter=@cotizapp/ecommerce test     # ng test --watch=false
```

A single vitest file/case: `cd apps/backend && pnpm vitest run path/to/file.test.ts -t "test name"` (same for `packages/domain|application|infrastructure`).

Mobile (Flutter, not part of the pnpm workspace):

```bash
cd apps/mobile && flutter pub get && flutter run
flutter test                      # all tests
flutter test test/some_test.dart  # single file
```

Docker Compose (MySQL + backend + ecommerce + admin-site, hot-reload):

```bash
# compose reads apps/backend/.env, apps/ecommerce/.env and apps/admin-site/.env (all untracked).
# README mentions apps/backend/.env.example, but it is not in the repo — copy an existing .env or ask Infraestructura.
docker compose up
docker compose up -d backend      # recreate just one service after editing its .env
```

DB migrations (Drizzle, schema lives in `packages/infrastructure/src/db/schema`):

```bash
cd packages/infrastructure
pnpm db:generate   # generate SQL migration from schema
pnpm db:migrate     # apply against DATABASE_URL
```

Env vars: `apps/backend/.env` is read by the backend; the full list is the Zod schema in `apps/backend/src/config/env.ts` (only `DATABASE_URL` and `JWT_SECRET` are required; `DB_HOST`/`DB_PORT`/etc. are informational). `docker-compose.yml` overrides `DATABASE_URL` (host `mysql`), `UPLOADS_DIR`, `MAIL_DRIVER=consola` and `MAIL_OUT_DIR` for the backend container, so the `.env` values for those don't apply under Docker. The env schema defaults `PORT` to 3000, but the apps expect the backend on :8000 — set it in `.env`. Angular apps do **not** read `.env` — their dev config lives in `src/environments/environment.development.ts`, not `.env`.

## Architecture

Clean Architecture, strict dependency rule: `apps/backend → application → domain ← infrastructure`. `domain` is pure TypeScript and must never import from `infrastructure`, Drizzle, or MySQL.

```
packages/domain          entities, Zod DTOs, repository interfaces — no infra deps
packages/application     use cases; dependencies passed in via parameter/constructor (no DI container, no service locator)
packages/infrastructure  Drizzle schema + repository implementations (the only layer that knows about MySQL)
apps/backend             Fastify HTTP interface; routes are the composition root that wires a concrete repository + calls a use case
apps/ecommerce           Angular — single app serving both customers/SMEs and distributors (role-based routing/guards, shared session)
apps/admin-site          Angular 18 — internal site administration, separate deploy from ecommerce; features/ already has moderacion, usuarios, ordenes, liquidaciones, reembolsos, dashboard, roles, auditoria, catalogo, categorias, proveedores, plantillas-correo (KAN-234), tareas-programadas (KAN-235) (`features/README.md` maps each folder to its ticket; lazy routes, shell + login with 2FA step; `en-construccion` is no longer routed). Since 2026-12-12 the sidebar shows pending counters from `GET /admin/pendientes` (polled every 60 s), and "despublicar" a product = `producto.estado = 'archivado'` (`POST /productos/publicacion`, with reason, audited); the seed archives the categories in `CATEGORIAS_ARCHIVADAS` (Aseo y desechables, Frutas y verduras)
apps/mobile              Flutter — distributor-only (stats, visits, ratings); standard Flutter Clean Architecture (lib/features/<feature>/{data,domain,presentation}), Riverpod for DI/state
```

`apps/ecommerce` and `apps/admin-site` may import `@cotizapp/domain` directly (types/DTOs only, no server deps dragged in).

### Backend route convention

Routes are NOT registered with loose `app.get(...)`/`app.post(...)` calls. Each operation is a file exporting a Fastify `RouteOptions` object; a module's `index.ts` collects them into a `<modulo>Routes: RouteOptions[]` array; `src/routes/index.ts` merges all module arrays and registers them in a loop (`routes.forEach(r => app.route(r))`).

```
apps/backend/src/routes/
  categorias/
    list.ts      // listCategoriasRoute: RouteOptions
    create.ts    // createCategoriaRoute: RouteOptions
    index.ts     // categoriaRoutes: RouteOptions[]
  index.ts       // merges ...categoriaRoutes etc., registerRoutes(app)
```

Route handlers never contain business logic directly — they build a concrete repository from `request.server.db` and delegate to an `application` use case.

### Auth

Resolved entirely in `apps/backend` (neither `domain` nor `application` know a JWT exists), as composable Fastify `preHandler`s in `src/plugins/auth.ts`:
- `requireAuth` — verifies `Bearer <token>` against `JWT_SECRET`, populates `request.auth = { sub, organizacionId, rol }`, else 401.
- `requireRol(...roles)` — composes after `requireAuth`, checks `request.auth.rol` (from the JWT), else 403.
- `requirePermiso(...requisitos)` — the guard most admin routes use. Reads the user's role/state **from the DB, not the JWT**, and checks the `rol.permisos` matrix (levels `ninguno|parcial|total`; `{ codigo, minimo: "total" }` to require a level). Any one requirement satisfying is enough (OR). Errors are serialized by `src/lib/error-handler.ts`.
- Provider in review (KAN-259): a provider whose organization is `en_revision` can log in (`usuario.organizacion.estado` in login and `/auth/me`) but gets restricted access: `requirePermiso` reads the organization state from the DB and answers 403 `PROVEEDOR_EN_REVISION` (suspended provider: 403 `PROVEEDOR_SUSPENDIDO`); only routes using `requirePermisoEnRevision` (list/upload/download own documents, view/edit company profile) plus `/auth/me` let it through. `requireSesion` applies the same rule to routes that only need a session. `src/routes/proveedor-en-revision.test.ts` walks every registered route and fails if one escapes the whitelist. Provider documents are never public: `GET /proveedor/documentos/:id/archivo` (owner) and `GET /proveedores/:id/documentos/:documentoId/archivo` (admin, `aprobar_proveedor`) read them through `AlmacenArchivos.leer`.

Account rules (2026-12-12): RUT (mod 11, stored `12345678-5`), Chilean phone (stored `+56 9 1234 5678`) and the password policy (12–72 chars, upper, lower, digit, symbol) live once in `packages/domain/src/validaciones/reglas-cuenta.ts` (pure TS, no imports) and its Zod wrappers `dtos/validaciones.ts` (`rutSchema`, `telefonoSchema`, `claveNuevaSchema`), used by buyer/provider sign-up, password change/reset and admin users; login does **not** apply the policy. `apps/ecommerce` and `apps/admin-site` import that same file through the tsconfig alias `@cotizapp/reglas-cuenta` (they do not depend on the `@cotizapp/domain` package); the same mechanism gives them the provider document and bank catalogs (`@cotizapp/documentos-proveedor` → `entities/proveedor-documento.entity.ts`, `@cotizapp/bancos` → `entities/banco.entity.ts`, since the 12-12 integration). A file read through an alias must stay import-free. Password recovery (`POST /auth/recuperar` → 30-min single-use JWT link bound to an HMAC of `hash_clave`, `/restablecer-clave` in the ecommerce or, for internal users, the admin-site) and "Mi perfil" (`GET/PATCH /cuenta/perfil`, `POST /cuenta/contrasena`, `src/routes/cuenta/`) audit to `auditoria_log`.

Admin login lives in `src/routes/auth/` (`login-admin`, `me`, `mfa`): 2FA by email with a signed challenge. Mail goes through `src/lib/mail.ts` (`MAIL_DRIVER=consola` writes each message to `MAIL_OUT_DIR` instead of sending; `smtp` uses nodemailer with `SMTP_*`, Brevo or Gmail, see `docs/desarrollo/CORREO.md`). Since KAN-234 every system mail is built from an editable template in `plantilla_correo` (admin-site **Plantillas de correo**, `/plantillas-correo`, permission `cambiar_permisos`; catalog and default text in `CATALOGO_PLANTILLAS_CORREO` in domain); every mail is wrapped in the shared Cotizapp layout (`application/use-cases/correo-diseno.ts`: header with logo PNG, 600 px card, VML button, footer, plain-text version) and system-built blocks (`correo-bloques.ts`, e.g. `{{detalle_compra}}`, `{{boton_pedido}}`); with no row, an inactive row or a DB error, the catalog's default content is sent with the same layout, and the hard-coded text in `correos.ts` is only the last fallback, so a mail never stops going out (`docs/desarrollo/CORREO-DISENO.md`). `MAIL_REDIRIGIR_A` (demo/QA only) sends every mail to that inbox, or to up to 5 comma-separated inboxes (one send with all of them in "To"; parsed by `listaCorreosSchema` in domain), with `[para: <original>]` in the subject. The admin "Enviar prueba" (`POST /plantillas-correo/:clave/prueba`) takes `para` as a comma-separated string or an array (up to 5) and respects the redirect. Uploaded images go through `src/lib/storage.ts` (`STORAGE_DRIVER=local`, `UPLOADS_DIR`).

Apply by adding to a route's `preHandler: [...]` array — never a global hook with an exception list. `JWT_SECRET` is validated at startup via Zod (`src/config/env.ts`); the server refuses to start if missing rather than failing on first protected request.

### Reference implementation: `categoria`

`categoria` (GET/POST `/categorias`, create protected by `requireAuth` + `requirePermiso("crear_producto")`) is a complete, working example of all 4 layers wired together — use it as the template for any new entity (`producto`, `oferta`, `carro`, ...). Files, in the order they should be written:

1. `packages/domain/src/entities/categoria.entity.ts` — pure type
2. `packages/domain/src/dtos/categoria.dto.ts` — Zod schema shared between route and use case
3. `packages/domain/src/repositories/categoria.repository.ts` — repository interface (port)
4. `packages/application/src/use-cases/{listar,crear}-categoria.use-case.ts`
5. `packages/infrastructure/src/db/schema/categoria.schema.ts` — Drizzle table, 1:1 with `DataBase/dbDiagram.sql`
6. `packages/infrastructure/src/repositories/categoria.repository.ts` — `DrizzleCategoriaRepository implements CategoriaRepository`
7. `apps/backend/src/routes/categorias/{list,create,index}.ts`
8. Wired in `apps/backend/src/server/app.ts` / `src/routes/index.ts`

### Database

MySQL. Full ER model (DBML) in `DataBase/dbDiagram.sql` — the Drizzle schema under `packages/infrastructure/src/db/schema` is translated table by table (all tables used so far are in the schema dir; migrations `0000`–`0011` in `packages/infrastructure/migrations`; `0005` = provider API tables, KAN-228; `0006` = inventory tables, KAN-230; `0007` = `plantilla_correo`, KAN-234; `0008` = `tarea_programada`/`tarea_ejecucion`, KAN-235, plus hand-written SQL that inserts the 4 tasks and adds the `gestionar_tareas` permission to `rol.permisos`; `0009` (2026-12-12) = `proveedor_documento.tipo` `inicio_actividades` replaces `carpeta_tributaria` (hand-written: widen enum, move rows keeping their review, drop old value), `organizacion.tipo_cuenta_bancaria`, `liquidacion.tipo`/`comision_anticipo`/`corrida_id` and table `liquidacion_corrida`; `0010` (2026-12-12) = voided-line columns of `orden_linea` (`anulada_en`, `motivo_anulacion`, `detalle_anulacion`), generated as `0009_anulacion_lineas` in its branch and renumbered at the 12-12 integration); `0011` (2026-12-12) = table `liquidacion_solicitud` (early payout requests with admin approval) and `orden_envio.solicitud_anticipo_id` (reservation). `DataBase/init/01-schema.sql` + `02-seed.sql` bootstrap the Docker MySQL **only on an empty volume** (first start or after `docker compose down -v`). `01-schema.sql` is generated (never hand-edited) by `packages/infrastructure/scripts/generar-schema-init.sh`: it applies the migrations to a temp DB and dumps the exact schema (partitions, FULLTEXT, CHECKs, FKs) plus `__drizzle_migrations` rows, so a later `db:migrate` is a no-op; rerun it (`--probar` to verify) whenever a migration is added. The same script also runs `db:seed` on the temp DB and dumps it as `02-seed.sql` (same accounts as `docs/desarrollo/CUENTAS-DE-PRUEBA.md`); rerun it whenever a migration or the seed changes. Volumes created before 2026-12-08 have the old schema: recreate the DB (see `docs/desarrollo/DEMO-12-12.md`). The committed `docker-compose.override.yml` puts `mysql` behind the `local-db` profile: use `docker compose --profile local-db ...`. `env -u DATABASE_URL pnpm db:migrate` (defaults to `localhost:3306/cotizapp`) works against the local Docker DB. Seed users: `pnpm db:seed` in `packages/infrastructure`. Key entities: `organizacion`, `usuario`, `rol`, `categoria`, `producto`, `oferta` (`precio_unitario` is the price of one box; quantities and `minimo_compra` are in boxes — KAN-212), `carro`, `orden`, `orden_linea`, `orden_envio`, `documento_tributario`, `liquidacion` (simulated per-distributor payout split), `proveedor_documento`, `proveedor_cobertura`, `evento_analitico`, `auditoria_log`, `moderacion_caso`, `proveedor_api_token`/`proveedor_webhook`/`proveedor_webhook_entrega` (KAN-228), `inventario_stock`/`inventario_movimiento` (KAN-230, optional provider inventory), `plantilla_correo` (KAN-234, editable mail templates), `tarea_programada`/`tarea_ejecucion` (KAN-235, job schedule, lock and run history), `liquidacion_corrida` (2026-12-12, one row per payout run with its bank payroll Excel), `liquidacion_solicitud` (2026-12-12, early payout requests: pending/approved/rejected/cancelled). Required provider documents: `inicio_actividades`, `resolucion_sanitaria`, `vigencia` (names and help texts in `CATALOGO_DOCUMENTOS_PROVEEDOR`, domain); reviewing one (`PATCH /proveedores/:id/documentos/:documentoId/revision`) emails the provider (template `revision_documento_proveedor`, never blocks the review).

### Payments

Consumed only from `apps/backend` behind the `PasarelaPago` port (card data never touches our own backend); adapters in `packages/infrastructure/src/pagos`, selected with `PASARELA=paypal|webpay|simulada`; `PASARELAS=webpay,paypal` (KAN-233; overrides `PASARELA` when set, `simulada` is refused in production) enables several at once (first = default) and the buyer picks one at checkout (`GET /pagos/metodos`, `pasarela` in `POST /ordenes/:id/pago`); return, app form and refunds use the gateway that started the order's payment, inferred from the shape of `referencia_pasarela` (`pasarelaDeOrden`). `paypal` (Orders API v2 sandbox; charges in USD via `PAYPAL_CLP_POR_USD`, needs `PAYPAL_CLIENT_ID/SECRET`) is what is used while there is no Webpay business account; `webpay` is Webpay Plus; both flows are tested end to end. PayPal and Webpay also refund through `devolver` when a refund is issued (after the credit note is committed; the result is stored in `auditoria_log` as `devolucion_pasarela`). No native split from the gateway — the payout split across distributors is simulated in our own DB (`liquidacion` table). Settlement amounts: net = (subtotal + shipping) − commission − advance fee, NULL commission = 0 (advance fee only on `tipo = anticipada`). Since 2026-12-12 a provider can void lines of its shipment before dispatch (`POST /proveedor/ventas/:id/anular`, motive `sin_stock|producto_danado|error_precio|otro`): one transaction marks the `orden_linea` rows (`anulada_en`, `motivo_anulacion`, `detalle_anulacion`), lowers the shipment `subtotal`/`comision_monto` (so the later payout is already right) and cancels it if nothing is left; then the refund goes through the same `crearReembolso` (credit note linked to the shipment + gateway refund; shipping refunded only if everything was voided) and the buyer gets the `productos_anulados` mail. `orden` totals never change (they are what was charged; refunded = sum of credit notes). A provider can no longer `PATCH` its shipment to `cancelado` (409 `USAR_ANULACION`). Every shipment state change mails the buyer (`estado_pedido`, never breaks the change, audited as `correo_estado_envio`). Rules in `docs/decisiones/REEMBOLSOS-Y-ANULACIONES.md`, API in `docs/desarrollo/API-ORDENES-PROVEEDOR.md`.


Bank payroll and early payout (2026-12-12): every run that creates settlements (the weekly `liquidaciones` task, admin "Generar liquidaciones", or a provider's early payout) creates a `liquidacion_corrida` and its payroll Excel (rows built by `armarNominaPago` in application, written by `apps/backend/src/lib/nomina-pago.ts` behind the `GeneradorNominaPago` port; built on download, never stored), sent as an attachment (`CorreoSaliente.adjuntos`) to `LIQUIDACIONES_CORREO_BANCO` (env, up to 5 comma-separated; empty = not sent; template `nomina_liquidaciones`); admin downloads it at `GET /liquidaciones/corridas/:id/nomina`. Marking as paid stays manual. Early payout (with selection and admin approval since the 12-12 review): `GET /liquidaciones/anticipada[?envios=1,2]` (active provider) previews the chosen deliveries (eligible = delivered, unsettled and not reserved; the full `elegibles` list always comes back) with a tiered fee on the chosen sum defined only in domain (`TRAMOS_COMISION_ANTICIPO`/`comisionAnticipo`); `POST /liquidaciones/anticipada` `{ envios?, netoConfirmado }` does NOT settle: it creates a pending `liquidacion_solicitud` and reserves those deliveries (`orden_envio.solicitud_anticipo_id`, ignored by the weekly run), and emails internal users with `liquidar_proveedor` total (`solicitud_anticipo_admin`); the provider can cancel it. The admin (admin-site Liquidaciones → Solicitudes de anticipo, `GET/POST /liquidaciones/solicitudes...`, counter `anticipos` in `GET /admin/pendientes`) approves with `netoConfirmado` (settles through the same transaction logic as the weekly run, under the `liquidaciones` task lock `candadoDeTarea`, then corrida + payroll Excel; 409 `ACUMULADO_CAMBIO` with the new amounts if they changed) or rejects with a reason (frees the deliveries); the provider gets `anticipo_resuelto`. One open request at a time (pending request or unpaid early payout). Use cases in `application/use-cases/anticipos.use-cases.ts`. Rules in `docs/decisiones/LIQUIDACION-ANTICIPADA.md`, format in `docs/desarrollo/NOMINA-DE-PAGO.md`.

Backend jobs (KAN-235): `webhooks` (KAN-228: pending provider sale webhooks with exponential backoff, every minute), `liquidaciones` (weekly payouts), `vigencia-documentos` (provider document validity, daily) and `particiones` (monthly `evento_analitico` partitions). With `SCHEDULER_ENABLED=true` (default `false`, so local runs and tests execute nothing) an in-process scheduler (`crearPlanificador` in application, `apps/backend/src/lib/tareas-programadas.ts`) runs them on the cron expression + IANA zone stored in `tarea_programada`, rereading the table every `SCHEDULER_INTERVAL_MS` (30 s); a conditional-UPDATE lock in the DB makes two runners (two backends, or backend + system cron) never run the same task at once, and each run is logged in `tarea_ejecucion`. The admin-site **Tareas programadas** module (`/tareas-programadas`, permission `gestionar_tareas`: read with `parcial`, write with `total`) edits schedule and active flag, shows history and has **Ejecutar ahora**. The `pnpm --filter=@cotizapp/backend job:*` scripts (`job:liquidaciones`, `job:vigencia-documentos`, `job:webhooks`, `job:particiones`) still work by hand or from cron, taking the same lock; when the scheduler is enabled in QA, those lines come out of the droplet crontab (`docs/desarrollo/TAREAS-PROGRAMADAS.md`). `job:datos-de-prueba` (loads varied test orders/payments into a local DB; refuses non-local databases) is not a scheduled task.

### Price list with AI (KAN-236)

`POST /ofertas/importar-ia?simular=` (permission `publicar_precio_stock`, rate limited per user) takes the provider's price list as it is (JPG/PNG photo, PDF, `.txt`/`.csv` or pasted text), reads it behind the `ExtractorListaPrecios` port (domain) and matches rows to the catalog; `simular=true` only validates, and matched rows go through the Excel import (`importarOfertas`, KAN-227) with no rule changes. Adapters in `packages/infrastructure/src/ia`: `claude` (default, `@anthropic-ai/sdk`, needs `ANTHROPIC_API_KEY`; without it the feature is off and answers 503 `IA_NO_CONFIGURADA`; `IA_MODELO` overrides the default model) and `falso` (`IA_EXTRACTOR=falso`: reads text without AI and returns a sample list for photos/PDF, for local demos without a key; refused in production). The file is read in memory and never stored. Setup and cost in `docs/desarrollo/IA-LISTA-DE-PRECIOS.md`; UI is **Cargar lista con IA** in the ecommerce provider panel (Mis productos) and, since 2026-12-12, in the mobile app (Ofertas tab: camera, gallery, PDF or pasted text; `docs/cambios/2026-12-12-mobile-lista-con-ia.md`).

### Provider integration API (KAN-228)

`/integracion/v1` (routes in `src/routes/integracion/`) authenticates with a provider **API token** (`Bearer ctz_...`, issued from the provider panel, stored only as SHA-256) via the `requireTokenProveedor` preHandler — not the JWT — and sets `request.integracion` (the token's organization). Rate limited per token. Offer edits reuse `aplicarCambiosOferta` (same rules as `PATCH /ofertas/:id`). When an order is paid, `alPagar` in the payment return also enqueues a signed `venta.pagada` webhook per provider (`src/lib/integracion.ts`, never throws, does not wait for the network). Contract in `docs/desarrollo/API-PARA-PROVEEDORES.md`.

Offer editing rules live in one place in `packages/application/src/use-cases/ofertas.use-cases.ts`: `prepararCambiosValidados` (validates, writes nothing) and `guardarCambiosOferta` (writes the change + price/stock history + optional `auditoria_log` row in one transaction). `actualizarOferta` (`PATCH /ofertas/:id`; also "Igualar cupo" of the inventory, KAN-230, via its `opciones.auditoria`), `prepararCambiosOferta` (Excel import, KAN-227, `POST /ofertas/importar?simular=`) and `aplicarCambiosOferta` (API, KAN-228) are compositions of those two steps — don't duplicate the rules. The payment return (`confirmarRetornoPago`) has independent hooks, each in its own try/catch so none changes the payment result: `alAprobar` (DTE), `alPagar` (emails, then the `venta.pagada` webhook) and `alDescontarInventario` (KAN-230: records `venta_cotizapp` once per order in the inventory of providers that use it).

### Testing notes

Backend/packages use vitest. `apps/admin-site` and `apps/ecommerce` use Karma + Jasmine with `ChromeHeadlessCI` (`--no-sandbox`); `karma.conf.js` falls back to `/usr/bin/chromium` when `CHROME_BIN` is unset (Docker). Use `ng test --browsers=Chrome` to watch locally. Coverage (KAN-240): `pnpm test:coverage` (root or any workspace) runs the same tests with coverage into each `coverage/` (vitest `@vitest/coverage-v8`; Karma via `karma.coverage.conf.js`), `pnpm cobertura:resumen` prints the per-workspace table; CI runs `test:coverage` instead of `test` with no threshold, posts that table to the job summary and uploads the html as the `cobertura` artifact (`infra/README.md`).

### Hot-reload mechanics

`apps/backend` uses `tsx watch`. Since `packages/domain|application|infrastructure` are imported as compiled deps (not source), editing them requires Turborepo's `tsc -b --watch` (started by `pnpm dev`, not by `pnpm --filter @cotizapp/backend dev` alone) — `tsx watch` is configured to also watch their `dist/**`. Angular apps hot-reload via `ng serve`/Vite natively. `.env` changes are *not* picked up automatically — recreate the Docker service or restart the local process.

## Branching workflow

No separate `prod` branch — **`dev` is the deployed/production branch**. Per-person dev branches (`dev-benjaycosas`, `dev-sebamax`, `dev-smy`) → PR into `main` → once merged into `main`, a separate PR from `main` → `dev` ships it. Never push directly to `main` or `dev`.
