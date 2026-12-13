# Matriz de objetivos y evidencias de cumplimiento

**Ticket:** KAN-208 · **Actualizada:** 2026-12-11 · **Fuente de los
objetivos:** informe final de Fase 2
(`Fase 2/2.Evidencias Grupales/2.6_GuiaEstudiante_Fase 2_Informe Final Proyecto APT.docx`,
sección 2) y diapositiva 3 del guion de Fase 3
(`Fase 3/Cotizapp-Guion-Presentacion.pdf`).

Rutas relativas a `Proyecto/` salvo que digan `Fase 2/`, que está en la raíz
del repo. QA: <https://cotizapp.duckdns.org> (ecommerce),
<https://admin.cotizapp.duckdns.org> (administración) y
<https://cotizapp.duckdns.org/api/health-check> (API). Las cuentas están en
[CUENTAS-DE-PRUEBA.md](../desarrollo/CUENTAS-DE-PRUEBA.md); acá no se copian.

Estado: ✅ completo · 🔄 parcial · ⏳ pendiente.

## Resumen

| # | Objetivo | Estado |
|---|---|---|
| G | Cotizar, comparar y comprar a varios distribuidores en una sola transacción, web y móvil, con herramientas para el distribuidor | 🔄 Flujo completo en web y API; la validación con usuarios está pendiente |
| 1 | Base de datos relacional en MySQL | ✅ |
| 2 | Ecommerce web para clientes y proveedores | ✅ |
| 3 | Página de administración | ✅ |
| 4 | Carro multiproveedor, pago único y reparto simulado | ✅ (pasarelas en sandbox, como define el alcance) |
| 5 | App móvil para clientes y distribuidores | ✅ Ambos perfiles; pago con Webpay desde la app y vuelta a la app desde el 2026-12-08 (KAN-148) |
| 6 | Despliegue con contenedores, CI/CD, seguridad y respaldos | 🔄 Despliegue, CI/CD, HTTPS y cabeceras de seguridad listos; respaldo diario y vigilancia activos en QA desde el 2026-12-10; falta el hardening, la copia fuera del droplet y el simulacro de restauración |
| 7 | Validación funcional y de usabilidad con usuarios piloto | 🔄 1.570 pruebas automatizadas y E2E en CI; usabilidad ⏳ |

## Tests y CI (evidencia transversal)

Conteo del 2026-12-11 por la tarde en `dev-smy` (`c794486`, con KAN-233 a
KAN-236 y el diseño de los correos), un caso por `it()`/`test()`, corriendo cada suite: `vitest run`
(domain, application, backend, e infrastructure contra una base local propia
con el seed), `ng test` y `flutter test`. Todas pasan. **1.570 pruebas, 222
archivos**:

| Paquete | Archivos de prueba | Tests | Qué prueba |
|---|---|---|---|
| `packages/domain` | 3 | 13 | Validaciones del dominio |
| `packages/application` | 44 | 526 | Casos de uso con dobles (reglas de negocio) |
| `packages/infrastructure` | 36 | 209 | Repositorios contra MySQL con el seed, `EXPLAIN`, particiones, `fotos:off`. En CI se saltan los de MySQL porque no hay base |
| `apps/backend` | 38 | 220 | Rutas Fastify: permisos (401/403), validación y respuestas |
| `apps/ecommerce` | 33 | 193 | Karma + Jasmine |
| `apps/admin-site` | 30 | 203 | Karma + Jasmine |
| `apps/mobile` | 38 | 206 | `flutter test` (204 pasan y 2 se saltan sin backend local) |

- **CI:** `.github/workflows/ci.yml` (raíz del repo) en cada pull request:
  `check-types`, `lint`, `test` y `build` con Turborepo; **E2E con Newman**
  (MySQL 8.4 limpio, `db:migrate`, `db:seed`, backend con
  `PASARELA=simulada` y `pnpm e2e` sobre
  `docs/desarrollo/postman/flujo-compra.postman_collection.json`); y
  `flutter analyze` + `flutter test` cuando cambia mobile.
- **Despliegue:** `.github/workflows/deploy-dev.yml` (push a `dev`): imágenes
  en GHCR, migraciones y deploy por SSH. Respaldo en Oracle Cloud:
  `deploy-oracle.yml`.
- **Bitácora:** [../cambios/](../cambios/README.md), una entrada por cambio,
  con fecha, ticket y motivo.

## Objetivo general

