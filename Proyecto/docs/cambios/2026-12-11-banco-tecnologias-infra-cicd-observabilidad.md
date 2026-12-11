# Banco de preguntas: tecnologías, infraestructura objetivo, CI/CD y observabilidad

**Fecha:** 2026-12-11 · **Épica:** KAN-203 · **Tickets:** KAN-210, KAN-211

## Por qué

Para la presentación del 12-12, Samuel necesita dominar cuatro temas que la
comisión probablemente pregunte:

- por qué se eligió cada tecnología;
- la infraestructura actual frente a la de producción;
- qué corre en cada etapa del CI/CD;
- cómo se observa el sistema.

El banco no los cubría, y la infraestructura objetivo no estaba escrita en
ningún lado.

## Qué cambió

### Banco de preguntas (`Fase 3/Cotizapp-Preguntas-Comision.pdf`)

- **Índice al inicio,** con la sección y el rango de preguntas; cada fila
  enlaza a su sección dentro del PDF.
- **Cuatro secciones nuevas, preguntas 49 a 80:**
  - **¿Por qué esta tecnología?** (49 a 65): una pregunta por tecnología,
    con la alternativa considerada. Cuando el motivo no está en una
    decisión del repo, se dice que es criterio del equipo, sin benchmarks.
  - **Infraestructura actual y objetivo** (66 a 71): qué hay hoy, por qué
    no es producción, la infraestructura objetivo, su costo estimado, por
    qué no Kubernetes y cómo migrar sin cortar el servicio.
  - **CI/CD y pruebas por despliegue** (72 a 76): una tabla que compara la
    propuesta de ChatGPT con lo que corre hoy y con el flujo objetivo, y
    las preguntas sobre pruebas antes del deploy, una migración que falla,
    el rollback, los tipos de prueba y lo que falta para producción.
  - **Observabilidad** (77 a 80): cómo se enteran de una caída (hoy no hay
    aviso automático), cómo se investiga un error, qué se mide y la deuda
    del health-check, que no consulta la base.
- Las preguntas 1 a 48 y la 27 b no cambian: se comprobó que el HTML de
  sus 49 bloques es idéntico.
- Pasa de 7 a 13 páginas.

### Arquitectura

- **`arquitectura/INFRA-OBJETIVO.md`, nuevo.** Contiene:
  - la infraestructura actual y por qué no es producción;
  - la infraestructura objetivo en 8 puntos;
  - el costo estimado con los precios públicos del 11-12, con sus fuentes;
  - el orden de migración y el porqué de cada paso;
  - por qué App Platform y no Kubernetes;
  - el CI/CD de hoy y el objetivo;
  - la observabilidad de hoy y la objetivo.
- Se agregó al índice `arquitectura/README.md` y se enlaza desde la
  sección de costos de `ESCALADO.md`. Esos dos cambios se ubicaron lejos
  de las líneas que modifica la rama `kan-redis-colas`, para no generar
  conflictos.

### Presentación y guion

- No se agregaron diapositivas.
- Nota de la diapositiva 8 (infraestructura y despliegue): suma una frase
  que dice que esto es QA, cuál es la infraestructura objetivo y que
  producción se desplegaría con un tag y aprobación manual.
- Solo cambia `notesSlide8.xml`; 103 entradas y 0 errores en `validar.py`.
- Guion regenerado: 7 páginas y 20:00. Vista previa regenerada.

## Hechos verificados para las respuestas

- **Ramas:** `main` y `dev` no tienen protección ni checks obligatorios en
  GitHub (API de ramas, 11-12). El ambiente `dev` no tiene reglas de
  aprobación.
- **CI:** `ci.yml` corre completo en cada push a `dev-*` y en cada PR a
  `main` o a `dev`. Incluye el E2E con Newman, y Flutter si cambió
  `apps/mobile`.
- **Deploy:** `deploy-dev.yml` construye por SHA y despliega a QA.
  `deploy-oracle.yml` está apagado (`ORACLE_ENABLED`).
- **`desplegar.sh`:** corre con `set -e`, así que si la migración falla
  no levanta la versión nueva. El rollback no corre migraciones.
- **Monitoreo:** `/health-check` no consulta la base. `vigilar.sh` solo
  avisa con `VIGILAR_WEBHOOK_URL`, que en QA no está definida (KAN-163).
  Metabase corre solo en local.
- **KAN-237:** está en `kan-redis-colas` y apagado por defecto. Solo los
  correos del pago pasan por Redis: los webhooks a proveedores **siguen**
  en su tabla de MySQL, con reintentos propios.

## Archivos

- `Fase 3/Cotizapp-Preguntas-Comision.pdf`
- `Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx`
- `Fase 3/Cotizapp-Guion-Presentacion.pdf`
- `Proyecto/docs/arquitectura/INFRA-OBJETIVO.md` (nuevo), `README.md` y
  `ESCALADO.md`
- `Proyecto/docs/cambios/2026-12-11-banco-tecnologias-infra-cicd-observabilidad.md`
  y `cambios/README.md`
- Fuera del repo, en `cotizapp-demo/generadores-presentacion/`:
  - `preguntas.py` (índice y armado por secciones);
  - `secciones_samuel.py` (nuevo, con las preguntas 49 a 80);
  - `spec.py`.
- También fuera del repo: `cotizapp-demo/vista-previa-diapositivas/`.
