# Matriz de riesgos en la presentación y en Excel

**Fecha:** 2026-12-12 · **Épicas:** KAN-202 y KAN-203 · **Ticket:** KAN-205

## Por qué

Samuel pidió la matriz de riesgos en la presentación oficial y como Excel
para la defensa del 12-12. Pidió además que se entendiera desde el fondo de
la sala.

Los 19 riesgos los definió el orquestador. Cada uno tiene categoría,
causa, probabilidad, impacto, mitigación, contingencia, responsable y
estado. El orquestador también publicó un artifact con la matriz.

## Resultado

- **Escala:** nivel = probabilidad × impacto, con crítico de 15 a 25, alto de
  10 a 14, medio de 5 a 9 y bajo de 1 a 4.
- **Conteo:** 3 críticos, 11 altos, 5 medios y 0 bajos.
- **Críticos:**
  - R1, adopción de proveedores (20);
  - R2, fuga de clientes (16);
  - R5, caja o crédito (15).
- **Ya mitigados en el sistema:** 6 (R3, R10, R13, R14, R17 y R19).

## Qué cambió

### Excel: `Fase 3/Cotizapp-Matriz-de-Riesgos.xlsx`

Lo genera `docs/negocio/matriz_riesgos_excel.py` desde
`matriz_riesgos.json`, con Office Open XML escrito a mano, igual que el
flujo de caja. Tiene dos hojas.

**Hoja «Matriz de riesgos»:**

- encabezado petróleo `#1D3D57`;
- filtros y texto ajustado;
- el nivel es una fórmula, `=E×F`;
- la clasificación es una fórmula por umbral, con color por formato
  condicional;
- un resumen con `COUNTIF`.

**Hoja «Mapa de calor»:** 5 × 5, con el impacto de 5 a 1 en las filas y la
probabilidad de 1 a 5 en las columnas, los IDs en cada celda y el color de
su nivel.

### Presentación: `Fase 3/Defensa_final_Cotizapp.pptx`

Se agrega la diapositiva 8, «Matriz de riesgos», después de «Cómo opera». Va
con el estilo de Canva del deck y está pensada para leerse desde lejos:

- **Arriba, la conclusión:** «Los riesgos mayores son de negocio y de caja,
  no técnicos; todos tienen mitigación».
- **El mapa:** 5 × 5 con códigos grandes.
  - Los ejes van con palabras: «Baja ← Probabilidad → Alta» e «Bajo ←
    Impacto → Alto».
  - La leyenda nombra los niveles: Crítico, Alto, Medio y Bajo.
- **Los tres críticos:** cada uno con su nombre y una línea de mitigación:
  - R1, «Proveedores no se suman»;
  - R2, «Fuga de clientes»;
  - R5, «Falta de caja».
- **Al pie:** la franja «11 altos · 5 medios · 6 ya mitigados en el sistema»
  y la línea «Detalle de los 19 riesgos en el anexo (Excel)».

Lleva notas del orador.

**Tiempo:** la diapositiva dura 40 segundos y la exposición sigue en 20:00.
Para compensar se recortaron:

- 5 segundos de «Problema»;
- 5 segundos de «Solución»;
- 10 segundos de «Arquitectura»;
- 20 segundos de la demo, que queda en 5:35 con los tramos ajustados.

La etiqueta de la demo pasa a ser «Demo en vivo».

### Guiones, banco y documentación

- **Guion detallado** (`Fase 3/Cotizapp-Guion-Detallado.docx` y su PDF):
  - la diapositiva nueva, con cómo leer el mapa y sus preguntas;
  - los tiempos de todas las diapositivas recalculados;
  - las referencias entre diapositivas corregidas.
- **Guion de la presentación** (`Fase 3/Cotizapp-Guion-Presentacion.pdf`):
  se regeneró desde el pptx; ahora tiene 18 diapositivas.
- **Banco de preguntas** (`Fase 3/Cotizapp-Preguntas-Comision.pdf`): suma la
  pregunta 91, «¿Cuáles son los principales riesgos y cómo los mitigan?».
- **`docs/negocio/MATRIZ-DE-RIESGOS.md`:** la escala, el mapa y la tabla
  completa. Se agregó al índice de `negocio/`.

## Cómo se probó

- **Excel:** se recalculó sin caché con LibreOffice 25.8. Las 43 fórmulas dan
  lo mismo que el generador, sin errores en las celdas. Se exportó a PDF y se
  revisaron las dos hojas.
- **Presentación:**
  - pasa `validate.py --original`;
  - se renderizó la diapositiva 8 a 144 ppp para revisar que se lea;
  - se revisaron las 18 diapositivas en miniatura.

## Archivos

- `Fase 3/Cotizapp-Matriz-de-Riesgos.xlsx` (nuevo)
- `Fase 3/Defensa_final_Cotizapp.pptx`
- `Fase 3/Cotizapp-Guion-Presentacion.pdf`
- `Fase 3/Cotizapp-Guion-Detallado.docx`
- `Fase 3/Cotizapp-Guion-Detallado.pdf`
- `Fase 3/Cotizapp-Preguntas-Comision.pdf`
- `Proyecto/docs/negocio/MATRIZ-DE-RIESGOS.md` (nuevo)
- `Proyecto/docs/negocio/matriz_riesgos.json` (nuevo)
- `Proyecto/docs/negocio/matriz_riesgos_excel.py` (nuevo)
- `Proyecto/docs/negocio/README.md`
- `Proyecto/docs/cambios/README.md`
