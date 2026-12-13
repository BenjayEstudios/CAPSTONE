# Gastos del flujo de caja y escenario ajustado

**Fecha:** 2026-12-12 · **Épica:** KAN-202 · **Ticket:** KAN-205 · **Estado:**
**adoptado por Samuel el 12-12.** La lámina 6 de la presentación usa el
ajustado; el actual queda como alternativa.

Samuel sintió que el gasto era alto y que el equilibrio (mes 14) y la
recuperación (mes 25) llegaban tarde. Este documento explica cada partida de
gasto y propone un **escenario ajustado** que cambia solo gastos, tiempos y
el monto de los créditos de socios.

- **Ningún ingreso cambia:** volumen, ticket, comisión, planes y anticipo
  siguen iguales.
- **Mismo modelo:** `flujo_caja_modelo.py`, con `GASTOS = "ajustado"`.
- **Excel:** `FLUJO-DE-CAJA.xlsx`, con la celda «gastos» de Supuestos en 2.

## Qué pesa más (escenario base, actual)

Detalle por partida, con su motivo y fuente, en
`Fase 3/Cotizapp-Gastos-Explicados.xlsx`, generado por
`gastos_explicados_excel.py`.

| Partida | 60 meses | Año 1 | Tipo |
|---|---|---|---|
| Comisión de Webpay | $172,8 M (45 %) | $6,4 M | Variable: crece con las ventas |
| Impuesto de primera categoría | $78,6 M (20 %) | $0 | Variable: solo con utilidad |
| Sueldos (3 × $500.000) | $90,0 M (23 %) | **$18,0 M** | Fijo |
| Marketing | $18,0 M | $3,6 M | Fijo |
| Intereses del crédito de la empresa | $8,9 M | $3,3 M | Financiero |
| DigitalOcean | $5,9 M | $0,4 M | Fijo por tramos |
| Contabilidad y herramientas | $4,8 M | $1,0 M | Fijo |
| Intereses de los créditos de socios | $3,3 M | $1,6 M | Financiero |
| Facturación electrónica | $2,2 M | $0,2 M | Fijo |
| IA, Brevo, puesta en marcha, timbres y dominio | $2,3 M | $0,8 M | Variable o único |
| **Total** | **$386,8 M** | **$35,3 M** | |

**Lectura:** en 60 meses pesan más Webpay y el impuesto, pero los dos
crecen con las ventas y no generan el hueco de caja. **Lo que hay que
financiar es el año 1**, y ahí los sueldos son $18 M de $35 M (51 %).
Siguen el marketing y los intereses del crédito, que existen solo porque
hay que financiar ese hueco.

## Las palancas del ajustado

Cada palanca es editable en el Excel: columna C de «Escenario de gastos» en
Supuestos.

| Palanca | Actual | Ajustado | Por qué es defendible |
|---|---|---|---|
| Sueldos | $1,5 M al mes desde el mes 1 | $0 meses 1–12 · $750.000 meses 13–24 · $1,5 M desde el 25 | En el primer año los socios aportan trabajo (*sweat equity*), como es habitual en una startup. El medio sueldo parte después del equilibrio |
| Marketing | $300.000 al mes | $100.000 meses 1–6 · $200.000 meses 7–18 · $300.000 desde el 19 | Los primeros proveedores se captan en terreno, con los socios y proveedores ancla por rubro. La pauta pagada sube cuando hay tracción |
| Contabilidad | $80.000 al mes | $40.000 el año 1 | Con pocos documentos basta un contador por boleta |
| DigitalOcean | US$32 → 71 (mes 13) → 150 (mes 37) | US$18 → 71 (mes 19) → 150 (mes 49) | Nivel QA (droplet de 2 GB + Spaces para respaldos fuera) mientras haya menos de ~30 proveedores, que es lo que soporta hoy. Se sube al objetivo con la tracción |
| Facturación SII | Proveedor de DTE desde el mes 7 | Desde el mes 13 | Con ~20 proveedores alcanza el facturador gratuito del SII |
| Créditos de socios | 3 × $3 M | 3 × $2 M | Con estos gastos, $6 M mantienen la caja sobre $1 M sin crédito de empresa |

Quedan igual: puesta en marcha, dominio, Brevo, IA, Webpay, impuesto y
tasas.

## Resultado

| Escenario base | Actual | Ajustado |
|---|---|---|
| Inversión máxima sin financiamiento | $19,5 M (mes 13) | **$2,8 M** (mes 6) |
| Crédito de la empresa necesario | $25,5 M | **$0, no hace falta** |
| Créditos de socios | 3 × $3 M, cuota $113.951 | 3 × $2 M, cuota $75.968 |
| Mes de equilibrio | 14 | **7** |
| Caja positiva sin crédito (payback) | mes 25 (descontado 28) | **mes 11** (descontado 12) |
| Saldo mínimo con créditos | $1,28 M (mes 18) | $1,94 M (mes 7) |
| VAN al 25 % anual | $100,1 M | $120,7 M |
| TIR anual del proyecto | 149 % | 730 % |
| Gasto del año 1 | $35,3 M | $10,9 M |

**Por qué el equilibrio llega en el mes 7:** ese mes termina la gracia de
la comisión de los primeros proveedores. Con el gasto fijo bajo, la
comisión ya cubre los costos. Después del mes 7 ningún mes es negativo,
tampoco cuando vuelven los sueldos (meses 13 y 25).

**La TIR alta no es un argumento:** la inversión es muy chica frente a los
flujos de los años 3 a 5. Mejor presentar el VAN y el payback.

**Otros escenarios con el ajustado:**

- **Optimista:**
  - equilibrio en el mes 7 y payback en el 10;
  - un crédito de empresa de $3 M, porque entran muchos proveedores en
    gracia.
- **Pesimista:**
  - equilibrio en el mes 34 con el actual y en el mes 10 con el ajustado;
  - la caja vuelve a positivo recién en el mes 48;
  - ningún crédito alcanza (saldo mínimo −$10,6 M), igual que con el
    actual.

## Qué decidir

1. **Si los socios aceptan no tener sueldo el primer año.** Es la palanca
   que más mueve: $18 M del año 1. Una variante intermedia, medio sueldo
   desde el mes 1, se prueba cambiando `g_sueldoT1` en el Excel.
2. **Presentación:** decidido. La diapositiva 6 muestra el ajustado, con
   el escenario anterior en gris.
3. **La captación en terreno** del ajustado supone que los socios dedican
   tiempo a vender. Es coherente con la mitigación del riesgo R1 de la
   [matriz de riesgos](MATRIZ-DE-RIESGOS.md).
