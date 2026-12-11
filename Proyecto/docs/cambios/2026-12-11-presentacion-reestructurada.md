# Presentación reestructurada: 14 diapositivas, 20:00 y evidencia en imágenes

**Fecha:** 2026-12-11 · **Épica:** KAN-203 · **Tickets:** KAN-210, KAN-211
(y KAN-208 y KAN-209 por la matriz y el informe)

## Por qué

- **Tiempo.** Las consideraciones del docente para el sábado, que mandan
  sobre la pauta PDF, asignan 20 minutos de exposición (PPT más ejecutable)
  y 10 de preguntas con retroalimentación, 30 en total. Piden concentrarse
  en el problema, la solución y la arquitectura ("un buen ejercicio de
  Ingeniería"), y una demo con usuarios ya creados que muestre lo más
  vistoso. Es una instancia formal y presencial, en auditorio.
- **Evidencia.** En la Fase 2 el indicador que más pesó fue "evidencias"
  (35 %) y fue el más débil. La presentación tenía 0 imágenes.
- Samuel aprobó la reestructuración.

## Presentación (`Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`)

De 16 a 14 diapositivas, con el mismo diseño: layout `TEMAS`, fondo blanco,
rótulo aguamarina `13807B`, título `0B3C5D` y texto `0E2433`. Se editó el
XML: las diapositivas nuevas siguen la estructura de las existentes, las 15
y 16 se borraron con sus notas, relaciones y tipos, y se agregaron 10
imágenes en `ppt/media/`. El zip mantiene el orden de las entradas y sin
compresión, como el original.

| # | Diapositiva | Tiempo | Minuto | Imagen |
|---|---|---|---|---|
| 1 | Cotizapp (equipo, roles y 3 competencias) | 0:30 | 0:00 | — |
| 2 | El problema, con las fuentes en pantalla | 1:30 | 0:30 | — |
| 3 | Objetivos y cumplimiento (✅/🔄 de la matriz) | 0:45 | 2:00 | — |
| 4 | La solución y su propuesta de valor (antes 4 y 5) | 1:30 | 2:45 | Catálogo de QA con fotos |
| 5 | Cómo gana dinero | 1:00 | 4:15 | `negocio/proyeccion-de-ganancias.png` |
| 6 | Arquitectura de la solución (antes 7 y 8) | 2:00 | 5:15 | Diagrama de capas y componentes, nuevo |
| 7 | Datos y seguridad (antes 9 y 10) | 0:45 | 7:15 | — |
| 8 | Infraestructura y despliegue (nueva) | 1:30 | 8:00 | Diagramas de QA y de CI/CD |
| 9 | Ejercicio de ingeniería: proceso y equipo | 1:00 | 9:30 | Gantt por semana |
| 10 | Analítica e IA | 0:50 | 10:30 | Tablero de Metabase |
| 11 | Qué cambió desde la Fase 2 | 0:30 | 11:20 | — |
| 12 | Demostración | 7:00 | 11:50 | Catálogo, comparador del aceite y «Mis productos» |
| 13 | Conclusiones y proyección (nueva) | 1:00 | 18:50 | — |
| 14 | Gracias (QA y repositorio) | 0:10 | 19:50 | — |

**Total: 20:00.** Por bloque: apertura 0:30, problema y solución 4:45,
arquitectura e ingeniería 6:35, demo 7:00 y cierre 1:10. Las notas caben en
su tiempo a 140 palabras por minuto.

**Decisiones de contenido:**

- **Roles** de la portada: los de la sección 6 del informe final (Samuel:
  infraestructura, base de datos y app; Benjamín: ecommerce y calidad;
  Sebastián: API y administración).
- **Problema:** se quitó "lo medimos después" y se citan Sercotec (vía Emol)
  y la CNC con datos del SII.
- **Negocio:** la proyección se presenta como "escenario de trabajo" y se
  aclara el subtotal ($157.924) frente al total con despacho ($166.455).
- **Proceso:** el "ejercicio de ingeniería" (decisiones documentadas,
  arquitectura limpia, CI/CD, pruebas y migraciones versionadas) con el
  desglose de pruebas por capa.
- **KAN-233 a KAN-236,** que se desarrollan la noche del 10-12, figuran
  como "en integración" en las diapositivas 10 y 13. En la demo son
  opcionales, solo si quedan desplegados.
- **Demo de 7:00,** con usuarios ya logueados: comprador 2:15, proveedor
  2:00 (con importar desde Excel e inventario), admin 1:30 y app 1:15.
  Dice qué recortar si van atrasados y qué agregar si la comisión da más
  tiempo.

**Imágenes:**

- Los diagramas de QA y CI/CD se renderizaron con Chrome headless desde la
  página de infraestructura de la sesión orquestadora y se recortaron a su
  `<figure>`.
- El de arquitectura se dibujó en SVG con el mismo estilo.
- Las capturas son de QA del 10-12 (`cotizapp-preview/capturas/`, y «Mis
  productos» de `capturas-preview1-fotos-revision/`).
- La Gantt y Metabase son recortes de los PNG de `docs/`.

**Verificación:**

- Todos los XML parsean, toda relación apunta a una parte que existe y toda
  parte tiene su tipo.
- `testzip()` sin errores.
- Cada diapositiva se renderizó a PNG con un HTML equivalente, leído del
  mismo XML, con Liberation Sans, que tiene las métricas de Arial. Nada
  queda cortado ni se superpone.

## Cifras y de dónde salen

- **Pruebas: 1.354 en 197 archivos.** Se ejecutó cada suite el 10-12 sobre
  `800d803`, contando cada `it()`/`test()`:
  - domain 7, application 434 y backend 191 (`vitest run`);
  - infrastructure 179 (`vitest list`, porque sus tests necesitan MySQL
    con el seed);
  - ecommerce 182 y admin-site 170 (`ng test`);
  - móvil 191 (`flutter test`: 189 pasan y 2 se saltan sin backend local,
    el mismo criterio del 10-12, cuando eran 184 = 182 + 2).
- **Tablas y migraciones:** 27 schemas en
  `packages/infrastructure/src/db/schema/` y 7 migraciones
  (`0000`–`0006`).
- **GitHub:** 35 PRs, todos con merge, y 127 corridas de `ci.yml` al cierre
  del 10-12. En la presentación se dice "más de 120", porque esta noche
  siguen creciendo.
- **Tickets:** 139 en 7 épicas (Jira al 10-12), sin cambio.

En una de tres corridas, un test de ecommerce falló de forma intermitente
(`importar-ofertas.spec.ts:45`, "Cannot read properties of undefined
(reading 'verify')"). Las otras dos pasaron 182 de 182.

## Guion (`Fase 3/Cotizapp-Guion-Presentacion.pdf`)

- **Cómo se generó:** desde las diapositivas y notas del PPTX, a HTML y
  luego a PDF con Chrome headless (7 páginas).
- **Encabezado:** "20 minutos de exposición (PPT + demo) + 10 de
  preguntas". La tabla de tiempos suma 20:00 y tiene un resumen por bloque.
  Ya no aparece "máximo 20 minutos incluyendo preguntas".
- **"Antes de presentar", reescrita:**
  - vestimenta formal;
  - los documentos de las fases 1, 2 y 3 entregados antes;
  - usuarios y sesiones abiertos en pestañas y en el teléfono;
  - planilla, EAN y tarjeta de prueba a mano;
  - checklist del viernes;
  - KAN-233 a 236 solo si quedaron desplegados;
  - las líneas de aprendizaje por completar;
  - ensayo con cronómetro;
  - plan B.

  Los ítems viejos (deploy del PR #27, recarga, EAN, cron y PASARELA)
  quedan tachados como hechos el 10-12.

## Banco de preguntas (`Fase 3/Cotizapp-Preguntas-Comision.pdf`)

Se regeneró desde su texto vigente, que se comprobó idéntico al PDF del
10-12. Quedó en 6 páginas.

- **12:** el APK principal apunta a QA y el de datos simulados es solo el
  respaldo.
- **27:** el desglose de las 1.354 pruebas.
- **27 b, nueva, "¿Son creíbles tantas pruebas?":**
  - qué son: unitarias y de integración, por capa;
  - cómo se cuentan: cada `it()`/`test()`, con su runner;
  - en qué consisten: casos de uso con dobles, rutas con inyección en
    Fastify, repositorios contra MySQL real, y componentes y widgets;
  - dónde corren: en CI en cada PR. Las de repositorios se saltan en CI por
    falta de base, y el E2E sí usa MySQL real.

  Va como "27 b" para no renumerar las preguntas que citan otros
  documentos.

## Otros documentos

- **Informe final** (`Fase 3/Cotizapp-Informe-Final-Ajustado.docx`). Solo
  cambiaron tres frases de los párrafos de las secciones 3, 4 y 5; la
  sección 6 y el formato quedan iguales:
  - 134 → 139 tickets;
  - "175 archivos y cerca de 1.200 pruebas" → 197 archivos y 1.354
    pruebas, con su desglose;
  - "se incorporaron CI/CD, monitoreo y hardening del servidor" → CI/CD,
    respaldos automáticos y monitoreo, con el hardening preparado para
    después de la presentación, porque `endurecer.sh` no se ha corrido.

  Las demás partes del zip son idénticas byte a byte, con el mismo orden y
  compresión. El informe no cita tablas.
- **Matriz** (`evidencias/MATRIZ-OBJETIVOS-EVIDENCIAS.md`):
  - 22 → 27 tablas;
  - la tabla de pruebas con el conteo nuevo;
  - el objetivo 6 sigue 🔄, pero con el respaldo diario y la vigilancia
    activos en QA desde el 10-12; falta hardening, copia fuera del droplet
    y simulacro;
  - el APK de QA como principal;
  - qué capturas ya están en la presentación.
- **`negocio/PRESENTACION-NEGOCIO.md`:** el bloque de negocio ahora es la
  diapositiva 5 (1:00), y se registra la revisión del 11-12.
- **`desarrollo/DEMO-12-12.md`:**
  - la demo es la diapositiva 12, de 7:00;
  - el proveedor dura 2:00, con importar desde Excel e inventario;
  - la app usa el APK de QA y el fake queda de respaldo.

## Pendiente

- **Para Samuel y el equipo:**
  - completar `[APRENDIZAJE DE BENJAMÍN]` y `[APRENDIZAJE DE SEBASTIÁN]`
    en la diapositiva 13;
  - decidir si los supuestos de la proyección se validan; si es así, decir
    "escenario base".
- **Roles:** la pregunta 29 del banco reparte el trabajo distinto que el
  informe y que la portada. No se cambió: falta que el equipo lo confirme.
- **KAN-233 a 236:** si se despliegan, cambiar "en integración" por
  "desplegado" en las diapositivas 10 y 13.
- **Integrador:** agregar la fila de esta entrada en `cambios/README.md`.

## Archivos

- `Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`,
  `Cotizapp-Guion-Presentacion.pdf`, `Cotizapp-Preguntas-Comision.pdf` y
  `Cotizapp-Informe-Final-Ajustado.docx`
- `Proyecto/docs/evidencias/MATRIZ-OBJETIVOS-EVIDENCIAS.md`
- `Proyecto/docs/negocio/PRESENTACION-NEGOCIO.md`
- `Proyecto/docs/desarrollo/DEMO-12-12.md`
- `Proyecto/docs/cambios/2026-12-11-presentacion-reestructurada.md` (nueva)