Que una pyme del rubro alimenticio cotice, compare y compre a varios
distribuidores en una sola transacción, desde la web o el celular, y que el
distribuidor tenga herramientas de gestión y estadísticas.

- **Construido:** tres clientes (ecommerce Angular, administración Angular,
  app Flutter) sobre una API Fastify propia, monorepo con Clean Architecture
  ([../arquitectura/](../arquitectura/README.md)).
- **Evidencia:** el recorrido completo en QA (ver
  [DEMO-12-12.md](../desarrollo/DEMO-12-12.md)); el E2E de Newman que en cada
  PR hace registro → carro con dos proveedores → orden → pago → envíos.
- **Planificación:** épicas KAN-85 a KAN-88 en Jira
  ([../epicas/](../epicas/README.md), export en [../jira/](../jira/README.md));
  carta Gantt [GANTT-COTIZAPP.xlsx](../epicas/GANTT-COTIZAPP.xlsx) /
  [.png](../epicas/GANTT-COTIZAPP.png) / [.pdf](../epicas/GANTT-COTIZAPP.pdf);
  actas semanales de Fase 2 (`Fase 2/3.Evidencias Proyecto/3.Documentos de Gestión/Acta_001` a `Acta_009`)
  y [acta del 07-12](../negocio/ACTA-REUNION-2026-12-07.md).

## 1. Base de datos relacional en MySQL ✅

Catálogo multidistribuidor, precios por volumen y usuarios con roles.

| Construido | Evidencia verificable |
|---|---|
| 30 tablas en Drizzle, 1:1 con el DBML | `packages/infrastructure/src/db/schema/`, `DataBase/dbDiagram.sql`; diseño de Fase 2: `Fase 2/3.Evidencias Proyecto/2. Documentos de Diseño/5.Modelo de BDD.drawio` y `dbDiagram-Script.sql` |
| Migraciones versionadas `0000`–`0008` | `packages/infrastructure/migrations/`; tabla en [MODELO-DE-DATOS.md](../arquitectura/MODELO-DE-DATOS.md) |
| CHECK, FULLTEXT, particiones mensuales, índices revisados con `EXPLAIN` | `test/restricciones.test.ts`, `test/particiones.test.ts`, `test/analitica.repository.test.ts`; [índices 0004](../cambios/2026-12-08-indices-evento-analitico.md) |
| Roles y permisos en la base (matriz `rol.permisos`) | seed `src/db/seed/catalogo.ts`; [decisión](../decisiones/DECISIONES-CERRADAS.md) "Permisos por matriz" |
| Datos semilla coherentes para demo y tests | `pnpm db:seed`; [datos semilla](../cambios/2026-10-23-datos-semilla.md), [datos de QA](../cambios/2026-11-20-datos-de-qa.md) |

## 2. Ecommerce web para clientes y proveedores ✅

Registro, catálogo, búsqueda y comparador con filtros por precio, distribuidor y calificación.

| Construido | Evidencia verificable |
|---|---|
| Registro e ingreso, catálogo, búsqueda, ficha con comparador | `apps/ecommerce/src/app/features/{cuenta,catalogo,producto}`; entradas [registro](../cambios/2026-11-20-ecommerce-registro-e-ingreso-de-comprador.md), [búsqueda](../cambios/2026-11-20-ecommerce-catalogo-y-busqueda.md), [comparador](../cambios/2026-11-20-ecommerce-ficha-y-comparador.md); QA: buscar "aceite" |
| Panel del proveedor: dashboard, ofertas, "cómo se compara tu precio", órdenes, clientes, demanda, perfil, cobertura, documentos, liquidaciones | `apps/ecommerce/src/app/features/proveedor`; 12 entradas del 2026-11-20 (KAN-100 a 111) en [../cambios/](../cambios/README.md); [EPICA-KAN-85](../epicas/EPICA-KAN-85-ecommerce-web.md) (24 tickets ✅) |
| Mockups de Fase 2 | `Fase 2/3.Evidencias Proyecto/2. Documentos de Diseño/Mockups/CompraMejor Cliente.html` y `CompraMejor Proveedor.html` |

## 3. Página de administración ✅

Catálogo maestro, categorías y usuarios (y más de lo comprometido).

