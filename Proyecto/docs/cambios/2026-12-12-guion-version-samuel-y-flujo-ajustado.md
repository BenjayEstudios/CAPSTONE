# Guiones desde la versión de Samuel y flujo de caja con escenario ajustado

**Fecha:** 2026-12-12 · **Épicas:** KAN-202 y KAN-203 · **Ticket:** KAN-205

## A. Guiones sobre la presentación editada por Samuel

Samuel editó `Fase 3/Defensa_final_Cotizapp.pptx` a las 12:25: pasó de 18 a
16 diapositivas y pesa 5,2 MB. Esa versión pasa a ser la fuente de verdad.
No se modificó.

### Qué cambió respecto de la versión anterior

- **Diapositivas quitadas:** «Qué cambió desde la Fase 2» y «Nuevo el 12-12».
- **Orden:** «La solución» pasa antes de «Objetivos».
- **Portada:** sin el equipo ni las competencias; la etiqueta dice
  «Capstone · Proyecto de Título APT».
- **Problema:** «Distribuidoras sin visibilidad», y se suma la fuente Baye,
  Morgan & Scholten (2004).
- **Objetivos:** 7/7 cumplidos, sin las notas de los parciales.
- **Datos y seguridad:** «3 roles».
- **Infraestructura:** sin la tarjeta «Nuevo en QA».
- **IA:** el título queda «IA y BI descriptivo».
- **Conclusiones:** sin la fila de aprendizajes.
- **Gracias:** sin el subtítulo.
- **Re-guardado:** todas las imágenes fueron re-codificadas y el pie quedó
  como texto en cada diapositiva. Las notas del orador conservan los tiempos
  de la versión anterior.

### Qué se rehízo

**Guion detallado (`Fase 3/Cotizapp-Guion-Detallado.docx` y su PDF):**

- son 16 diapositivas en 20:00;
- los 50 segundos de las dos diapositivas quitadas se reparten entre
  problema, solución, matriz de riesgos, arquitectura y demo, que pasa a
  5:55;
- objetivos se reescribió para 7/7, con la nota de lo que falta para
  producción;
- «3 roles» se explica como 3 internos más comprador y proveedor.

**Guion de la presentación (`Fase 3/Cotizapp-Guion-Presentacion.pdf`):** se
genera desde los datos del guion detallado (`guion_desde_datos.py`), porque
las notas del pptx no están al día.

**Datos para el artifact:** `scratchpad/guion-art/datos.json`.

## B. Flujo de caja con escenario de gastos ajustado

### Por qué

Samuel sintió que el gasto era alto y el equilibrio tardío.

### Qué cambió

**Modelo (`flujo_caja_modelo.py`):**

- agrega el escenario de gastos (`GASTOS = "actual" | "ajustado"`);
- cada palanca es un tramo por mes: sueldos, marketing, contabilidad,
  DigitalOcean y facturación SII;
- agrega el monto de los créditos de socios como palanca;
- con «actual» da exactamente las cifras anteriores;
- no cambia ningún ingreso.

**Excel (`FLUJO-DE-CAJA.xlsx` y su copia en Fase 3):**

- tiene el selector «gastos» en la fila 5 de Supuestos;
- tiene el grupo «Escenario de gastos» con las columnas actual (fórmula) y
  ajustado (editable);
- las fórmulas del flujo y de los créditos leen las palancas;
- el Resumen trae una tabla actual contra ajustado.

**Excel nuevo `Fase 3/Cotizapp-Gastos-Explicados.xlsx`:**

- generado por `gastos_explicados_excel.py`;
- 16 partidas, de mayor a menor, con barras de datos;
- por partida: monto, desde qué mes, total de 60 meses actual y ajustado,
  porcentaje, ahorro, por qué se consideró, si se puede reducir y el año 1;
- una hoja con los indicadores de los dos escenarios.

**Documentos:**

- nuevo `GASTOS-Y-ESCENARIO-AJUSTADO.md`;
- `FLUJO-DE-CAJA.md` suma la sección del ajustado (200 líneas);
- el índice de `negocio/` quedó al día.

**Presentación:** la diapositiva de flujo de caja **no se tocó**; Samuel
elige el escenario.

### Resultado (escenario base)

| | Actual | Ajustado |
|---|---|---|
| Inversión máxima | $19,5 M | $2,8 M |
| Crédito de la empresa | $25,5 M | no hace falta |
| Equilibrio · payback | mes 14 · mes 25 | mes 7 · mes 11 |
| Saldo mínimo | $1,28 M | $1,94 M |
| VAN · TIR | $100,1 M · 149 % | $120,7 M · 730 % |

## Cómo se probó

**Flujo de caja:**

- con «gastos» = 1, el Excel recalculado sin caché en LibreOffice 25.8 da
  lo mismo que el modelo en sus 3.524 fórmulas, sin errores;
- con «gastos» = 2, el Resumen da las cifras del ajustado.

**Gastos explicados:** las 38 fórmulas dan lo mismo que el modelo.

**Guiones:**

- el guion detallado se renderizó en 22 páginas;
- en el guion de la presentación se revisaron sus 2 primeras páginas.

## Archivos

- `Fase 3/Cotizapp-Guion-Detallado.docx` y `.pdf`
- `Fase 3/Cotizapp-Guion-Presentacion.pdf`
- `Fase 3/Cotizapp-Gastos-Explicados.xlsx` (nuevo)
- `Fase 3/Cotizapp-Flujo-de-Caja.xlsx`
- `Proyecto/docs/negocio/flujo_caja_modelo.py`
- `Proyecto/docs/negocio/flujo_caja_excel.py`
- `Proyecto/docs/negocio/FLUJO-DE-CAJA.xlsx`
- `Proyecto/docs/negocio/FLUJO-DE-CAJA.md`
- `Proyecto/docs/negocio/gastos_explicados_excel.py` (nuevo)
- `Proyecto/docs/negocio/GASTOS-Y-ESCENARIO-AJUSTADO.md` (nuevo)
- `Proyecto/docs/negocio/README.md`
- `Proyecto/docs/cambios/README.md`
