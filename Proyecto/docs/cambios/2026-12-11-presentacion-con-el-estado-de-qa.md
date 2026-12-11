# Presentación con el estado de QA tras el deploy del 11-12

**Fecha:** 2026-12-11 · **Épica:** KAN-203 · **Tickets:** KAN-210, KAN-211
(y KAN-208 por la matriz)

## Por qué

El 11-12 por la tarde se desplegó QA (PR #36 y #37, deploy `53049e9`) con:

- KAN-233 a KAN-236;
- las migraciones 0007 y 0008;
- el logo nuevo;
- los diagramas.

La presentación todavía decía "implementado y probado" para cosas que ya
están en QA, usaba capturas con el ícono viejo y no mostraba la
infraestructura objetivo. El diseño de los correos (KAN-234, mejora) sumó
pruebas.

## Estado de QA que refleja

| Función | Estado en QA |
|---|---|
| Correo real | Activo con Brevo por el puerto 2525; todos los correos van a la casilla de Samuel |
| Plantillas de correo | En el admin |
| Diseño de los correos | Llega en el próximo deploy |
| Tareas programadas | Las corre el backend; el cron quedó solo con el respaldo y `vigilar.sh` |
| PayPal | Implementado, no configurado; en QA solo está Webpay |
| Carga con IA | Desplegada, pero sin la clave de Anthropic |

## Qué cambió

### Presentación (`Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`)

Siguen siendo 14 diapositivas y 20:00.

| # | Cambio |
|---|---|
| 1 | Logo horizontal nuevo arriba a la derecha |
| 3 | Objetivo 4: "Webpay en QA; PayPal implementado" |
| 4 | Captura nueva del catálogo de QA con el logo nuevo (11-12) |
| 8 | El diagrama de la infraestructura actual (con el CI/CD) reemplaza a las dos imágenes anteriores; se suma una miniatura de la infraestructura objetivo. Nuevos puntos y notas: "esto es QA; el objetivo es…" |
| 9 | 37 PRs, más de 160 corridas de CI y 1.570 pruebas con el desglose nuevo; en la nota, 222 archivos |
| 10 | IA: desplegada en QA, se activa con la clave de Anthropic |
| 12 | Captura nueva de la búsqueda de «aceite» con el logo nuevo. En la nota: qué mostrar de lo nuevo, sin PayPal y con la IA en local |
| 13 | "En QA desde el 11-12", y una línea nueva sobre la cola con Redis (KAN-237). Los espacios de Benjamín y Sebastián siguen igual |
| 14 | Logo horizontal nuevo |

### Diagrama de la infraestructura actual

`infra-actual-qa` se actualizó con el estado de QA:

- el planificador está activo en el backend;
- el cron ya no corre los jobs;
- PayPal está implementado pero no configurado;
- la IA se activa con la clave.

Se actualizó en `docs/arquitectura/diagramas/` y en
`cotizapp-demo/diagramas/`.

### Guion, banco, informe y matriz

- **Guion:** se regeneró desde el PPTX. Dura 20:00 y tiene 8 páginas.
- **Banco de preguntas:** la 27 y la 27 b tienen el recuento nuevo, y la 39
  explica que la IA está desplegada pero sin clave (se muestra en local).
- **Informe** (`.docx`, editado en el XML) y **matriz de evidencias:**
  llevan el recuento nuevo.

## Recuento de pruebas

Conteo en `dev-smy`, commit `c794486`, corriendo cada suite. Infrastructure
corrió contra una base local propia con las migraciones y el seed. Todas
pasan.

| Suite | Antes | Ahora | Archivos |
|---|---|---|---|
| domain | 7 | 13 | 3 |
| application | 509 | 526 | 44 |
| infrastructure | 209 | 209 | 36 |
| backend | 220 | 220 | 38 |
| ecommerce | 193 | 193 | 33 |
| admin-site | 199 | 203 | 30 |
| móvil (204 pasan, 2 se saltan) | 199 | 206 | 38 |
| **Total** | **1.536** | **1.570** | **222** |

## Cómo se verificó

- `validar.py`: 105 entradas, 0 errores y sin compresión.
- Vista previa regenerada; se revisaron las diapositivas 1, 3, 4, 8, 9, 10,
  12, 13 y 14. No hay textos desbordados, y los diagramas y capturas se
  insertaron en 2x.
- Las capturas nuevas se tomaron de QA con Chrome sin sesión iniciada.
- La captura de «Mis productos» no muestra el ícono viejo: el panel usa un
  título de texto que no cambió.
- 37 PRs y 163 corridas del CI, consultados con `gh` el 11-12.

## Archivos

- `Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`
- `Fase 3/Cotizapp-Guion-Presentacion.pdf`
- `Fase 3/Cotizapp-Preguntas-Comision.pdf`
- `Fase 3/Cotizapp-Informe-Final-Ajustado.docx`
- `Proyecto/docs/evidencias/MATRIZ-OBJETIVOS-EVIDENCIAS.md`
- `Proyecto/docs/arquitectura/diagramas/`: `generar.py`,
  `infra-actual-qa.svg` e `infra-actual-qa.png`
- `Proyecto/docs/cambios/2026-12-11-presentacion-con-el-estado-de-qa.md` y
  `cambios/README.md`
- Fuera del repo:
  - `cotizapp-demo/generadores-presentacion/`: `spec.py`, `guion.py`,
    `preguntas.py` e `img/`, con el logo, los diagramas y dos capturas
    nuevas;
  - `cotizapp-demo/diagramas/`;
  - `cotizapp-demo/vista-previa-diapositivas/`.