| Construido | Evidencia verificable |
|---|---|
| Login con 2FA TOTP, shell por permisos | `apps/admin-site/src/app/features/{login,shell}`; [2FA](../cambios/2026-11-18-2fa-totp-para-internos.md); QA: <https://admin.cotizapp.duckdns.org> |
| Catálogo maestro, categorías, usuarios, roles y permisos (matriz editable) | `features/{catalogo,categorias,usuarios,roles}`; tests `roles.service.spec.ts`, `apps/backend/src/routes/roles/roles.test.ts` |
| Dashboard por rol, proveedores (aprobación), moderación, órdenes, reembolsos, liquidaciones, auditoría | `features/{dashboard,proveedores,moderacion,ordenes,reembolsos,liquidaciones,auditoria}`; [dashboard del editor y rol `admin_general`](../cambios/2026-12-08-rol-admin-general-y-dashboard-del-editor.md), [KPIs y conversión real](../cambios/2026-12-08-conversion-real-en-kpis.md) |
| En producción | [admin-site en producción](../cambios/2026-11-18-admin-site-en-produccion.md), [rediseño Laguna](../cambios/2026-11-21-integracion-rediseno-laguna-admin-site.md) |

Estado por ticket, con la carpeta y el commit de cada uno:
[EPICA-KAN-86](../epicas/EPICA-KAN-86-admin-site.md) (15 tickets ✅).

## 4. Carro multiproveedor, pago único y reparto simulado ✅

| Construido | Evidencia verificable |
|---|---|
| Carro con varios proveedores, separado por proveedor con su despacho | [carro web](../cambios/2026-11-20-ecommerce-carro-multiproveedor.md); `apps/ecommerce/src/app/features/carro` |
| Una orden, un pago, un envío por proveedor | [checkout con Webpay](../cambios/2026-11-20-ecommerce-checkout-con-webpay.md), [confirmación](../cambios/2026-11-20-ecommerce-confirmacion-de-compra.md); E2E Newman en CI |
| Webpay Plus (integración) y PayPal sandbox detrás de un puerto | `packages/infrastructure/src/pagos/`; [PayPal](../cambios/2026-11-21-paypal-sandbox-y-vigencia-de-documentos.md); test `test/pasarela-simulada.test.ts` |
| Comisión y liquidación semanal simulada; DTE simulados; reembolsos | tabla `liquidacion`, `pnpm --filter @cotizapp/backend job:liquidaciones`; [liquidaciones del proveedor](../cambios/2026-11-20-liquidaciones-del-proveedor.md); [correos y reembolsos](../cambios/2026-11-21-correos-de-compra-y-caso-de-reembolso.md) |

Fuera de alcance, declarado: cobro real y facturación ante el SII.

## 5. App móvil para clientes y distribuidores ✅

| Construido | Evidencia verificable |
|---|---|
| Una app Flutter con los dos perfiles: catálogo, comparador, carro, checkout, pedidos; estadísticas, visitas, calificaciones, órdenes, alertas | `apps/mobile/lib/features/`; 36 archivos de test; [EPICA-KAN-87](../epicas/EPICA-KAN-87-app-mobile.md); entradas `2026-11-18-mobile-*` en [../cambios/](../cambios/README.md) |
| Probada contra la API de QA | [prueba contra la API de QA](../cambios/2026-11-21-mobile-prueba-con-la-api-productiva.md), [integración en `main`](../cambios/2026-12-08-mobile-laguna-y-api-real-integrados.md) |
| APK de demo | Principal contra QA y respaldo con datos simulados (`USE_FAKES=true`), los dos firmados ([APK de QA y de respaldo](../cambios/2026-12-10-app-lista-para-la-demo.md), [build de release](../cambios/2026-11-18-mobile-build-de-release.md)) |

Desde el 2026-12-08: [pago con Webpay desde la app y vuelta a la
app](../cambios/2026-12-08-pago-webpay-desde-mobile.md) (KAN-148),
[seguimiento del courier y APK de release contra QA](../cambios/2026-12-08-seguimiento-de-envios-en-apps.md).
La demo puede usar el APK con datos en memoria (`USE_FAKES=true`) como
respaldo sin red.

## 6. Despliegue, CI/CD, seguridad y respaldos 🔄

