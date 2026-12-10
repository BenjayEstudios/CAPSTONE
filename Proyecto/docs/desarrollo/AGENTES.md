# Agentes del proyecto

Cómo trabajan en paralelo los agentes de Claude Code en Cotizapp. Las
definiciones de cada uno están en [`.claude/agents/`](../../../.claude/agents/)
(raíz del repo `CAPSTONE/`). Este documento es el contexto común que todos
leen antes de empezar.

## El modelo de trabajo

- **Samuel** (GitHub `Smyca`, Infraestructura) decide. Una sesión
  **orquestadora** revisa el estado (repo, GitHub, Jira), arma los prompts y
  verifica lo que entregan los agentes.
- **Un agente por módulo**, todos en la misma carpeta
  (`/home/smyca/Desktop/PROJECTS/CAPSTONE`, rama `dev-smy`). Cada uno toca
  solo las rutas de su módulo, así que no se pisan.
- **Solo el agente git escribe en git.** Los demás nunca hacen `git add`,
  `commit`, `checkout`, `stash`, `reset`, `merge` ni `push`. Al terminar
  entregan la lista de archivos tocados y un mensaje de commit sugerido con
  la clave del ticket.

| Agente | Archivo | Rutas propias |
|---|---|---|
| Git y GitHub | `cotizapp-git` | Ninguna: solo commits, ramas y PRs |
| Infraestructura | `cotizapp-infra` | `Proyecto/infra/`, `.github/`, Dockerfiles, `docker-compose*.yml`, `Proyecto/DataBase/bi/`, el droplet |
| Backend y base de datos | `cotizapp-backend` | `Proyecto/apps/backend/`, `Proyecto/packages/`, `Proyecto/DataBase/` (salvo `bi/`) |
| Web | `cotizapp-web` | `Proyecto/apps/ecommerce/`, `Proyecto/apps/admin-site/` |
| Mobile | `cotizapp-mobile` | `Proyecto/apps/mobile/` |
| Documentación y presentación | `cotizapp-docs` | `Proyecto/docs/` (salvo la entrada propia de cada agente), `Fase 3/` |

Cada agente escribe su propia entrada en `Proyecto/docs/cambios/` y agrega
su fila al índice `cambios/README.md`. El agente git commitea solo la fila
que corresponde.

## El proyecto en una página

Cotizapp es un marketplace B2B de alimentos: almacenes y restaurantes
comparan precio, plazo y calificación entre distribuidores y pagan varios
proveedores en un solo carro. Es el capstone de Ingeniería en Informática
(Duoc UC). **La presentación final es el sábado 12-12-2026.**

- **Monorepo** pnpm + Turborepo en `Proyecto/`, arquitectura limpia:
  `apps/backend → application → domain ← infrastructure`. Detalle en
  `Proyecto/CLAUDE.md` y `docs/arquitectura/`.
- **Apps:**
  - `backend`: Fastify + Drizzle + MySQL 8.4.
  - `ecommerce` y `admin-site`: Angular.
  - `mobile`: Flutter + Riverpod, con perfiles comprador y proveedor.
- **Equipo:**
  - Samuel Alarcón: Infraestructura.
  - Sebastián Ramírez (`SebaMax097`): DBA e Infraestructura.
  - Benjamín González (`BenjayEstudios`, dueño del repo de GitHub): Frontend y Backend.
- **Jira:** proyecto KAN en samuelarcon40.atlassian.net. Épicas KAN-85 a
  KAN-88 (producto) y KAN-202 y KAN-203 (Fase 3). El estado de cada ticket
  también está en `docs/epicas/`.

## Ramas y entornos

- **Ramas:** cada persona tiene la suya (`dev-smy`, `dev-benjaycosas`,
  `dev-sebamax`). El flujo es PR a `main` y después PR de `main` a `dev`.
  **`dev` es lo desplegado:** su push dispara el deploy a QA. Nunca se hace
  push directo a `main` ni a `dev`.
- **Local:** MySQL en Docker (`cotizapp-mysql`, `127.0.0.1:3306`, usuario
  `root`). Cada prueba usa una base propia. El backend de desarrollo va en
  `:8000`, salvo que el puerto esté ocupado por otro proyecto; en ese caso se
  usa otro puerto y se fija `DATABASE_URL` explícitamente.
- **Aiven:** base compartida de desarrollo. `apps/backend/.env` puede
  apuntar ahí. **Ningún agente corre migraciones ni seed en Aiven**; las
  aplica Samuel.
- **QA:** droplet de DigitalOcean con MySQL propio, en
  https://cotizapp.duckdns.org y https://admin.cotizapp.duckdns.org. Lo
  opera solo el agente infra y solo con el OK de Samuel.

## Reglas para todos

- **Nunca** modificar nada bajo `Fase1/` (entregables de la fase 1).
- **Nunca** imprimir credenciales: claves de Aiven, `.env`, la keystore y
  `key.properties` de Android, secretos de 2FA ni tokens. Las cuentas de
  prueba y su clave común están en `CUENTAS-DE-PRUEBA.md`.
- **Nunca** crear recursos pagados ni cuentas en servicios externos.
- **Pedir OK a Samuel antes de cualquier acción difícil de deshacer:**
  - deploy a QA;
  - recargar los datos de QA;
  - migraciones sobre bases compartidas;
  - borrar ramas;
  - hacer merge de PRs.
- **No romper la demo:** el checkout, los pagos (Webpay, PayPal y la
  simulada) y las liquidaciones no cambian su comportamiento sin decirlo
  explícitamente.
- **Documentar en el mismo cambio:** entrada en `docs/cambios/`, estado en
  `docs/epicas/` y README de la carpeta de código. Reglas completas en
  `.claude/rules/documentation.md`.
- **Probar antes de entregar:**
  - lint, tipos y tests del módulo en verde;
  - una prueba real del flujo, contra una base local propia.

  Si algo no se pudo verificar, se dice.

## Informe al terminar

Todo agente cierra con:

1. Qué hizo y qué decidió, con el motivo.
2. Archivos tocados, para que el agente git commitee solo esos.
3. Mensaje de commit sugerido: `KAN-NNN: ...`, en español.
4. Cómo lo probó: comandos y resultado real.
5. Qué quedó pendiente o sin verificar.

## Estado al 2026-12-10

- **En `dev-smy` y en el PR #27 (abierto, CI verde, sin merge):**
  - el trabajo del 08 y 09-12;
  - KAN-227 a KAN-230 (incorporación de proveedores: importar ofertas por
    Excel, API con token y webhook, ofertas en la app e inventario);
  - las migraciones 0004 a 0006.
- **Pendiente de deploy:** QA sigue con la versión del 21-11.
- **El detalle de lo que falta** está en `docs/epicas/` y en
  `docs/desarrollo/DEMO-12-12.md`.
