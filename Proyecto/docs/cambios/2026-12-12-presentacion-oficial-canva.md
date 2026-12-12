# Presentación oficial (Canva) actualizada al 12-12

**Fecha:** 2026-12-12 · **Épicas:** KAN-202 y KAN-203 · **Ticket:** KAN-205

## Por qué

La presentación que se expone es la de Canva
(`Defensa_final_Cotizapp_canvas.pptx`, en el escritorio de Samuel), no la que
arman los generadores de `cotizapp-demo`. Había que llevarle lo nuevo del
12-12 sin tocar su diseño.

## Qué cambió

El resultado queda en `Fase 3/Defensa_final_Cotizapp.pptx`. El original y su
lock no se tocaron. Se editó el XML de una copia: los colores salen del tema,
la fuente es la del tema (Calibri) y los íconos son los del propio deck,
recoloreados. Pasa de 14 a 17 diapositivas y sigue durando 20:00.

### Diapositivas nuevas

- **6, «Flujo de caja y financiamiento»:**
  - equilibrio en el mes 14, payback en el mes 25, VAN de $100,1 M y TIR de
    149 %;
  - 3 × $3 M de los socios y el crédito de la empresa de $25,5 M, con 6
    meses de gracia ($22,0 M con 12);
  - el gráfico del saldo de caja.
- **7, «Cómo opera»:**
  - facturación por un proveedor autorizado por el SII;
  - los tres casos de despacho;
  - los documentos del proveedor, con inicio de actividades;
  - la nómina de los martes y el depósito anticipado por tramos;
  - el contrato de reserva, como propuesta en evaluación.
- **14, «Nuevo el 12-12»:** 12 tarjetas con íconos, con las funciones
  integradas ese día.

### Diapositivas actualizadas

| Diapositiva | Qué cambió |
|---|---|
| 4 | Pie del catálogo: sin Frutas y verduras ni productos sin stock. |
| 5 | Planes Básico, Premium y Empresa en lugar del gráfico viejo de la proyección (mes 15, mes 26, $20 M). |
| 8 | El diagrama de arquitectura dice 31 tablas y 11 migraciones. |
| 9 | 31 tablas y 11 migraciones, de la 0000 a la 0010. |
| 10 | Diagramas de infraestructura nuevos, con íconos. |
| 11 | 167 tickets, 41 PRs, más de 200 corridas de CI, 2.060 pruebas, el gráfico por capa y la Gantt del 11-12. |
| 12 | «Tecnología emergente: IA y BI descriptivo», con la figura de la lista leída por Claude. |
| 15 | La demo dura 6 minutos. |
| 16 | «Siguiente» suma el deploy del 12-12. |

Las notas de todas las diapositivas traen los tiempos nuevos.

### Guion y banco de preguntas

- El guion (`Fase 3/Cotizapp-Guion-Presentacion.pdf`) se regenera desde
  este deck con `guion_canva.py`, en `cotizapp-demo/generadores-presentacion`.
- El banco de preguntas pasa a 2.060 pruebas en las preguntas 27 y 27 b, y a
  las 8 plantillas de correo en la 48.

## Fuentes de las cifras

- **Pruebas, tablas y migraciones:** la integración final del 12-12 (rama
  `worktree-agent-a2cac572568ecdce7`, `e9b3216`).
  - Pruebas: 55 + 621 + 248 + 272 + 315 + 296 + 253 = 2.060.
  - Tablas: 31 en `DataBase/init/01-schema.sql`.
  - Migraciones: 11, de la 0000 a la `0010_anulacion_lineas`.
  - Plantillas de correo: 8, según `plantilla-correo.dto.ts`.
- **Catálogo:** la entrada de integración del 12-12.
- **Tickets:** `epicas/README.md`, 167 tickets al 11-12.
- **PRs y corridas:** `gh pr list` (41) y `gh run list` (206).
- **Flujo de caja:** `negocio/flujo_caja_modelo.py`.
