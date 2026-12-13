# Integración del segundo lote del 12-12

- **Fecha:** 2026-12-12
- **Épicas:** KAN-85, KAN-86, KAN-87, KAN-88
- **Tickets:** los de cada rama (ver sus entradas); KAN-236 en la app
- **Rama:** `integracion-1212-b`, local. No se subió: la sube el agente git.

## Punto de partida

- La rama se creó desde `dev-smy` (`f9f43c5`: `6ea0125` más el guion
  detallado).
- Encima se fusionó `main` de origin (`ab29c37`, el merge del PR #42). Fue
  trivial: solo traía ese commit de merge.
  - En este worktree, `origin/main` no queda como referencia local después
    del `fetch`, así que se fusionó por hash (`git fetch origin main` y
    `git merge ab29c37`). Por eso el mensaje dice "Merge commit 'ab29c37'".
- QA ya tenía desplegadas las migraciones `0000`–`0010` (PR #42 y #43).
- Las tres ramas del lote parten de `e9b3216`, el cierre de la
  [primera integración](2026-12-12-integracion-revision-12-12.md).

## Qué se integró

Se fusionaron en este orden, cada una con un merge `--no-ff`:

| Orden | Rama | Commit | Qué trae | Entrada |
|---|---|---|---|---|
| 1 | `worktree-agent-a0b79d701dab39533` | `b56d071` | Depósito anticipado con selección de entregas y aprobación del admin, en ecommerce, admin y app. Plantillas `solicitud_anticipo_admin` y `anticipo_resuelto`, y arreglos de `job:datos-de-prueba`. **Migración `0011_anticipo_solicitudes`** | [entrada](2026-12-12-anticipo-con-seleccion.md) |
| 2 | `worktree-agent-a4bcc1b273060c6a6` | `585b9fe` | La tienda pasa a la portada (`/`), con una franja de bienvenida que se puede cerrar. Nueva página `/como-funciona`; `/tienda` redirige a `/` | [entrada](2026-12-12-tienda-en-portada.md) |
| 3 | `worktree-agent-a93e00a5f6b7b74cd` | `2f8e463` | App mobile: "Cargar lista con IA" con la cámara, la galería, un PDF o texto (`image_picker`, `file_picker`, `AndroidManifest`) | [entrada](2026-12-12-mobile-lista-con-ia.md) |

## Conflictos

- **Solo hubo uno, y en las tres fusiones:** `docs/cambios/README.md`. Se
  conservaron todas las filas.
- **El resto lo fusionó git solo**, y las suites lo confirman:
  - `CLAUDE.md`, que queda con migraciones `0000`–`0011`;
  - en la app mobile, `fake_backend.dart`, `API_CONTRACT.md`, `README.md` y
    `features/README.md`, que tocaron tanto el anticipo como la IA;
  - `apps/ecommerce/README.md`, que tocaron el anticipo y la portada.

## Migración

- **`0011_anticipo_solicitudes`:**
  - tabla nueva `liquidacion_solicitud`, con PK;
  - columna nueva `orden_envio.solicitud_anticipo_id`.
- **Quedan 12 migraciones, `0000`–`0011`.**
- **`pnpm db:generate`:** "No schema changes, nothing to migrate".
- **`generar-schema-init.sh --probar`:** 12 aplicadas y 0 pendientes.
  - `01-schema.sql` sale igual al de la rama del anticipo.
  - `02-seed.sql` se regeneró. Solo cambian los hashes de bcrypt y las fechas.

## Cómo se probó

Contra una base propia en el MySQL de Docker (`cotizapp_integ1212c`, migrada
y sembrada, borrada al terminar):

| Qué | Resultado |
|---|---|
| `pnpm install --frozen-lockfile`, `lint`, `check-types`, `build` | verdes |
| domain | 57 tests |
| application | 628 tests |
| infrastructure (contra la base local) | 250 tests |
| backend | 281 tests |
| ecommerce (Karma) | 341 tests |
| admin-site (Karma) | 307 tests |
| `flutter analyze` | sin issues |
| `flutter test` | 295 tests (+4 omitidos) |
| `flutter build apk --debug` | compila con los plugins nuevos |

**`job:datos-de-prueba`.** Ahora funciona contra la base local, con dos
condiciones:

- El backend tiene que estar levantado en `API_URL`, por defecto
  `localhost:8000`.
- El job necesita `JWT_SECRET`, `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD`
  en el entorno.

Cargó CM-90012 a CM-90019 con las cuentas `qa-*@cotizapp.test`, 2
liquidaciones del día, 2 proveedores en moderación y 24 eventos.

**Prueba real.** Backend en `:8000`, ecommerce en `:4200` y admin en `:4300`:

- **Portada:** `/` muestra la tienda con la franja de bienvenida, también a
  390 px. `/como-funciona` responde y `/tienda` redirige a `/`.
- **Anticipo, de punta a punta:**
  - **Datos de partida.** El Fogón compró y pagó con la pasarela simulada
    (CM-90020 y CM-90021). Los Andes marcó como entregados sus dos envíos.
  - **Solicitud del proveedor.** En **Liquidaciones**, Los Andes abrió el
    depósito anticipado y vio los dos envíos elegibles. Dejó marcado solo
    CM-90021: "1 de 2 marcadas", recibe $38.091 después de la comisión de
    $3.000. Confirmó y la solicitud quedó "Pendiente de aprobación", con la
    entrega reservada.
  - **Aviso al admin.** El menú dice "Liquidaciones, 4 liquidaciones por
    pagar y 1 solicitud de anticipo".
  - **Aprobación.** En **Solicitudes de anticipo**, el detalle de la #3 muestra
    bruto, comisiones y neto. El admin aprobó y la solicitud quedó
    "Aprobada", con "Ver liquidación #22". La liquidación aparece en
    `/liquidaciones?tipo=anticipada`.
  - **Vuelta al proveedor.** En su historial, la solicitud figura como
    "Aprobada" y tiene su liquidación anticipada.
- Sin errores en la consola del navegador. Las capturas quedaron en el
  scratchpad de la sesión (`integracion-b/`).

## Pendiente

- **QA:** el deploy aplica la `0011`; QA hoy está en `0010`.
- **Variables:** la app mobile no necesita nada nuevo. Los permisos de cámara
  y de archivos van en el `AndroidManifest` de la rama.
- **APK:** hay que generar el de la demo con estos plugins. Solo se compiló
  el debug.
