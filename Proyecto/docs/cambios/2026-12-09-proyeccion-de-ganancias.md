# Proyección de ganancias a 36 meses (propuesta)

**Fecha:** 2026-12-09 · **Épica:** KAN-202 · **Ticket:** KAN-205

## Qué cambió

KAN-205 estaba en pausa: esperaba que el equipo guardara sus supuestos en el
artifact "Supuestos de la proyección", y nadie lo hizo. A tres días de la
presentación, se dejó lista con los **valores propuestos** que el artifact
trae por defecto, marcados como "por validar" en todas partes.

- **`docs/negocio/PROYECCION-DE-GANANCIAS.md`:**
  - el resultado en tres escenarios: punto de equilibrio, recuperación de la
    inversión e inversión máxima;
  - la tabla de supuestos con su motivo;
  - la sensibilidad del escenario base;
  - la fórmula;
  - las preguntas para el equipo.
- **`PROYECCION-DE-GANANCIAS.csv`:** 36 meses por escenario, con separador
  `;`.
- **`proyeccion-de-ganancias.png`:** el gráfico para la presentación.
- **`proyeccion_modelo.py` y `proyeccion_grafico.py`:** el mismo cálculo del
  artifact en Python. Se verificó que reproducen el CSV y el gráfico.
- **`PRESENTACION-NEGOCIO.md`:** el título de "Cuándo ganamos dinero" y la
  respuesta a la pregunta 11 ("¿cuándo son rentables?").
- **Presentación (diapositiva 6):** una viñeta con el escenario base y la
  nota con qué decir. El guion PDF se regeneró.

**Escenario base:**

- El resultado del mes es positivo desde el mes 15.
- La inversión máxima es de $19,8 M, casi todo sueldos, y se recupera en el
  mes 26.
- **Pesimista:** no recupera la inversión en 36 meses.
- **Optimista:** la recupera en el mes 16.
- **Sin sueldos:** la inversión baja a $4,3 M.

**Excel (agregado el mismo día):** `PROYECCION-DE-GANANCIAS.xlsx`, para que
el equipo revise y cambie supuestos sin el artifact. Tiene tres hojas
(Supuestos editables, Mes a mes con fórmulas y Resumen con gráfico). Lo
genera `proyeccion_excel.py`, que escribe el XML del formato a mano porque el
equipo no tiene `openpyxl`.

Las 1.317 fórmulas se evaluaron fuera de Excel y dan lo mismo que el modelo.
Cambiando supuestos, el Excel reacciona igual que el modelo. Usa `MINIFS`, que
pide Excel 2019 o 365, o LibreOffice.

## Por qué

- El feedback de Fase 2 pidió explicar cómo y cuándo gana dinero Cotizapp.
- La pregunta "¿cuándo son rentables?" es casi segura en la comisión.
- Llegar sin cifras es peor que llegar con supuestos explícitos y declarados
  como propuesta.

## Pendiente

El equipo valida los supuestos, en especial sueldos, marketing y volumen. Si
cambia alguno, se edita `SUP` en `proyeccion_modelo.py` y se regeneran el
CSV, el gráfico y la viñeta de la diapositiva 6.

## Archivos

- `Proyecto/docs/negocio/PROYECCION-DE-GANANCIAS.md`, `.xlsx`, `.csv`, `proyeccion_excel.py`,
  `proyeccion-de-ganancias.png`, `proyeccion_modelo.py` y
  `proyeccion_grafico.py` (nuevos)
- `Proyecto/docs/negocio/PRESENTACION-NEGOCIO.md` y `README.md`
- `Proyecto/docs/epicas/GANTT-COTIZAPP.*`: KAN-205 pasa de "En pausa" a "Entregado"
- `Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx` y
  `Fase 3/Cotizapp-Guion-Presentacion.pdf`
