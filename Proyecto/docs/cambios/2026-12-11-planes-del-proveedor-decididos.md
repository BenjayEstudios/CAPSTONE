# Planes del proveedor decididos: Básico, Premium y Empresa

**Fecha:** 2026-12-11 · **Épicas:** KAN-202 y KAN-203 · **Tickets:** KAN-204,
KAN-205, KAN-210 y KAN-243

## Por qué

Samuel decidió los planes del proveedor el 11-12. Hasta ese día había un
solo premium decidido y una propuesta de niveles sin cerrar. La decisión
cambia el modelo de negocio, la proyección y lo que se dice en la
presentación.

## La decisión

| Plan | Precio | Qué incluye |
|---|---|---|
| Básico | Solo la comisión de 8 % + IVA | Todo lo que hace funcionar el marketplace, más la carga de la lista con IA hasta 3 lecturas al mes |
| Premium | $29.990 + IVA al mes | Analítica avanzada, IA sin tope y la predicción cuando exista |
| Empresa | $59.990 + IVA al mes | API y webhooks, inventario con lector, varios usuarios y soporte prioritario |

La gracia de 6 meses es solo de la comisión: los planes pagados se cobran
desde el día 1. Motivo y detalle en
[DECISIONES-CERRADAS.md](../decisiones/DECISIONES-CERRADAS.md#tres-planes-del-proveedor-básico-premium-y-empresa-2026-12-11)
y [PLANES-DEL-PROVEEDOR.md](../negocio/PLANES-DEL-PROVEEDOR.md).

## Qué cambió

### Negocio

- **`PLANES-DEL-PROVEEDOR.md`:** se reescribió como decisión. Incluye:
  - la tabla de planes y el porqué;
  - qué está implementado de cada plan;
  - lo que falta (KAN-243): el plan en la organización, `requirePlan`, el
    contador mensual de IA (con migración), el cobro con la liquidación y
    el aviso del fin de la gracia.
- **`MODELO-DE-NEGOCIO.md`:** la tabla «Qué recibe cada actor» suma una
  columna Empresa y la fila de la carga con IA. Las preguntas abiertas
  sobre el premium quedan respondidas.
- **`COMO-GANA-DINERO.md`:** fila nueva del plan Empresa y regla de cobro
  desde el día 1.
- **`INCORPORACION-DE-PROVEEDORES.md`:** el inventario va en el plan
  Empresa.
- **`PRESENTACION-NEGOCIO.md`:** diapositivas 3 y 4, respuestas 11, 14 y
  17, y una línea en la bitácora de revisiones.
- **`negocio/README.md`:** se actualizó el índice.

### Decisiones y épicas

- **`DECISIONES-CERRADAS.md`:** sección nueva con el motivo.
- **`EPICA-KAN-88-plataforma.md`:** KAN-243 ya no «requiere decisión».

### Proyección (KAN-205)

- **`proyeccion_modelo.py`:** suma el plan Empresa (3 %, 5 % y 8 % de
  adopción a $59.990) y cobra los planes desde el mes 1. Las salidas de
  sensibilidad ahora incluyen «planes gratis 6 meses» y «sin Empresa».
- **`proyeccion_excel.py`:**
  - dos filas de supuestos nuevas;
  - la columna «Ingreso planes» suma el Empresa;
  - el interruptor de gracia de los planes queda en 0.
- **`proyeccion_grafico.py`:** pie al día y salida opcional por argumento.
- **Regenerados:** el CSV (la columna `ingreso_premium` pasa a llamarse
  `ingreso_planes`), el Excel y el gráfico.
- **Verificación:** se comprobó a mano la fórmula nueva del Excel en el mes
  12 del escenario base: da $179.950, igual que el modelo.

| Escenario base | Antes | Ahora |
|---|---|---|
| Equilibrio mensual | mes 15 | **mes 14** |
| Recupera la inversión | mes 26 | **mes 25** |
| Inversión máxima | $19,8 M | **$18,6 M** |
| Ingresos al mes en el mes 36 | $12,9 M | $13,2 M |
| Acumulado al mes 36 | +$59,2 M | +$64,6 M |

En el pesimista, la inversión máxima pasa de $38,0 M a $36,9 M. En el
optimista, la recuperación pasa del mes 16 al 15, y la inversión máxima de
$20,1 M a $18,5 M.

### Entregables

- **Presentación (diapositiva 5):**
  - «Planes: Básico sin mensualidad · Premium $29.990 · Empresa $59.990 +
    IVA al mes»;
  - «6 meses sin comisión para cada proveedor nuevo»;
  - las cifras del escenario de trabajo: mes 14, ≈ $19 M y mes 25;
  - el gráfico nuevo;
  - una nota sobre los planes.

  Solo cambian `slide5.xml`, su nota y la imagen; `validar.py` da 0
  errores. El guion sigue en 20:00.
- **Banco:**
  - la 2, la 6 y la 36 se reescribieron;
  - la 36 b es nueva: «¿Qué incluye cada plan y por qué la IA está en el
    Básico con tope?»;
  - la 71 d se corrigió: desde KAN-259 los documentos se descargan por un
    endpoint con permisos.
- **Informe (`.docx`):** los dos planes pagados y las cifras de la
  proyección (mes 14, unos $19 millones y mes 25). Solo cambia
  `word/document.xml`.
- **Artifacts:**
  - «Planes del proveedor» pasa de propuesta a decisión: precio del
    Empresa, la IA en el Básico con tope (marcada Parcial porque el tope no
    existe) y la fila del tope en «lo que falta»;
  - en «Infraestructura de Cotizapp», la sección de almacenamiento recoge
    el endpoint de KAN-259.

## Archivos

- `Proyecto/docs/negocio/`: `PLANES-DEL-PROVEEDOR.md`, `MODELO-DE-NEGOCIO.md`,
  `COMO-GANA-DINERO.md`, `INCORPORACION-DE-PROVEEDORES.md`,
  `PRESENTACION-NEGOCIO.md`, `PROYECCION-DE-GANANCIAS.md`, `README.md`,
  `proyeccion_modelo.py`, `proyeccion_excel.py`, `proyeccion_grafico.py`,
  `PROYECCION-DE-GANANCIAS.csv`, `PROYECCION-DE-GANANCIAS.xlsx` y
  `proyeccion-de-ganancias.png`
- `Proyecto/docs/decisiones/DECISIONES-CERRADAS.md`
- `Proyecto/docs/epicas/EPICA-KAN-88-plataforma.md`
- `Fase 3/`: la presentación, el guion, el banco y el informe
- `Proyecto/docs/cambios/2026-12-11-planes-del-proveedor-decididos.md` y
  `cambios/README.md`
- Fuera del repo, en `cotizapp-demo/generadores-presentacion/`: `spec.py`,
  `preguntas.py`, `secciones_samuel.py` e `img/proyeccion.png`; y
  `cotizapp-demo/vista-previa-diapositivas/`
