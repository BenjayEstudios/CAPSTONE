# Presentación, banco de preguntas y docs al día con KAN-227 a KAN-230

**Fecha:** 2026-12-10 · **Épica:** KAN-203 · **Tickets:** KAN-210, KAN-211

## Qué cambió

La incorporación de proveedores dejó de ser hoja de ruta: Excel de ofertas
(KAN-227), API con token y webhook (KAN-228), ofertas en la app (KAN-229) e
inventario MVP (KAN-230). Los entregables y los documentos que la daban como
"falta" o "propuesta" se alinearon con lo implementado, sin exagerar: el
inventario es "Plan Empresa · vista previa", no hay cobro por plan y la
cámara del celular está pendiente.

**Presentación** (`Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`). Solo
texto de diapositivas y notas; mismo orden de entradas y compresión del zip:

| Diapositiva | Antes | Ahora |
|---|---|---|
| 9 | 23 tablas (notas igual) | 27 tablas, con inventario y tokens de API en la lista |
| 12 | 7 épicas, 134 tickets; 175 archivos con cerca de 1.200 pruebas; notas "más de 130 tickets" | 7 épicas y 139 tickets; 193 archivos con más de 1.300 pruebas |
| 14 | App móvil: estadísticas y pedido rápido | Suma pausar y reanudar ofertas; la nota agrega Reseñas en el Resumen y, si preguntan, el paso 5 de la demo |
| 15 | Lo que viene: IA para el catálogo y predicción; plan premium, logística y crédito | Viñeta nueva con la incorporación de proveedores como MVP. Lo que viene: cámara del celular, cobro por plan, vencer órdenes impagas (KAN-226) y predicción por kiosco. Después: IA para el catálogo, logística y crédito. Nota del orador reescrita |

**De dónde salen las cifras:**

- **Jira** (REST, 10-12): 146 issues, 7 épicas (KAN-85, 86, 87, 88, 170, 202
  y 203) y 139 tickets.
- **Tablas:** 27 schemas en `packages/infrastructure/src/db/schema/` y 27
  `CREATE TABLE` de negocio en `DataBase/init/01-schema.sql`. Las 23 de
  antes contaban también `__drizzle_migrations`, que es de la herramienta.
- **Archivos de prueba:** 193 (`*.test.ts`, `*.spec.ts` y `*_test.dart`, sin
  `node_modules` ni builds). Las dos colecciones de Newman no se cuentan.
- **Pruebas:** 1.325, ejecutando las suites el 10-12:
  - domain 7, application 434 y backend 189 (vitest);
  - ecommerce 170 y admin-site 170 (Karma);
  - mobile 184 (182 pasan y 2 se saltan sin backend local);
  - infrastructure 171, contadas en el código porque sus tests necesitan el
    MySQL local con seed.

**Guion** (`Fase 3/Cotizapp-Guion-Presentacion.pdf`). Se regeneró desde el
PPTX, así que dice lo mismo que las diapositivas y notas. "Antes de
presentar" suma el deploy del PR #27 con las migraciones `0005` y `0006`,
los EAN de prueba, la planilla para simular y el cron de `job:webhooks`.

**Banco de preguntas** (`Fase 3/Cotizapp-Preguntas-Comision.pdf`):

- Preguntas 32 a 36: de hoja de ruta a lo que existe.
- Pregunta 27: las cifras nuevas de pruebas.
- Mismo ajuste en las respuestas 12 a 15 y 17 de
  `negocio/PRESENTACION-NEGOCIO.md`.

**Demo** (`desarrollo/DEMO-12-12.md`):

- Recorrido:
  - en la app, Ofertas (pausar y reanudar) y Reseñas desde el Resumen;
  - paso 5 nuevo: importar ofertas en simulación, Integraciones (crear
    token) e Inventario (escanear `2001000000012`, entrada, Igualar cupo).
- Checklist: EAN de prueba en 3 productos con oferta de Los Andes, cron de
  `job:webhooks`, la planilla y revocar los tokens de los ensayos.
- Los nombres se tomaron del código: `PESTANAS_PROVEEDOR`, los HTML de
  `importar-ofertas`, `integraciones` e `inventario`, `app_router.dart`,
  `resumen_proveedor_page.dart` e `infra/deploy/crontab.ejemplo`.
- El documento pasaba de 200 líneas: el plan B local se movió a
  `DEMO-12-12-PLAN-B-LOCAL.md`. Ahí se corrigió el rango de migraciones
  (`0000`–`0006`) y se agregó cómo cargar los EAN en local.

**Épicas** (`epicas/README.md`):

- La tabla de estado se reescribió con las 7 épicas, los conteos y estados
  de Jira y lo que dicen los archivos de cada épica.
- Se quitaron "API sin empezar" y "bloqueada por `POST /auth/login`".
- En `EPICA-KAN-88-plataforma.md` se quitó la línea "Ningún ticket de API
  está cerrado".

**Modelo de datos** (`arquitectura/`). `MODELO-DE-DATOS.md` tenía 210 líneas
y se partió:

- `MODELO-DE-DATOS.md` queda con tablas, migraciones, cliente y tests, más
  un índice.
- `MODELO-INDICES-Y-ANALITICA.md`: KAN-140, `evento_analitico` y KAN-143.
- `MODELO-TABLAS-DEL-PROVEEDOR.md`: calificaciones, KAN-228 y KAN-230.

Las dos anclas que usan otras entradas
(`#integración-de-proveedores-kan-228` y `#inventario-del-proveedor-kan-230`)
siguen existiendo en `MODELO-DE-DATOS.md` como encabezados que apuntan al
archivo nuevo. No se tocó ninguna entrada antigua.

## Carta Gantt

