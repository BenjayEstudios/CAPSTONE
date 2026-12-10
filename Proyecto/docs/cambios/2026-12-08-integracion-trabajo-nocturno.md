# Integración del trabajo nocturno en `noche-integrada`

**Fecha:** 2026-12-08 · **Épicas:** KAN-85 a KAN-88 · **Rama:** `noche-integrada`
(local, creada desde `dev-smy-noche` en `2b2bfb8`, que ya traía KAN-201 y
KAN-212)

## Qué se juntó

Merges con `--no-ff`, sin rebase, en este orden:

| Merge | Rama | Qué trae |
|---|---|---|
| `baf3b25` | `noche-backend` (10 commits) | KAN-217 (aprobar proveedor cierra su caso), correcciones de API para mobile (`/ordenes` por fecha, nombre del proveedor, `/auth/me` con organización), KAN-218 (estadísticas por comuna y días de Chile), KAN-148 (pago Webpay desde mobile y devolución por Webpay), KAN-215 (courier vía Envíame y seguimiento en las apps), APK contra QA |
| `967d6a3` | `noche-admin` (7 commits) | KAN-223, KAN-220, KAN-221, índices 0004, KAN-208/225 (evidencias, demo, esquema de arranque), KAN-211 |
| `29e885f` | `noche-infra` (5 commits) | KAN-224 (helmet), KAN-222 (`fotos:off`), KAN-160 (respaldos), KAN-162 (hardening), KAN-163 (monitoreo y logs) |
| `2b99842` | `dev-smy-noche` | KAN-213 (alerta al proveedor cuando su precio supera al más barato) |
| `d3fa680` | `noche-infra` | KAN-222 (atribución CC BY-SA visible en las fotos) |

Más dos commits de integración: `b847f05` y `4f58791` (abajo).

## Conflictos y cómo se resolvieron

Siempre se conservaron los cambios de ambos lados.

- **`docs/cambios/README.md`** (en los cinco merges): todas las filas del
  2026-12-08, lo último integrado arriba.
- **`apps/mobile/API_CONTRACT.md`**:
  - `/auth/me` y `/estadisticas/proveedor` quedaron como resueltos (backend);
  - la nota de cantidades en cajas quedó resuelta por KAN-212. Se descartó la
    "decisión abierta" que traía `noche-backend`, porque el precio por caja ya
    está decidido e implementado en la base;
  - en la ficha, las líneas de precio de KAN-212 (`precioPorUnidad`,
    `precioNormalizado` corregido, `minimoCompra` en cajas) más
    `imagenAtribucion` de KAN-222.
- **`docs/epicas/EPICA-KAN-86-admin-site.md`**: la tabla nueva por ticket
  (KAN-211), con el detalle de KAN-120 que agregó `noche-backend` (búsqueda
  por folio, historial, PDF y devolución por la pasarela).
- **`CLAUDE.md`**: el párrafo de base de datos de `noche-admin` (migraciones
  `0000`–`0004`, script de arranque, override de compose) con la definición
  de `oferta` de KAN-212 (`precio_unitario` es el precio de una caja).
- **`apps/backend/src/server/app.ts`**: los dos imports (`crearServicioCourier`
  de KAN-215 y `opcionesLoggerFastify` de KAN-163). El resto (helmet, courier,
  pasarela) se mezcló solo.
- **`docs/desarrollo/README.md`** y **`packages/infrastructure/README.md`**:
  filas y comandos de los dos lados (DEMO-12-12, METABASE, FOTOS-DE-PRODUCTOS;
  `generar-schema-init.sh` y `fotos:off`).
- **`apps/ecommerce/.../producto.component.ts`** y
  **`apps/mobile/.../domain/producto.dart`**: imports del precio por caja
  (KAN-212) más los de la atribución de la foto (KAN-222). El código de precios
  que manda es el de KAN-212.
- **Sin conflicto**, pero revisados: `orden.repository.ts`
  (`registrarResultadoPago` mantiene la marca de conversión de KAN-220 junto al
  orden por fecha de `noche-backend`), `analitica.repository.ts`, `env.ts`,
  `.env.example` y `pnpm-lock.yaml` (`pnpm install --frozen-lockfile` pasa sin
  cambios).

## Correcciones de la combinación

- `b847f05`:
  - dos tests nuevos de `noche-backend` (`login-admin.use-case.test.ts` y
    `reembolsos/devolucion.test.ts`) usaban el código de rol `administrador`,
    que KAN-223 unificó en `admin_general`;
  - `pedidos_flujo_test.dart`: con el precio por caja y el seguimiento del
    courier, el detalle del pedido crece y "Calificar a FrigoSur" quedaba
    fuera de la pantalla del test. Se agregó `ensureVisible` antes del tap.
- `4f58791`:
  - `scripts/generar-schema-init.sh` ahora también corre `db:seed` en la base
    temporal y vuelca `DataBase/init/02-seed.sql`: el seed de arranque de
    Docker es el actual, con precio por caja y las cuentas de prueba;
  - la guía de la demo y la matriz de evidencias quedaron al día (objetivo 5
    completo; objetivo 6 con los scripts de infraestructura listos y falta
    activarlos en el droplet).

