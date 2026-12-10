# Modelo de negocio, carta Gantt y alcance para la presentación final

**Fecha:** 2026-12-07 y 2026-12-08 · **Épicas:** KAN-202, KAN-203 ·
**Tickets:** KAN-204, KAN-206, KAN-207, KAN-219 (KAN-205 en pausa), KAN-210

## Qué cambió

Solo documentación; no hay cambios de código.

### Modelo de negocio (KAN-204, KAN-206, KAN-219)

Carpeta nueva [`docs/negocio/`](../negocio/README.md), creada en la reunión
de modelo de negocio del 07-12:

- **Modelo y Canvas:** Business Model Canvas, propuesta de valor para
  comprador y proveedor, y qué recibe cada actor.
- **Cómo gana dinero:** comisión de 8 % + IVA al proveedor, con 6 meses sin
  comisión al lanzar, y plan premium de $29.990 + IVA como hoja de ruta. Va con
  una orden paso a paso, referencias citadas y riesgos.
- **Logística:** el papel de Blue Express (integración preparada vía Envíame).
- **Predicción:** la predicción de precios por kiosco (diseño de KAN-216).
- **Presentación:** el bloque de negocio de la presentación.
- **Evidencia de la reunión:** el acta y la agenda.

### Decisiones

**Cerradas** en [`DECISIONES-CERRADAS.md`](../decisiones/DECISIONES-CERRADAS.md):

- El precio de la oferta es el **precio por caja**. Era la decisión abierta
  12; se implementa en KAN-212.
- La regla de los $1.000 es una **alerta al proveedor**, con umbral = el
  mayor entre $1.000 y 5 %. Se implementa en KAN-213.
- **Alcance de cada rol:**
  - las fotos las cargan solo el equipo interno;
  - el editor tiene un dashboard de catálogo;
  - el rol administrador se llama `admin_general`;
  - reembolsos y liquidaciones son solo del administrador;
  - hay un usuario por organización.
- **Alcance para la presentación:**
  - el plan premium queda solo como modelo de negocio;
  - las fotos salen de Open Food Facts;
  - la tecnología emergente se refuerza con los KPIs y Metabase;
  - la IA se presenta como hoja de ruta.

**Abiertas** en `DECISIONES-ABIERTAS.md`: se sacó la 12 y se anotó el avance
de la 14 (tecnología emergente).

### Carta Gantt (KAN-207)

En [`docs/epicas/`](../epicas/README.md):

- `GANTT-COTIZAPP.xlsx`, con la hoja de datos y dos Gantt que se dibujan
  solas;
- la imagen y el PDF.

Fase 1 y Fase 2 muestran lo realizado según git y esta bitácora; Fase 3, lo
planificado en Jira hasta el 12-12. En Jira se completaron las fechas de las
épicas y de los tickets abiertos.

### Material de la presentación (KAN-210)

En `Fase 3/`, junto a la guía oficial de la presentación:

- **PPT:** solo los temas por diapositiva, con el guion en las notas del
  orador (16 diapositivas, 20 minutos con la demo).
- **Guion:** en PDF.
- **Banco de preguntas:** 31 preguntas probables de la comisión.

## Por qué

- **Feedback de la evaluación de Fase 2:**
  - "explicar claramente cómo gana dinero", dicho dos veces;
  - precio por mayor;
  - proveedores $1.000 sobre el más barato;
  - Blue Express;
  - predicción por kiosco;
  - carta Gantt.
- **El documento "Mínimos para un proyecto de tesis":** pide modelo de
  negocio, planificación y al menos una tecnología emergente.

## Pendiente

- **KAN-205:** espera los supuestos del equipo.
- **`DECISIONES-CERRADAS.md`:** pasa de 200 líneas y hay que dividirlo
  (KAN-211).