Primero se saltó: había un `docs/epicas/.~lock.GANTT-COTIZAPP.xlsx#` de
OnlyOffice, del 08-12 a las 21:43. Era un bloqueo huérfano y Samuel lo
borró, así que la Gantt se actualizó en la misma jornada.

- **Excel** (`GANTT-COTIZAPP.xlsx`), editado por XML con el mismo orden de
  entradas y compresión:
  - 5 filas nuevas en `Tareas`, que las dos hojas Gantt leen: KAN-227 a
    KAN-230, del 10-12 y en revisión, y KAN-226, por hacer;
  - Hitos y leyenda bajan 5 filas, con sus referencias, el formato
    condicional y la validación ajustados;
  - la hoja `Gantt Fase 3` suma dos columnas, el 13 y el 14-12.
- **Fechas.** Jira no tiene fechas para KAN-226 a KAN-230. Las de KAN-227 a
  230 salen de sus entradas en `cambios/`. KAN-226 se puso el 14-12, el
  primer día hábil después de la presentación, con esa nota en la fila.
- **Estado "Entregado" pasa a llamarse "En revisión"**, como en Jira, en la
  lista, la leyenda, el formato condicional y `generar_gantt.py`.
- **Estados alineados con Jira al 10-12:**
  - En revisión: KAN-212, 213, 218, 222, 224 y 227 a 230, además de 201,
    205, 209, 215, 221 y 160/162/163.
  - Realizado: KAN-148, 217, 220, 223 y 208 (antes "Entregado"). En Jira
    están "Finalizado", aunque el código sigue en el PR #27.
  - En curso: KAN-219 y KAN-204 (antes "Entregado") y KAN-225 (antes "Por
    hacer").
  - Por hacer: KAN-206 (antes "Entregado").
  - KAN-214 y KAN-216 siguen "En pausa", aunque Jira dice "Por hacer": es
    la decisión del 07-12.
- **`generar_gantt.py`:**
  - `TICKETS = 139`.
  - `COMMITS = 179`, de `git log --oneline dev-smy`; decía 153.
  - Grupo nuevo "Incorporación de proveedores" y KAN-226 en "Pagos,
    plataforma y seguridad".
  - El gráfico diario llega al 14-12.
- **PNG y PDF regenerados** con Chrome headless, a la fecha del 10-12.

## Catálogo de la demo solo con alimentos (KAN-222)

Las cifras salen de la
[entrada de backend](2026-12-10-catalogo-de-la-demo-solo-con-alimentos.md),
que no se modificó. Antes de usarlas se verificaron en una base local propia
(`cotizapp_docs_conteo`, borrada al terminar), con la misma consulta de
productos visibles que `DrizzleCatalogoRepository.resumen()`:

| Datos | Productos visibles | Ofertas publicadas | Otros |
|---|---|---|---|
| Seed (`01-schema.sql` + `02-seed.sql`) | 16 | 30 de 34 | Los Andes: 13 ofertas, 12 publicadas; 3 proveedores activos |
| Seed + `datos-qa` 01 y 02 | 80 | 146 | Distribuidora Andina: 7 publicadas; 7 proveedores activos |

El contador "Productos comparados" del inicio es la suma de esos visibles
(`catalogo.use-cases.ts`), así que muestra 16 o 80. Todas las cifras que
informó backend cuadraron.

**Dónde se citaban.** Se buscó en `Proyecto/docs` y `Fase 3` (los PDF, el
texto del PPTX y del informe .docx, y los generadores) por "guantes",
"nitrilo", "aseo", "Andina" y por las cifras viejas.

- La única cita era "17 productos … 34 ofertas" en `CUENTAS-DE-PRUEBA.md`.
  Sigue siendo el total del seed y ahora se aclara qué se ve en el catálogo.
- La presentación, el guion, el banco de preguntas, `PRESENTACION-NEGOCIO.md`,
  el informe y el manual no citan esas cifras ni los guantes, así que no se
  regeneraron. Los "17" y "146" que aparecen ahí son otros datos: la comisión
  de Mercado Libre y los almacenes de Sercotec.

**Qué se agregó:**

- `CUENTAS-DE-PRUEBA.md`: un párrafo con los guantes archivados y las cifras
  del seed y de QA.
- `DEMO-12-12.md`:
  - fila "Inicio" en el recorrido del comprador (80 productos y 7
    proveedores en QA, sin "Aseo y desechables");
  - en la app, el aviso de que contra QA esa categoría aparece vacía y de
    que no hay que reanudar los guantes;
  - un ítem de la checklist para recargar seed y `datos-qa` en QA y
    comprobarlo.
- `DEMO-12-12-PLAN-B-LOCAL.md`: con el seed solo, 16 productos y 3
  proveedores.

## Archivos

- `Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`,
  `Cotizapp-Guion-Presentacion.pdf` y `Cotizapp-Preguntas-Comision.pdf`
- `Proyecto/docs/desarrollo/DEMO-12-12.md`,
  `DEMO-12-12-PLAN-B-LOCAL.md` (nuevo), `CUENTAS-DE-PRUEBA.md` y `README.md`
- `Proyecto/docs/epicas/README.md`, `EPICA-KAN-88-plataforma.md`,
  `GANTT-COTIZAPP.xlsx`, `.png` y `.pdf`, y `generar_gantt.py`
- `Proyecto/docs/arquitectura/MODELO-DE-DATOS.md`,
  `MODELO-INDICES-Y-ANALITICA.md` (nuevo),
  `MODELO-TABLAS-DEL-PROVEEDOR.md` (nuevo) y `README.md`
- `Proyecto/docs/negocio/PRESENTACION-NEGOCIO.md`
- `Proyecto/docs/cambios/README.md`
