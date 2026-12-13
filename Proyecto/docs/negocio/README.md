# Negocio

Cómo gana dinero Cotizapp, cuánto podría ganar y cómo se presenta. Responde al
feedback de la evaluación de Fase 2 ("explicar claramente cómo gana dinero").
Épica KAN-202: KAN-204, KAN-205, KAN-206 y KAN-219.

| Archivo | Qué contiene |
|---|---|
| [MODELO-DE-NEGOCIO.md](MODELO-DE-NEGOCIO.md) | Business Model Canvas, propuesta de valor para comprador y proveedor, y qué recibe cada actor (KAN-219). **Es la puerta de entrada.** |
| [COMO-GANA-DINERO.md](COMO-GANA-DINERO.md) | Fuentes de ingreso con su mecánica, quién paga, cuánto y cuándo; una orden paso a paso; referencias citadas; riesgos (KAN-204). |
| [LOGISTICA-BLUE-EXPRESS.md](LOGISTICA-BLUE-EXPRESS.md) | Qué ofrece Blue Express, qué decidió el equipo y cómo entra en el modelo y en KAN-215. |
| [PREDICCION-PRECIOS-KIOSCO.md](PREDICCION-PRECIOS-KIOSCO.md) | Qué se predice, con qué datos y método, cómo se muestra, quién paga y cuánto suma (KAN-206). |
| [PROYECCION-DE-GANANCIAS.md](PROYECCION-DE-GANANCIAS.md) | Proyección a 36 meses en tres escenarios: punto de equilibrio, inversión máxima y sensibilidad, con un Excel editable con fórmulas, el CSV, el gráfico y el modelo en Python (KAN-205). **Supuestos propuestos, por validar.** |
| [FLUJO-DE-CAJA.md](FLUJO-DE-CAJA.md) | Flujo de caja a 60 meses con los costos nuevos, la liquidación anticipada, el impuesto y el financiamiento: 3 créditos de consumo de los socios y el crédito de la empresa calculado para que la caja nunca baje de $1 M. VAN, TIR y payback. Excel con fórmulas (`FLUJO-DE-CAJA.xlsx`), generado por `flujo_caja_excel.py` desde `flujo_caja_modelo.py` (KAN-205). **Supuestos por validar.** |
| [GASTOS-Y-ESCENARIO-AJUSTADO.md](GASTOS-Y-ESCENARIO-AJUSTADO.md) | Cada partida de gasto del flujo de caja con su peso y su motivo, y el escenario ajustado (lean) con sus palancas: inversión de $2,8 M, sin crédito de empresa, equilibrio en el mes 7. Excel en `Fase 3/Cotizapp-Gastos-Explicados.xlsx` (`gastos_explicados_excel.py`). **Propuesta, por decidir.** |
| [MATRIZ-DE-RIESGOS.md](MATRIZ-DE-RIESGOS.md) | Los 19 riesgos del proyecto y del negocio: probabilidad, impacto, nivel, mitigación, contingencia, responsable y estado, con el mapa de calor. Excel en `Fase 3/Cotizapp-Matriz-de-Riesgos.xlsx`, generado por `matriz_riesgos_excel.py` desde `matriz_riesgos.json`. |
| [INCORPORACION-DE-PROVEEDORES.md](INCORPORACION-DE-PROVEEDORES.md) | Cómo se suma un proveedor sin rehacer su inventario: el cupo Cotizapp, la escalera de integración (Excel, archivo, API, conector), el módulo de inventario como servicio pagado, la gestión del cambio y el contrato. **Propuesta por validar.** |
| [PLANES-DEL-PROVEEDOR.md](PLANES-DEL-PROVEEDOR.md) | Los tres planes del proveedor (Básico, Premium $29.990 y Empresa $59.990 + IVA), **decididos el 11-12**: qué incluye cada uno, qué está implementado y qué falta (KAN-243). |
| [PRESENTACION-NEGOCIO.md](PRESENTACION-NEGOCIO.md) | Las 4 diapositivas del bloque de negocio para el 12-12, con qué decir y su duración, y el banco de 17 preguntas probables con respuestas cortas. |
| [ACTA-REUNION-2026-12-07.md](ACTA-REUNION-2026-12-07.md) | Lo que se decidió en la reunión de modelo de negocio, con su motivo y lo que quedó abierto. Sirve de evidencia. |
| [AGENDA-REUNION-2026-12-07.md](AGENDA-REUNION-2026-12-07.md) | La pauta de esa reunión: datos de partida y opciones evaluadas por tema. |

Pendiente en esta carpeta: que el equipo valide los supuestos de la
proyección, en el artifact "Supuestos de la proyección" o directo en
`SUP` de `proyeccion_modelo.py`, y regenerar el CSV y el gráfico. Las
preguntas están al final de [PROYECCION-DE-GANANCIAS.md](PROYECCION-DE-GANANCIAS.md#qué-falta-validar).

Regla de la carpeta: toda cifra es un **supuesto** con su motivo o un **dato**
con su fuente. Lo que no está decidido queda como pregunta abierta y no se
rellena.
