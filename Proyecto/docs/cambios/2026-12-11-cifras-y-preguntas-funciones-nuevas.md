# Cifras del modelo y banco de preguntas al día con KAN-233 a KAN-236

**Fecha:** 2026-12-11 · **Épica:** KAN-203 · **Tickets:** KAN-210, KAN-211
(y KAN-208 por la matriz, y KAN-234 por la guía de correo)

## Por qué

- La integración del 11-12 sumó dos migraciones (`0007` plantillas de
  correo, `0008` tareas programadas) y tres tablas (`plantilla_correo`,
  `tarea_programada`, `tarea_ejecucion`). La presentación, el guion y la
  matriz de evidencias seguían diciendo "27 tablas" y "0000–0006".
- El banco de preguntas casi no cubría las cuatro funciones nuevas
  (KAN-233 a KAN-236), y la comisión probablemente pregunte por la IA, el
  correo y las tareas programadas.
- El bloqueo SMTP del droplet se verificó el 11-12 y no estaba escrito.

## Cifras verificadas en el repo

- **30 tablas** sin contar `__drizzle_migrations`: 31 `CREATE TABLE` en
  `DataBase/init/01-schema.sql` (una es `__drizzle_migrations`), 30 tablas
  distintas en `packages/infrastructure/src/db/schema/` y 30 `Table` en
  `DataBase/dbDiagram.sql`.
- **9 migraciones**, `0000` a `0008`, en `packages/infrastructure/migrations/`
  y 9 entradas en `meta/_journal.json`.

## Qué cambió

### Presentación (`Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`)

Se generó de nuevo desde la fuente (`spec.py` + `build_pptx.py`, en
`cotizapp-demo/generadores-presentacion/`, fuera del repo). Antes de
editar, se comprobó que la fuente sin cambios reproduce el PPTX vigente
byte a byte.

- Diapositiva 7 ("Datos y seguridad"): "**30 tablas** en MySQL 8.4 y **9
  migraciones** versionadas (0000–0008)"; su nota dice "van nueve, de la
  0000 a la 0008".
- Diapositiva 9 ("Ejercicio de ingeniería"): "migraciones versionadas
  (0000–0008)".
- Solo cambian `slide7.xml`, `slide9.xml` y `notesSlide7.xml`; las 103
  entradas conservan su orden y siguen sin compresión. `validar.py`: 0
  errores. La vista previa (`cotizapp-demo/vista-previa-diapositivas/`) se
  regeneró: el texto no se desborda.

### Guion (`Fase 3/Cotizapp-Guion-Presentacion.pdf`)

Regenerado desde las notas del PPTX con `guion.py`: diapositiva 7 con las
cifras nuevas, 7 páginas y total de 20:00 (el script lo comprueba con un
`assert`). El pie lo dice.

### Banco de preguntas (`Fase 3/Cotizapp-Preguntas-Comision.pdf`)

- Sección nueva **"Funciones nuevas (KAN-233 a KAN-236)"**, preguntas 39 a
  48: por qué IA, qué pasa si se equivoca, qué datos van a Anthropic y
  cuánto cuesta, el candado de las tareas, por qué no el crontab, por qué
  SMTP, qué pasa si falla un correo, la conversión CLP a USD de PayPal, por
  qué el comprador elige la pasarela y las plantillas de correo. Cada
  respuesta se contrastó con el código (`packages/` y `apps/backend`), y lo
  que no está implementado se dice: sin reintento automático de correos y
  sin tasa de cambio dinámica para PayPal.
- Pregunta 23 ("¿Cómo van a incluir IA?"): ahora parte por la carga de
  listas con IA, que ya existe, y deja las otras dos líneas en la hoja de
  ruta.
- Dos marcas `[!]` para decir el sábado si la IA y PayPal quedaron
  habilitados en QA.
- 7 páginas (antes 6).
- `banco.json` se copió a la carpeta de los generadores: antes, el script
  lo leía desde un directorio temporal.

### Matriz de evidencias

`evidencias/MATRIZ-OBJETIVOS-EVIDENCIAS.md`, objetivo 1: "30 tablas en
Drizzle, 1:1 con el DBML" y "Migraciones versionadas `0000`–`0008`".

### Guía de correo

`desarrollo/CORREO.md`: resultado de la prueba de puertos desde el droplet
de QA (11-12). `smtp-relay.brevo.com:587`, `smtp.gmail.com:587` y
`smtp.gmail.com:465` están bloqueados, y `smtp-relay.brevo.com:2525`, abierto.
Por eso, en QA se usa Brevo por el 2525 (`SMTP_PORT=2525`,
`SMTP_SECURE=false`).

### Sin cambios

- `Fase 3/Cotizapp-Informe-Final-Ajustado.docx`: no cita cuántas tablas ni
  migraciones hay.
- `Fase 3/Cotizapp-Manual-del-Sistema.pdf`: tampoco.
- Las entradas anteriores de `cambios/` no se reescriben.

## Archivos

- `Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`
- `Fase 3/Cotizapp-Guion-Presentacion.pdf`
- `Fase 3/Cotizapp-Preguntas-Comision.pdf`
- `Proyecto/docs/evidencias/MATRIZ-OBJETIVOS-EVIDENCIAS.md`
- `Proyecto/docs/desarrollo/CORREO.md`
- `Proyecto/docs/cambios/2026-12-11-cifras-y-preguntas-funciones-nuevas.md`
  y `cambios/README.md`
- Fuera del repo: `cotizapp-demo/generadores-presentacion/` (`spec.py`,
  `guion.py`, `preguntas.py` y `banco.json`, nuevo) y
  `cotizapp-demo/vista-previa-diapositivas/`
