# Matriz de objetivos y evidencias, y guía de la demo del 12-12

**Fecha:** 2026-12-08 · **Tickets:** KAN-208, KAN-225 (solo la parte de documentación)

## Qué cambió

- **Carpeta nueva [`evidencias/`](../evidencias/README.md)** con
  [MATRIZ-OBJETIVOS-EVIDENCIAS.md](../evidencias/MATRIZ-OBJETIVOS-EVIDENCIAS.md):
  - el objetivo general y los 7 específicos del informe final de Fase 2;
  - por cada uno, qué se construyó y la evidencia verificable: rutas del
    repo, tests por paquete con su conteo, CI con Newman, URLs de QA,
    entradas de esta bitácora, Gantt, actas y documentos de diseño de Fase 2;
  - el estado honesto: 1 a 4 completos; app móvil, despliegue y validación
    parciales (vuelta del pago a la app, respaldos/hardening/monitoreo y
    sesiones de usabilidad pendientes);
  - la lista de capturas y videos que faltan para la presentación.
- **[desarrollo/DEMO-12-12.md](../desarrollo/DEMO-12-12.md):** recorrido de la
  diapositiva 14 por rol, con las cuentas (citando
  [CUENTAS-DE-PRUEBA.md](../desarrollo/CUENTAS-DE-PRUEBA.md), sin claves), los
  datos que deben existir en QA en cada paso, el checklist previo y el plan B
  local.

## Por qué

En la evaluación de Fase 2, "Genera evidencias del cumplimiento" fue el
indicador más bajo (logro incipiente). La matriz junta en un lugar lo que
estaba repartido entre el código, el CI, QA y la bitácora, y declara lo que
falta.

## Lo que se encontró al revisar en seco

- **El plan B "local con Docker" no funciona tal como está:**
  `DataBase/init/01-schema.sql` está desactualizado (sin FULLTEXT, así que la
  búsqueda falla; sin particiones ni `__drizzle_migrations`, así que
  `db:migrate` encima falla). La guía documenta el camino correcto: rehacer
  la base vacía y correr `db:migrate`, `db:particiones` y `db:seed`, como hace
  el CI. Además el override del compose deja `mysql` tras el perfil
  `local-db`, y los contenedores de desarrollo necesitan internet para su
  `pnpm install`.
- **QA difiere del guion:** Los Andes tiene ★ 4,45 en el aceite (no 4,7),
  porque `datos-qa` sumó calificaciones. Además los datos de QA llegan al
  18-nov, así que los dashboards de diciembre se ven casi vacíos.
- **`EPICA-KAN-86-admin-site.md` está desactualizada:** dice "Pendiente",
  pero el admin-site tiene todos sus módulos en producción.

## Archivos

- `docs/evidencias/README.md`, `docs/evidencias/MATRIZ-OBJETIVOS-EVIDENCIAS.md` (nuevos)
- `docs/desarrollo/DEMO-12-12.md` (nuevo), `docs/desarrollo/README.md`
- `docs/README.md`, `docs/cambios/README.md`
