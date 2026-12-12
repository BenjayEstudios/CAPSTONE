# Cobertura de pruebas en CI

**Fecha:** 2026-12-11 · **Épica:** KAN-88 (plataforma) · **Ticket:** KAN-240 ·
**Rama:** `dev-benjaycosas`

## Antes

El job Node del CI corría todas las pruebas (`turbo run test`), pero nadie
sabía cuánto código cubrían. Las apps Angular ya tenían `karma-coverage`
instalado sin usarlo, y vitest no tenía proveedor de cobertura.

## Qué cambió

- **`pnpm test:coverage` en cada app y paquete con pruebas.** Corre las
  mismas pruebas que `pnpm test` y deja el reporte en su carpeta `coverage/`
  (ignorada por git): resumen en consola, `coverage-summary.json` y html.
  - **vitest** (domain, application, infrastructure y backend):
    `@vitest/coverage-v8` 3.2.7, la misma versión de vitest, sobre `src/**`.
    Las opciones van en el script; no se agregó un archivo de config.
  - **Karma** (ecommerce y admin-site): `ng test --code-coverage` con
    `karma.coverage.conf.js`. En admin-site parte de su `karma.conf.js`. En
    ecommerce, que no tiene `karma.conf.js`, repite lo de la config por
    defecto de Angular. `pnpm test` no cambió en ninguna de las dos.
  - En la raíz: tarea `test:coverage` en `turbo.json` y los scripts
    `test:coverage` y `cobertura:resumen`.
- **CI (`.github/workflows/ci.yml`, job Node):**
  - corre `test:coverage` en lugar de `test`;
  - `infra/resumen-cobertura.mjs` agrega al resumen del job una tabla por app
    y paquete con líneas, sentencias, funciones y ramas;
  - el html se sube como artifact `cobertura` (14 días).
  - Los dos pasos nuevos corren aunque algo falle y no hacen fallar el job.
- **Prueba de `kpisPlataforma`** (`infrastructure`,
  `analitica.repository.test.ts`): ahora cuenta los eventos esperados dentro
  del mismo rango que mide, no todos los de la base.

## Por qué así

- **Sin umbral, como pide el ticket ("sin bloquear al principio").** Primero
  hay que ver la línea base. Fijar un mínimo ahora habría frenado PRs justo
  antes de la demo. Una prueba que falla sí sigue haciendo fallar el job,
  igual que antes.
- **`test:coverage` reemplaza a `test` en el CI, no se suma.** Son las mismas
  pruebas; correrlas dos veces solo alarga el job.
- **`pnpm test` queda igual** para el trabajo diario y para quien no quiera
  esperar el reporte.
- **La prueba de `kpisPlataforma`** fallaba en local apenas alguien usaba la
  app: comparaba las cifras de septiembre y octubre con todos los eventos de
  la base. Un evento de hoy de El Fogón la hizo fallar al medir.

## Línea base (2026-12-11)

Medida en local con `pnpm test:coverage`, con el MySQL local y el seed:

| App o paquete | Líneas | Funciones | Ramas | Pruebas |
|---|---:|---:|---:|---:|
| `packages/domain` | 12,6 % | 68,2 % | 70,4 % | — |
| `packages/application` | 95,0 % | 95,3 % | 91,5 % | — |
| `packages/infrastructure` | 63,1 % (28,6 % en CI) | 77,6 % | 82,7 % | 211 |
| `apps/backend` | 81,6 % | 85,9 % | 88,1 % | 221 |
| `apps/ecommerce` | 91,6 % | 84,9 % | 71,0 % | 243 |
| `apps/admin-site` | 86,7 % | 83,0 % | 70,5 % | 201 |
| **Total** | **77,8 %** (66,9 % en CI) | 84,8 % | 82,4 % | |

- **`infrastructure` en el CI:** sin MySQL se saltan 116 de sus 211 pruebas,
  que son las de integración (`describeDb`). Por eso ahí mide 28,6 % de
  líneas y el total baja a cerca de 66,9 %.
- **`domain`:** casi todo son tipos y esquemas Zod. Se prueban desde
  application y backend, que importan el `dist/` compilado y no suman a
  `domain`.

## Siguiente paso (no incluido)

Con algunas corridas del CI a la vista, fijar un umbral por paquete apenas
bajo la cifra de ese momento, para que no baje. Ese umbral va en las
opciones de cada `test:coverage`: `--coverage.thresholds.lines` en vitest y
`check` en `coverageReporter` en Karma.

## Archivos

- `.github/workflows/ci.yml`.
- `Proyecto/package.json`, `turbo.json`, `pnpm-lock.yaml` y `.gitignore`
  (`coverage/`).
- `Proyecto/infra/resumen-cobertura.mjs` (nuevo) e `infra/README.md`
  (sección CI/CD).
- `package.json` de domain, application, infrastructure y backend.
- `apps/ecommerce/karma.coverage.conf.js` y
  `apps/admin-site/karma.coverage.conf.js` (nuevos), y sus `package.json`.
- `packages/infrastructure/test/analitica.repository.test.ts`.
- READMEs de las 6 apps y paquetes, y `CLAUDE.md`.
