# Flujo de caja ajustado adoptado en la presentación

**Fecha:** 2026-12-12 · **Épicas:** KAN-202 y KAN-203 · **Ticket:** KAN-205

## Por qué

Samuel aprobó el escenario de gastos ajustado
([GASTOS-Y-ESCENARIO-AJUSTADO.md](../negocio/GASTOS-Y-ESCENARIO-AJUSTADO.md)).
En el escenario base, ese escenario da estas cifras:

- inversión máxima de $2,8 M y ningún crédito de empresa;
- equilibrio en el mes 7 y recuperación en el mes 11;
- VAN de $120,7 M.

## Qué cambió

### `Fase 3/Defensa_final_Cotizapp.pptx`

Se editó en su lugar, sobre la versión de Samuel de las 12:25. Cambian solo
6 partes del paquete: diapositiva 6, diapositiva 8, la imagen del gráfico
y las notas 4, 6 y 8.

**Diapositiva 6:**

- **Cifras principales:**
  - equilibrio en el mes 7;
  - recuperación en el mes 11 (descontado, en el 12);
  - VAN de $120,7 M;
  - inversión máxima de $2,8 M en el mes 6.
- **Financiamiento:** 3 × $2 M de los socios, con cuota de $75.968, y un
  crédito de empresa de $0.
- **Premisa:** «socios sin sueldo el año 1; sueldos desde el mes 13».
- **Gráfico:** con el ajustado y el escenario anterior en gris
  (`fig_flujo_ajustado.py`).
- **TIR (730 %):** queda solo en la nota del orador.

**Diapositiva 8:** la mitigación del R5 pasa a decir «Sin crédito de
empresa; colchón con créditos de socios».

**Notas del orador:**

- la 6 y la 8 se reescribieron con el ajustado;
- la 4 pasa a 7/7;
- las tres llevan el minuto del orden de 16 diapositivas.

**Lo que no se tocó:** el resto de las notas, que conservan los tiempos
anteriores, y el «1.7.2013» de las notas. Ese texto es el campo de fecha
del encabezado de la página de notas, no texto de las notas.

### Modelo, Excel y documentos

- **Modelo:** `flujo_caja_modelo.py` queda con `GASTOS = "ajustado"` por
  defecto.
- **Excel de flujo:** `FLUJO-DE-CAJA.xlsx` y su copia en Fase 3 quedan con
  el selector «gastos» = 2 y con los valores en caché del ajustado.
- **`FLUJO-DE-CAJA.md` y `GASTOS-Y-ESCENARIO-AJUSTADO.md`:** marcan el
  ajustado como adoptado.
- **Matriz de riesgos:** el R5 cambia de mitigación y contingencia en
  `matriz_riesgos.json`, en el Excel y en el MD. Nivel y clasificación no
  cambian.

### Guiones y banco

- **Guion detallado:** reescribe la diapositiva 6, ajusta el R5 de la
  diapositiva 8 y suma tres preguntas probables, entre ellas «¿Y si los
  socios no pueden estar un año sin sueldo?».
- **Guion de la presentación y JSON del artifact:** se regeneraron.
- **Banco de preguntas:**
  - las preguntas 6, 82 y 83 se reescribieron con el ajustado;
  - la 91 cambia el R5;
  - se agrega la 92, «¿Y si los socios no pueden estar un año sin
    sueldo?», que responde con el escenario actual como alternativa.

## Cómo se probó

- **Presentación:**
  - el pptx pasa `validate.py --original` contra el respaldo de la versión
    de Samuel;
  - se renderizaron las diapositivas 6 y 8 a 144 ppp.
- **Excel de flujo:** LibreOffice lo recalculó sin caché; sus 3.524 fórmulas
  dan lo mismo que el modelo, sin errores.

## Archivos

- `Fase 3/Defensa_final_Cotizapp.pptx`
- `Fase 3/Cotizapp-Flujo-de-Caja.xlsx`
- `Fase 3/Cotizapp-Matriz-de-Riesgos.xlsx`
- `Fase 3/Cotizapp-Guion-Detallado.docx` y `.pdf`
- `Fase 3/Cotizapp-Guion-Presentacion.pdf`
- `Fase 3/Cotizapp-Preguntas-Comision.pdf`
- `Proyecto/docs/negocio/flujo_caja_modelo.py`
- `Proyecto/docs/negocio/flujo_caja_excel.py`
- `Proyecto/docs/negocio/FLUJO-DE-CAJA.xlsx`
- `Proyecto/docs/negocio/FLUJO-DE-CAJA.md`
- `Proyecto/docs/negocio/GASTOS-Y-ESCENARIO-AJUSTADO.md`
- `Proyecto/docs/negocio/matriz_riesgos.json`
- `Proyecto/docs/negocio/MATRIZ-DE-RIESGOS.md`
- `Proyecto/docs/cambios/README.md`
