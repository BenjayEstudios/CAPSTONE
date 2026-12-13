# Cifra de tickets, carta Gantt y reparto del equipo al 11-12

**Fecha:** 2026-12-11 · **Épica:** KAN-203 · **Tickets:** KAN-207, KAN-210, KAN-211

## Por qué

La presentación, el informe, el banco de preguntas y la Gantt citaban 139
tickets y 179 commits, que eran las cifras del 10-12. El 11-12:

- se crearon KAN-233 a KAN-258;
- KAN-233 a KAN-236 se desplegaron en QA;
- se repartieron entre Benjamín y Sebastián los tickets para después de la
  presentación;
- se reabrieron las épicas KAN-85 y KAN-86.

## Cifras nuevas

- **Jira** al 11-12, contado con la API sin contar las épicas: 7 épicas y
  **167 tickets**. De ellos, 115 están finalizados, 16 en revisión, 9 en
  curso y 27 por hacer.
- **Commits:** **235**, con `git rev-list --count dev-smy` en `7f1181f`.
  Antes eran 179, con el mismo criterio.

| Dónde | Antes | Ahora |
|---|---|---|
| Diapositiva 9 y su nota | 7 épicas y 139 tickets | 167 tickets en 7 épicas, con su desglose; nueva línea «Reparto del 11-12» |
| Guion | 139 | 167, con su desglose (regenerado desde el PPTX) |
| Banco, pregunta 26 | sin cifra | 167 tickets, con su desglose y el reparto |
| Informe (`.docx`) | «hasta completar 139 tickets» | «167 tickets al 11-12-2026 (115 finalizados, 16 en revisión, 9 en curso y 27 por hacer)» |
| `epicas/README.md` | 141 al 10-12 (139 sin KAN-231 y 232) | 167 al 11-12, con su desglose |
| Gantt (cifras de arriba) | 139 tickets, 179 commits | 167 tickets con su desglose, 235 commits |

La matriz de evidencias no cita el total de tickets, así que no se tocó.

## Carta Gantt

### `epicas/GANTT-COTIZAPP.xlsx`

Se editó el XML conservando el orden de las entradas y la compresión.

- **Filas nuevas en la hoja Tareas, después de la 46:**
  - KAN-233 a 236 (funciones nuevas, en revisión: desplegadas en QA el
    11-12);
  - KAN-237 (colas con Redis, en curso);
  - KAN-238 a 241 y 245 a 251 (Benjamín, por hacer, del 11 al 19-12).
- **La fila de KAN-226** pasó a ser el grupo de Sebastián: KAN-226, 242 a
  244 y 252 a 258, por hacer, del 11 al 19-12.
- **Referencias corridas.** Los hitos bajaron 3 filas, y con ellos sus
  fórmulas, las validaciones de la columna Estado y las referencias desde
  las hojas «Gantt proyecto» y «Gantt Fase 3».
- **«Gantt proyecto»** suma las 3 filas nuevas. «Gantt Fase 3» ya no tenía
  KAN-226 a KAN-230 y ahora lo dice en su nota.
- **Notas al día:**
  - lo del PR #27 está en QA desde el 10-12;
  - respaldo y vigilancia activos, con el hardening pendiente;
  - KAN-225 suma los deploys del 10 y del 11-12, con el ensayo pendiente;
  - fuentes y reparto en Jira al 11-12.
- Los estados de las filas existentes no cambian: siguen como en Jira.

### `epicas/generar_gantt.py`

- `TICKETS = 167`, `EPICAS = 7`, `COMMITS = 235` y `DESGLOSE`.
- `NOTA_FASE3` con el estado real.
- Dos grupos nuevos en la Fase 3: «Funciones nuevas en QA y colas» y
  «Reparto del 11-12, para después de la presentación».
- El responsable se muestra cuando no es Samuel.
- El detalle por día va hasta el 20-12.
- La página del PDF pasa a 590 mm de alto, para que quepa en 2 páginas.

### Archivos regenerados

`GANTT-COTIZAPP.png` (1500×3485) y `.pdf` (2 páginas), con hoy el
2026-12-11.

### Artifact

«Carta Gantt Cotizapp» (`ee1882f4-…`) se actualizó con las mismas cifras,
la Fase 3 al 11-12 y el reparto.

## Presentación

Siguen siendo 14 diapositivas y 20:00. Solo cambia la 9:

- la cifra de tickets;
- la línea del reparto;
- la imagen de la Gantt, recortada del PNG nuevo;
- el pie «al 11-12-2026»;
- la nota.

`validar.py`: 105 entradas, 0 errores. Se revisó la vista previa: no se
desborda nada.

## Archivos

- `Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`
- `Fase 3/Cotizapp-Guion-Presentacion.pdf`
- `Fase 3/Cotizapp-Preguntas-Comision.pdf`
- `Fase 3/Cotizapp-Informe-Final-Ajustado.docx`
- `Proyecto/docs/epicas/`: `GANTT-COTIZAPP.xlsx`, `GANTT-COTIZAPP.png`,
  `GANTT-COTIZAPP.pdf`, `generar_gantt.py` y `README.md`
- `Proyecto/docs/cambios/2026-12-11-tickets-gantt-y-reparto-del-equipo.md`
  y `cambios/README.md`
- Fuera del repo, en `cotizapp-demo/generadores-presentacion/`: `spec.py`,
  `preguntas.py` e `img/gantt-1112.png`; y `cotizapp-demo/vista-previa-diapositivas/`
