# Flujo de caja a 60 meses con créditos de los socios y de la empresa

**Fecha:** 2026-12-12 · **Épica:** KAN-202 · **Ticket:** KAN-205

## Por qué

La proyección de ganancias del 11-12 era de 36 meses. No tenía
financiamiento ni impuesto, y le faltaban costos e ingresos que se
agregaron después: el correo real (Brevo), la carga de listas con IA, la
infraestructura objetivo, la facturación electrónica y la liquidación
anticipada. Samuel pidió rehacer el flujo de caja para la presentación de
Fase 3 (12-12), con dos supuestos de financiamiento:

- cada integrante pide un crédito de consumo de $3 M;
- la empresa pide el crédito mínimo para que la caja nunca baje de $1 M.

## Qué cambió

- **Modelo nuevo, `negocio/flujo_caja_modelo.py`.** Calcula 60 meses y
  reusa los supuestos de `proyeccion_modelo.py` sin cambiarlos. Suma:
  - los costos nuevos;
  - la liquidación anticipada, con sus tramos;
  - el impuesto de primera categoría, con pérdidas de arrastre y los
    intereses de la empresa como gasto;
  - las tablas francesas de los créditos;
  - VAN, TIR y payback.

  El crédito de la empresa se calcula de dos formas que coinciden: una
  fórmula cerrada (el flujo de $1 prestado) y una búsqueda de $500.000 en
  $500.000.
- **Excel nuevo, `negocio/FLUJO-DE-CAJA.xlsx`.** Lo genera
  `flujo_caja_excel.py` y tiene cuatro hojas: Resumen, Supuestos, Flujo
  mensual y Créditos.
  - Cada supuesto tiene un nombre definido; las 3.484 fórmulas usan esos
    nombres (`com`, `empTasa`...).
  - El crédito de la empresa se recalcula solo al cambiar una tasa, la
    gracia o el colchón.
  - Una celda permite probar un monto manual.

  Copia en `Fase 3/Cotizapp-Flujo-de-Caja.xlsx`.
- **`negocio/FLUJO-DE-CAJA.md`:** supuestos con su motivo, resultado,
  escenarios, sensibilidad, cómo se dimensionó el crédito y riesgos.
- **Artifact nuevo, "Flujo de caja de Cotizapp".** Muestra los KPIs, el
  gráfico interactivo del saldo con y sin financiamiento, el cálculo del
  crédito, las tablas de créditos y la de cada año, la comparación, los
  escenarios y los supuestos.
- **Índices y enlaces:** `negocio/README.md`, un enlace desde
  `PROYECCION-DE-GANANCIAS.md` y este cambio en `cambios/README.md`.

## Resultado (escenario base)

| | Proyección (11-12) | Flujo de caja (12-12) |
|---|---|---|
| Equilibrio mensual | mes 14 | mes 14 |
| Recupera la inversión | mes 25 | mes 25 (descontado, mes 28) |
| Inversión máxima | $18,6 M | $19,5 M |
| Crédito de la empresa | — | **$25,5 M**: 6 meses a $306.000 y luego una cuota de $776.501 |
| Créditos de los socios | — | 3 × $3 M, cuota de $113.951 cada uno |
| Saldo mínimo con los créditos | — | $1,28 M, en el mes 18 |
| VAN (25 % anual) y TIR | — | $100,1 M y 149 % anual |

En el escenario pesimista ningún crédito alcanza. En el optimista basta
con $15,5 M.

## Decisiones tomadas en el cálculo

Supuestos visibles, editables en el Excel:

- **Volumen del mes 36 al 60:** se crece a la mitad del ritmo de los meses
  12 a 36.
- **Liquidación anticipada:** la pide el 10 % de los proveedores, dos
  veces al mes.
- **Facturación electrónica:** un proveedor de DTE desde el mes 7, a
  $40.000 al mes.
- **Brevo pagado** (US$25 al mes) al pasar de 6.000 correos al mes.
- **Impuesto de timbres** de 0,8 % en ambos créditos.
- **Tasa de descuento** de 25 % anual.
- **Contrato de reserva de productos:** solo se nombra como riesgo u
  oportunidad; no entra en los números porque no está definido.

## Verificación

- Se generó el Excel sin valores en caché y LibreOffice 24.2 lo recalculó
  en un contenedor Docker. Las 3.484 fórmulas dan lo mismo que el modelo,
  sin ningún error en las celdas.
- Se probaron cuatro variantes en LibreOffice, con el mismo resultado que
  el modelo:
  - gracia de 12 meses: $22,0 M;
  - escenario optimista: $15,5 M;
  - monto manual de $20 M: «No» respeta el colchón;
  - sin sueldos: crédito $0.
- El artifact se revisó con Chrome headless a 1280 y 420 px.

## Archivos

- `Proyecto/docs/negocio/flujo_caja_modelo.py` (nuevo)
- `Proyecto/docs/negocio/flujo_caja_excel.py` (nuevo)
- `Proyecto/docs/negocio/FLUJO-DE-CAJA.xlsx` (nuevo)
- `Proyecto/docs/negocio/FLUJO-DE-CAJA.md` (nuevo)
- `Proyecto/docs/negocio/README.md`
- `Proyecto/docs/negocio/PROYECCION-DE-GANANCIAS.md` (un enlace)
- `Proyecto/docs/cambios/README.md`
- `Fase 3/Cotizapp-Flujo-de-Caja.xlsx` (nuevo)
