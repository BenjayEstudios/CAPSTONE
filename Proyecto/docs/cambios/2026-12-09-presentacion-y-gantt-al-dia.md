# Presentación, guion y carta Gantt al día con lo implementado

**Fecha:** 2026-12-09 · **Épica:** KAN-203 · **Tickets:** KAN-207, KAN-210

## Qué cambió

Después de la noche del 08-12 (PR #27), varias marcas "[confirmar]" de la
presentación ya tenían respuesta y la carta Gantt mostraba como "Por hacer"
cosas que estaban hechas.

**Presentación** (`Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`). Se
editó solo el texto de las diapositivas y las notas:

| Diapositiva | Antes | Ahora |
|---|---|---|
| 7 | "courier preparado vía Envíame"; nota "[confirmar el host de QA]" | Courier detrás de un puerto (simulado en la demo, Envíame preparado); host de QA en la nota |
| 9 | 22 tablas | 23 tablas (cuenta de `DataBase/init/01-schema.sql`) |
| 10 | "administrador" | "administrador general" (`admin_general`, KAN-223) |
| 11 | Metabase "[confirmar si queda listo]" | Metabase con usuario de solo lectura (KAN-221). La nota sigue condicionando la demo del tablero a que esté armado |
| 12 | 4 épicas, 135 tickets, más de 130 archivos de pruebas | 7 épicas y 134 tickets (Jira al 09-12), 175 archivos con cerca de 1.200 pruebas |
| 13 | Precio por caja, alerta y predicción "[confirmar]" | Precio por caja ✓, alerta de $1.000 / 5 % ✓, courier ✓; predicción diseñada y valorizada, implementación en el roadmap (decisión del 07-12) |
| 14 | Comparador "Los Andes $12.490, 4,7 estrellas" | La caja de Valle Central es más barata ($38.670 por 3) pero el bidón de Los Andes sale más barato ($12.490 contra $12.890), con unas 4,5 estrellas (valor en QA con `datos-qa`) |

Quedan dos marcas condicionales a propósito: la proyección de KAN-205 en la
diapositiva 6 y el tablero de Metabase en la 11.

**Guion** (`Fase 3/Cotizapp-Guion-Presentacion.pdf`). Se regeneró desde las
diapositivas y notas del PPT, así que dice exactamente lo mismo. La lista
"Antes de presentar" ahora pide desplegar el PR #27 y recargar los datos de
QA.

**Carta Gantt** (`docs/epicas/GANTT-COTIZAPP.*`):

- **Excel.** Se agregaron 10 filas a `Tareas`: KAN-148, 217, 220, 221, 222,
  223, 224, KAN-160/162/163, KAN-225 y KAN-165. Las dos hojas Gantt leen las
  filas nuevas y recalculan al abrir.
- **Estados.**
  - Lo de la noche del 08-12 pasó a **Entregado**: hecho, falta el merge.
  - KAN-207 quedó **Realizado**.
  - KAN-211 y KAN-210 quedaron **En curso**.
  - KAN-214 y KAN-216 quedaron **En pausa**.
- **Imagen y PDF.** Se redibujaron con el script nuevo `generar_gantt.py`,
  que lee el Excel, así que las tres versiones no se desalinean. La página
  con que se hizo la versión del 08-12 no estaba en el repo.

**Limpieza.** Se sacó del repo `Fase 3/.~lock.Cotizapp-Presentacion-Fase3-topicos.pptx#`,
un archivo de bloqueo de LibreOffice que entró por error en el commit de
KAN-210.

## Por qué

- La presentación es el sábado 12-12, y el feedback de Fase 2 pidió
  planificación (la Gantt) y respuestas concretas sobre el precio por mayor,
  el umbral de $1.000 y Blue Express.
- Presentar como "por confirmar" algo que ya funciona resta.
- Una Gantt que no muestra el trabajo hecho tampoco sirve como evidencia de
  planificación.

## Archivos

- `Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`
- `Fase 3/Cotizapp-Guion-Presentacion.pdf`
- `Fase 3/.~lock.Cotizapp-Presentacion-Fase3-topicos.pptx#` (borrado)
- `Proyecto/docs/epicas/GANTT-COTIZAPP.xlsx`, `.png` y `.pdf`
- `Proyecto/docs/epicas/generar_gantt.py` (nuevo)
- `Proyecto/docs/epicas/README.md`