## Verificación

En `Proyecto/`, después del último merge:

| Paso | Resultado |
|---|---|
| `pnpm install --frozen-lockfile`, `flutter pub get` | ok |
| `pnpm check-types` | 9/9 |
| `pnpm lint` | 5/5 |
| `pnpm build` | 6/6 |
| `pnpm test` (infrastructure con `DATABASE_URL` a `cotizapp_integrada`) | domain 7, application 383, infrastructure 147, backend 171, ecommerce 144, admin-site 157: todo en verde, incluido el test de `EXPLAIN` |
| `flutter analyze` | sin issues |
| `flutter test` | 148 en verde |
| `bash scripts/generar-schema-init.sh --probar` | 01 y 02 cargan; el migrador del deploy reporta 5 aplicadas y 0 pendientes; 9 usuarios, 11 órdenes y 2.002 eventos; 3 FULLTEXT |
| `drizzle-kit generate` | "No schema changes": el tipo de `imagenes` de KAN-222 no pide migración |

`cotizapp_integrada` se creó con root en la MySQL local de Docker
(`db:migrate`, `db:particiones` y `db:seed`). La base `cotizapp` no se tocó.

## Segunda integración: correcciones del recorrido (2026-12-09)

Sobre `0bfcd99`, con `--no-ff`:

| Merge | Rama | Qué trae |
|---|---|---|
| `19aba74` | `fix-web` (10 commits) | Seed con documento de vigencia y documentos aprobados (y `02-seed.sql` regenerado); estado de la orden (`despachada` solo con todos los envíos fuera); días de Chile en ventas, demanda y dashboards; seguimiento en el panel web del proveedor; carro; `pasarela` de la orden y `envios[].courier`; correcciones del ecommerce. [Entrada](2026-12-09-correcciones-del-recorrido-web.md) |
| `12ec4dd` | `fix-app` (7 commits) | Admin-site (categoría en la ficha, aviso sin permiso, contraste de KPIs, fechas es-CL, selectores de mes propios) y mobile (medios de pago como la web, "Ahorras $X", Mis pedidos al volver del pago). [Entrada](2026-12-09-correcciones-del-recorrido-app.md) |

**Conflictos:**

- `docs/cambios/README.md`: las dos filas del 2026-12-09.
- `apps/mobile/API_CONTRACT.md`: quedó la versión de `fix-web`, con
  `pasarela` ✅, `envios[].courier`, el criterio para pedir el seguimiento,
  el estado de la orden, el medio de pago y las guías por emisor. Se descartó
  el "⏳ pasarela" de `fix-app`.
- `fix-web` no tocó `apps/admin-site`. En el dashboard del admin conviven los
  meses en hora de Chile del backend (`dashboard.use-cases.ts`, `fix-web`) y
  los selectores de mes propios del admin-site (`app-selector-mes`,
  `fix-app`): se mezclaron sin conflicto.

**Ajustes de mobile** (`fcbffce`, "Integración: …"):

- `fake_backend.dart`: `estadoOrdenDesdeEnvios` con la regla nueva del
  backend: `despachada` solo si todos los envíos activos salieron; con uno
  pendiente, `en_preparacion`. El detalle del fake manda `envios[].courier`
  (los despachos despachados o entregados) y la orden manda `pasarela`
  (`webpay` si se pagó con tarjeta).
- `EnvioOrden` parsea `envios[].courier`. `SeguimientoCourier`, que usan el
  comprador y el distribuidor, pide `GET /ordenes/envios/:id/seguimiento`
  solo si `courier` no es `null`, o si la API no manda el campo.
- `etiquetaMedioPago`: el parseo de `pasarela` ya coincidía con el backend
  (`webpay | paypal | simulada | null`). Sin `pasarela` ahora dice "Tarjeta
  de crédito o débito", como la web y el contrato; antes asumía Webpay.
- Tests nuevos en `test/features/ordenes/integracion_envios_test.dart`.

**Esquema y seed de arranque:** `fix-web` ya traía `02-seed.sql`
regenerado con su seed. `generar-schema-init.sh --probar` lo confirma:
5 migraciones aplicadas y 0 pendientes, 9 usuarios, 11 órdenes y 2.002
eventos. La nueva corrida solo cambiaba hashes bcrypt y fechas
`CURRENT_TIMESTAMP`, así que se dejó el archivo commiteado.

**Verificación**, con `cotizapp_integrada` re-sembrada (`db:migrate`,
`db:particiones` y `db:seed`):

| Paso | Resultado |
|---|---|
| `pnpm check-types` | 9/9 |
| `pnpm lint` | 5/5 |
| `pnpm build` | 6/6 |
| `pnpm test` | domain 7, application 388, infrastructure 151, backend 171, ecommerce 149, admin-site 168 |
| `flutter analyze` | sin issues |
| `flutter test` | 157 |
| `drizzle-kit generate` | sin cambios de esquema |

## Archivos

Los de las ramas integradas, más `docs/cambios/README.md`,
`docs/evidencias/MATRIZ-OBJETIVOS-EVIDENCIAS.md` (conteos de tests) y esta
entrada.