| Construido | Evidencia verificable |
|---|---|
| Contenedores Docker en un droplet de Digital Ocean, Nginx, HTTPS con Let's Encrypt | `infra/docker-compose.prod.yml`, `infra/nginx/`; [stack de producción](../cambios/2026-10-23-stack-de-produccion-servible.md), [HTTPS activo](../cambios/2026-11-21-https-activo-en-qa.md); QA responde en `https://` |
| CI en cada PR y deploy automático | `.github/workflows/ci.yml`, `deploy-dev.yml`; [CI](../cambios/2026-10-23-ci-en-pull-requests.md), [imágenes en GHCR y migraciones](../cambios/2026-11-19-deploy-con-imagenes-en-ghcr-y-migraciones.md) |
| Seguridad de la aplicación | JWT, bcrypt, 2FA TOTP, permisos desde la base, Zod, CORS por lista, auditoría: `apps/backend/src/plugins/auth.ts`, [decisiones](../decisiones/DECISIONES-CERRADAS.md) |
| Plan B de hosting | [Oracle Cloud Always Free](../cambios/2026-11-19-qa-en-oracle-cloud-always-free.md) |

Desde el 2026-12-08: [cabeceras de seguridad con helmet](../cambios/2026-12-08-cabeceras-de-seguridad-en-la-api.md)
(KAN-224), [respaldos con restauración y simulacro](../cambios/2026-12-08-respaldos-de-mysql-y-archivos.md)
(KAN-160), [hardening](../cambios/2026-12-08-hardening-del-droplet.md) (KAN-162)
y [monitoreo y logs](../cambios/2026-12-08-monitoreo-y-logs.md) (KAN-163).

**Activo en QA desde el 2026-12-10:** `respaldar.sh` diario, `vigilar.sh`
cada 5 min, `job:webhooks` y `db:particiones` en el crontab
([QA lista](../cambios/2026-12-10-qa-lista-para-la-demo.md)).
**Por qué parcial:** falta correr `endurecer.sh` (hardening y rotación de
logs), copiar los respaldos fuera del droplet y hacer el simulacro de
restauración, después del 12-12. Ver la [épica KAN-88](../epicas/EPICA-KAN-88-plataforma.md).

## 7. Validación funcional y de usabilidad 🔄

| Construido | Evidencia verificable |
|---|---|
| Pruebas funcionales automatizadas | Tabla de tests de arriba; E2E Newman ([entrada](../cambios/2026-11-20-pruebas-e2e-flujo-de-compra.md)) |
| Plan y casos de prueba de Fase 2 | `Fase 2/3.Evidencias Proyecto/2. Documentos de Diseño/Plan de pruebas.docx`, `Casos de Prueba.xlsx`, `9.Resultados de Pruebas.xlsx` |
| Material de usabilidad | [../qa/](../qa/README.md): guion, formulario y plantilla de informe ([entrada](../cambios/2026-11-20-material-pruebas-de-usabilidad.md)) |

**Pendiente:** las sesiones con usuarios piloto y su informe de hallazgos
(KAN-165). El guion de la presentación lo declara como pendiente honesto.

## Documentos de diseño y gestión de Fase 2

En `Fase 2/3.Evidencias Proyecto/`: requerimientos
(`1.Documento_de_requerimientos_Cotizapp.xlsx`), casos de uso, clases,
actividad y modelo de BD (`.drawio`), mockups web y móvil, arquitectura
(`Mockups/arquitectura.png`), plan y resultados de pruebas, registro de
cambios e incidencias, tablero Kanban y listado de tareas de Jira, y las
actas 001 a 009.

## Qué capturar para la presentación

Ya están en la presentación del 11-12: catálogo, comparador del aceite,
«Mis productos», Gantt, Metabase y los diagramas de QA y de CI/CD. Faltan
(guardar en una carpeta compartida y enlazarlas acá):

1. **Video completo de la demo** en QA (plan B si falla la red), siguiendo
   [DEMO-12-12.md](../desarrollo/DEMO-12-12.md).
2. Pipeline de CI en verde de un PR, con el job de Newman abierto.
3. Deploy en GitHub Actions y las imágenes en GHCR.
4. El carro con dos proveedores en QA.
5. Pago en Webpay de integración y "Mis pedidos" con la orden pagada.
6. Panel del proveedor Los Andes: dashboard, "cómo se compara tu precio",
   demanda por comuna y liquidaciones.
7. Admin: dashboard con KPIs y embudo, aprobación de Las Palmas, matriz de
   permisos y la pantalla de 2FA.
8. Dashboard del editor de catálogo (cuenta de catálogo).
9. App móvil: estadísticas del distribuidor y pedido del comprador.
10. Tablero de Jira con las épicas.
11. Salida de `pnpm test` con los conteos de la tabla de tests.
12. `https://cotizapp.duckdns.org/api/health-check` respondiendo en HTTPS.
13. Cuando existan: fotos o actas de las sesiones de usabilidad y el informe
    de hallazgos.
