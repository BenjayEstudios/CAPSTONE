# Presentación del 12-12: flujo de caja, operación, diagramas con íconos y tecnología emergente

**Fecha:** 2026-12-12 · **Épicas:** KAN-202 y KAN-203 · **Tickets:** KAN-205

## Por qué

El mismo día de la presentación de Fase 3, Samuel pidió varios cambios:

- llevar a la presentación el flujo de caja con créditos
  ([FLUJO-DE-CAJA.md](../negocio/FLUJO-DE-CAJA.md));
- dejar claras cinco reglas del negocio: SII, despacho, liquidaciones,
  contrato de reserva y documentos del proveedor;
- dibujar los diagramas de infraestructura con menos texto y más íconos;
- hacer explícitas la tecnología emergente y el BI descriptivo, que el
  profesor no vio en la Fase 2.

## Qué cambió

### Diagramas (`arquitectura/diagramas/`)

- `generar.py` se reescribió. Los íconos son más grandes, las etiquetas
  tienen de una a tres palabras y ya no hay leyendas ni párrafos.
- Colores de la marca: petróleo para DigitalOcean, turquesa para los
  servicios externos y gris para el CI/CD.
- Se agregaron glifos: usuario, contenedor, servidor, respaldo, globo,
  rollback y migraciones.
- Los nombres de archivo no cambian. Se actualizó el `README.md`.
- El detalle de cada diagrama pasó a las notas del guion.

### Presentación

Los generadores están en `cotizapp-demo/generadores-presentacion`, fuera
del repo. La presentación pasa a tener 16 diapositivas y sigue durando
20:00.

- **Nuevas:**
  - «Flujo de caja y financiamiento»: cifras y gráfico del saldo de caja.
  - «Cómo opera: impuestos, despacho y pagos».
  - «Infraestructura hoy: QA» e «Infraestructura objetivo: producción»,
    cada una con su diagrama a lo ancho.
- **Reescritas:**
  - «Cómo gana dinero»: suma los planes y la liquidación anticipada; sale
    el gráfico de la proyección.
  - «Tecnología emergente e inteligencia de negocio»: la IA de las listas
    de precios, con una figura de foto → Claude → ofertas, y el BI
    descriptivo.
  - «Conclusiones».
- **Sale:** «Qué cambió desde la Fase 2». Su contenido pasa a la línea
  «Feedback de la Fase 2» de las conclusiones.
- **Tiempos:** la demo baja de 7:00 a 6:00, y otras diapositivas se
  recortan entre 10 y 15 segundos.

En `spec.py`:

- `CREDITO_GRACIA_MESES` (6 o 12) cambia el crédito de la empresa, que
  queda en $25,5 M o $22,0 M. Las cifras se leen de `flujo_caja_modelo.py`
  a través de `flujo_datos.py`.
- `FUNCIONES_12_12` lista las funciones en las que se trabaja hoy. Ninguna
  se afirma como hecha hasta que se marque en `True`.

Se regeneraron el guion y el banco de preguntas:

- 6 y 23 quedan al día;
- 82 a 90 son nuevas: crédito, VAN y TIR, SII, despacho, contrato de
  reserva, liquidación anticipada, tecnología emergente, BI descriptivo y
  documentos del proveedor.

## Archivos

- `Proyecto/docs/arquitectura/diagramas/generar.py`
- `Proyecto/docs/arquitectura/diagramas/infra-actual-qa.svg` y `.png`
- `Proyecto/docs/arquitectura/diagramas/infra-objetivo.svg` y `.png`
- `Proyecto/docs/arquitectura/diagramas/cicd-flujo.svg` y `.png`
- `Proyecto/docs/arquitectura/diagramas/README.md`
- `Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`
- `Fase 3/Cotizapp-Guion-Presentacion.pdf`
- `Fase 3/Cotizapp-Preguntas-Comision.pdf`
