# Infraestructura actual y objetivo

Qué es la infraestructura de hoy, por qué todavía no es producción y en qué
orden se pasaría a la infraestructura objetivo. Lo actual está implementado.
**La infraestructura objetivo es un plan: no hay nada creado ni pagado.**
Complementa [ESCALADO.md](ESCALADO.md), que trata cuándo crecer, y la
sección de infraestructura de [ARQUITECTURA.md](ARQUITECTURA.md#infraestructura).

Diagramas, en SVG y PNG ([índice](diagramas/README.md)):

- [infraestructura actual](diagramas/infra-actual-qa.png);
- [infraestructura objetivo](diagramas/infra-objetivo.png);
- [CI/CD de hoy](diagramas/cicd-flujo.png).

## Actual: QA y desarrollo

| Pieza | Hoy |
|---|---|
| Servidor | Un droplet de DigitalOcean de 1 vCPU, 1 GB de RAM y 25 GB (US$6 al mes más IVA) |
| Servicios | Docker Compose (`infra/docker-compose.prod.yml`) con `nginx`, `backend`, `mysql` 8.4 y `certbot`; solo nginx publica puertos |
| Frontends | Compilados dentro de la imagen de nginx, que también hace de proxy hacia la API |
| Dominio y TLS | `cotizapp.duckdns.org` y `admin.`, con Let's Encrypt renovado por certbot |
| Base | MySQL en el mismo droplet, en la red interna de Docker y sin puerto expuesto |
| Archivos | Volumen `cotizapp-uploads` en el disco del droplet |
| CI/CD | GitHub Actions → imágenes en GHCR con tag del SHA → deploy por SSH con migraciones, health-check y humo del retorno de pago ([CI/CD](#cicd-hoy)) |
| Respaldos | `respaldar.sh` diario a las 03:30 UTC, guardado **en el mismo droplet**; la copia fuera está programada pero apagada |
| Vigilancia | `vigilar.sh` cada 5 minutos por cron. El aviso por webhook **no está configurado** en QA |
| Pendiente | `endurecer.sh` (hardening y rotación de los logs del cron, KAN-162) sin correr; sin simulacro de restauración |

### Por qué no es producción

- **Un solo punto de falla.** Si el droplet cae, caen la web, la API, la
  base y la vigilancia, que corre dentro del mismo droplet.
- **Respaldos en el mismo disco.** Si el droplet se pierde, se pierden los
  respaldos.
- **1 GB de RAM** compartido entre MySQL, el backend y nginx: alcanza para
  validar con pocos usuarios, no para carga real.
- **Sin aviso automático** de caídas y sin logs centralizados.
- **DuckDNS** sirve para QA, pero un dominio propio es requisito para poner
  Cloudflare adelante y para verificar remitentes de correo.

Para lo que se usa, validar el producto y la demo, es adecuada y cuesta
cerca de US$7 al mes.

## Objetivo: producción

1. **Frontends** (ecommerce y admin) como Static Sites de App Platform, con
   CDN. Nginx deja de servirlos.
2. **MySQL administrado** de DigitalOcean, con respaldos diarios y
   restauración a un punto en el tiempo. Más adelante, un nodo de reserva.
3. **Backend en App Platform** desde la misma imagen Docker que hoy publica
   el CI, con varias instancias y autoscaling.
4. **Workers aparte:** la misma imagen del backend con otro comando, que
   consume las colas de Redis (KAN-237). Hoy los workers corren dentro del
   proceso del backend, así que hace falta un punto de entrada propio.
5. **Spaces** para imágenes y documentos (S3 compatible, con CDN), y
   **Redis administrado** (Valkey) para las colas y el límite de intentos
   compartido.
6. **Seguridad:**
   - Cloudflare delante, con WAF y TLS;
   - la base solo en red privada o con *trusted sources*;
   - secretos en el gestor de variables cifradas de la plataforma, no en un
     `.env` del servidor;
   - TLS de punta a punta.
7. **CI/CD:** `dev` despliega a un ambiente de staging; producción se
   despliega con un tag o release y aprobación manual (ver
   [flujo objetivo](#cicd-objetivo)).
8. **Observabilidad:** monitor externo de disponibilidad, logs
   centralizados, errores con su traza y métricas con alertas (ver
   [observabilidad](#observabilidad)).

### Costo estimado

Estimación con los precios públicos leídos el **2026-12-11**, en USD al mes
y sin impuestos. Hay que confirmarla en la calculadora de DigitalOcean
antes de decidir.

| Pieza | Plan | US$/mes |
|---|---|---|
| Static Sites (2) | Incluidos en App Platform (3 apps de sitios estáticos gratis) | 0 |
| Backend | 2 instancias compartidas de 1 vCPU y 1 GiB (US$12 cada una) | 24 |
| Worker | 1 instancia compartida de 1 vCPU y 1 GiB | 12 |
| MySQL administrado | 1 nodo de 1 GiB | 15,15 |
| Redis (Valkey) administrado | 1 nodo de 1 GiB | 15 |
| Spaces | Base: 250 GiB y 1 TiB de transferencia | 5 |
| Cloudflare | Free (incluye WAF con reglas administradas) | 0 |
| **Total** | | **≈ 71** |

No incluye:

- **Autoscaling:** en App Platform requiere instancias dedicadas, cuyo
  precio no se leyó.
- **Nodos de reserva** de la base y de Redis, que suben el costo.
- **Cloudflare Pro** (US$25 al mes o US$20 anual).
- **El dominio .cl** ($9.990 al año).

Un rango realista es de **US$70 a US$150 al mes**, contra cerca de US$7 hoy.

Fuentes:
- [App Platform](https://www.digitalocean.com/pricing/app-platform)
- [Managed Databases](https://www.digitalocean.com/pricing/managed-databases)
- [Spaces](https://www.digitalocean.com/pricing/spaces-object-storage)
- [Droplets](https://www.digitalocean.com/pricing/droplets)
- [Cloudflare](https://www.cloudflare.com/plans/network-cdn)

## Orden de migración y por qué

Cada paso deja el sistema funcionando y se puede revertir. El único con una
ventana sin escrituras es el de la base.

| # | Paso | Por qué en este orden |
|---|---|---|
| 0 | Código previo: adaptador `spaces` de `storage.ts`, límite de intentos en Redis, punto de entrada del worker y un health-check que pruebe la base | Son requisitos para tener más de una instancia; se prueban en QA sin cambiar nada de infraestructura |
| 1 | Dominio propio en Cloudflare (DNS, WAF y TLS) apuntando al droplet | No mueve servidores y da desde el primer día el WAF y el control del DNS, que hacen falta para cortar los pasos siguientes sin caída (TTL bajo) |
| 2 | Frontends a Static Sites | Son archivos estáticos sin estado: se publican en paralelo y se cambia el DNS. Si algo falla, se vuelve a nginx |
| 3 | Archivos a Spaces | Se copia el volumen y se cambia `STORAGE_DRIVER`. Tiene que ir antes de tener varias copias del backend, porque el disco local no se comparte |
| 4 | MySQL administrado | Respaldo, restauración en la base administrada y cambio de `DATABASE_URL`, en una ventana corta de baja actividad con escrituras detenidas. Va después de los pasos sin riesgo, porque es el único con corte |
| 5 | Redis administrado y backend en App Platform | Con la base y los archivos fuera del droplet, el backend ya no tiene estado local y puede tener varias instancias. Las nuevas se levantan apuntando a la misma base y se cambia el DNS de la API |
| 6 | Worker separado | Cuando la cola tenga carga propia; mientras tanto, el worker dentro del proceso sigue funcionando |
| 7 | CI/CD a staging y producción, y apagar el droplet | El droplet queda como staging o se apaga cuando producción esté estable |
| 8 | Observabilidad | El monitor externo se pone desde el paso 1, porque es gratis y no depende de nada. Logs, errores y métricas a medida que se mueve cada pieza |

### Por qué App Platform y no Kubernetes

Somos tres y el sistema es un monolito modular. App Platform despliega
desde la imagen, escala y renueva certificados sin operar un clúster.
Kubernetes (DOKS) suma nodos que hay que dimensionar, manifiestos, ingress y
actualizaciones del clúster: es operación que hoy no aporta. Si un módulo
llega a necesitar escalar aparte, la imagen es la misma y se puede mover
después.

## Infraestructura como código

Hoy la infraestructura está **versionada como código, pero no es IaC
completa**. Lo que corre dentro del servidor está en el repo:
`cloud-init.yml`, `docker-compose.prod.yml`, `nginx/`, los workflows,
`desplegar.sh` y los scripts de operación. En cambio, el droplet, el DNS de
DuckDNS y los secretos de GitHub se crearon a mano en sus paneles.

El objetivo es Terraform con el proveedor `digitalocean`: App Platform (o
el droplet), el firewall, el dominio, MySQL y Valkey administrados y
Spaces. El CI correría `terraform plan` en cada PR y `apply` con aprobación
manual.

La tabla de lo que hay y lo que falta, cómo se levanta hoy un ambiente
nuevo y el almacenamiento de archivos están en
[INFRA-COMO-CODIGO.md](INFRA-COMO-CODIGO.md).

## CI/CD hoy

| Evento | Qué corre |
|---|---|
| Push a una rama `dev-*` | `ci.yml` completo: check-types, lint, test y build de todo el monorepo (Turborepo); E2E con Newman contra MySQL 8.4 real; Flutter (analyze y test) solo si cambió `apps/mobile` |
| PR a `main` o a `dev` | El mismo `ci.yml` |
| Merge (push) a `dev` | `deploy-dev.yml`: imágenes de backend y nginx con tag del SHA y `dev` → GHCR → SSH al droplet → `desplegar.sh`: pull, migraciones, `up --wait`, health-check por HTTPS y humo del retorno de pago. **Despliega a QA, no a producción.** `deploy-oracle.yml` está apagado |
| Ejecución manual | `deploy-dev.yml` con un SHA: rollback a esas imágenes, sin build ni migraciones |

Las ramas `main` y `dev` **no tienen protección ni checks obligatorios** en
GitHub: que todo entre por PR con el CI en verde es una regla del equipo.
El ambiente `dev` de GitHub no tiene reglas de aprobación.

## CI/CD objetivo

- **Protección de ramas** en `main` y `dev`: PR obligatorio, checks de CI
  requeridos y al menos una revisión.
- **Producción con tag o release** y aprobación manual en un GitHub
  Environment `produccion`. `dev` despliega a staging.
- **Seguridad en el CI:** CodeQL para el código, Trivy para las imágenes y
  `pnpm audit` para las dependencias.
- **Cobertura** medida en el CI, con un mínimo para los casos de uso.
- **Respaldo de la base antes de migrar** en el deploy: hoy el punto de
  restauración es el respaldo diario.

## Observabilidad

**Hoy:**

- `/health-check` responde si el proceso está vivo; no consulta la base.
- `vigilar.sh` revisa cada 5 minutos la salud, los contenedores, el disco,
  la RAM, el swap, los días del certificado y si Ubuntu pide reinicio. Sin
  `VIGILAR_WEBHOOK_URL` (QA hoy) solo escribe en `~/logs/vigilar.log`.
- Logs del backend en JSON en Docker, con tope de 3 archivos de 10 MB; los
  del cron en `~/logs`.
- Para el negocio:
  - `auditoria_log`;
  - `evento_analitico` con Metabase (en local);
  - el historial de tareas programadas.

**Objetivo:**

| Necesidad | Herramienta propuesta | Por qué |
|---|---|---|
| Saber si se cae | Better Stack o Uptime Kuma, fuera del droplet | Un monitor que corre en el mismo servidor no avisa si el servidor muere |
| Errores con contexto | Sentry en el backend y las webs | Traza, request y versión sin entrar al servidor |
| Logs centralizados | Grafana Cloud (Loki) | Buscar por request o por usuario en todas las instancias |
| Métricas y alertas del servidor | DigitalOcean Monitoring | CPU, RAM y disco con alertas por correo |

Ninguna está contratada.
