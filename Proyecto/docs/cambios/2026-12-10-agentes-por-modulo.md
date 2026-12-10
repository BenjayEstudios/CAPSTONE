# Agentes por módulo en `.claude/agents/`

**Fecha:** 2026-12-10 · **Épica:** KAN-203 · **Ticket:** KAN-211

## Qué cambió

- **Seis definiciones de agentes** en `.claude/agents/`, en la raíz del repo:
  `cotizapp-git`, `cotizapp-infra`, `cotizapp-backend`, `cotizapp-web`,
  `cotizapp-mobile` y `cotizapp-docs`. Cada una dice:
  - su alcance y las rutas que puede tocar;
  - lo que necesita aprobación de Samuel;
  - lo que debe verificar antes de entregar;
  - el formato del informe final.
- **Contexto común** en
  [`docs/desarrollo/AGENTES.md`](../desarrollo/AGENTES.md): el modelo de
  trabajo, el proyecto en una página, ramas y entornos, reglas para todos y
  el estado al 2026-12-10.

## Por qué

Samuel retomó el modelo de trabajo de octubre:
- una sesión orquestadora arma los prompts y verifica;
- cada agente trabaja solo en su módulo, en la misma carpeta y la misma rama;
- solo el agente git escribe en git.

Con el alcance escrito en el repo, cada agente parte con el contexto
completo sin depender de la conversación.

## Archivos

- `.claude/agents/cotizapp-{git,infra,backend,web,mobile,docs}.md`
- `Proyecto/docs/desarrollo/AGENTES.md` y `README.md`
