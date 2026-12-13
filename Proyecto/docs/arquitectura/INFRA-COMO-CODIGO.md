# Infraestructura como código y almacenamiento

Hasta dónde la infraestructura de Cotizapp está declarada como código, qué
se hizo a mano y cómo sería la versión completa. También cubre el
almacenamiento de archivos: cómo es hoy y por qué todavía no está en
Spaces. Complementa [INFRA-OBJETIVO.md](INFRA-OBJETIVO.md).

Verificado en el repo el 2026-12-11.

## Hoy: versionada como código, pero no es IaC completa

Todo lo que corre **dentro** del servidor está en el repo y se aplica
igual cada vez. Los recursos **de la nube** (el droplet, el DNS y los
secretos de GitHub) se crearon a mano desde los paneles.

| Qué | Dónde está | Cómo se aplica |
|---|---|---|
| Preparación del servidor: Docker, usuario `deploy`, ufw 22/80/443, 2 GB de swap, clon del repo, `infra/.env` con secretos generados en el servidor y hardening al final | [`infra/deploy/cloud-init.yml`](../../infra/deploy/cloud-init.yml) | Se pega como *user-data* al crear el droplet en el panel de DigitalOcean |
| Servicios, redes, volúmenes, healthchecks y tope de logs | [`infra/docker-compose.prod.yml`](../../infra/docker-compose.prod.yml) | `desplegar.sh` en cada deploy |
| nginx: TLS, sitios, proxy a `/api/` y `/pagos/`, y `/uploads/` | [`infra/nginx/`](../../infra/nginx/) | Va dentro de la imagen `cotizapp-nginx`, construida en el CI |
| CI, imágenes y deploy | `.github/workflows/` y [`infra/deploy/desplegar.sh`](../../infra/deploy/desplegar.sh) | GitHub Actions, en cada PR y en cada merge a `dev` |
| Operación: respaldo, restauración, vigilancia, hardening, certificado y crontab | `infra/deploy/*.sh` y `crontab.ejemplo` | Se corren o se instalan a mano en el servidor |
| Secretos de servicios externos (Brevo, PayPal, Anthropic) | `cargar-secretos.sh` y `guardar-secretos-local.sh` (el script, no los valores) | A mano, por SSH; los valores quedan en `infra/.env` del servidor |
| Un segundo destino (Oracle Cloud, apagado) | `infra/oracle/cloud-init.yml` y `deploy-oracle.yml` | Igual que DigitalOcean |

**Lo que se hizo a mano y no está declarado:**

- **El droplet `cotizapp-dev`:** se creó en el panel de DigitalOcean el
  2026-11-20 (NYC1, 1 GB), con `cloud-init.yml` como *user-data*. Ese
  primer arranque falló porque el YAML tenía tildes, y los pasos se
  corrieron a mano como root. Por eso el `cloud-init.yml` de hoy es solo
  ASCII ([detalle](../../infra/deploy/README.md#si-el-cloud-init-no-hizo-nada)).
- **El DNS:** dos subdominios en la web de DuckDNS que apuntan a la IP.
- **Los secretos de GitHub:** `DEPLOY_*` y la variable `DEPLOY_ENABLED`, en
  la web de GitHub.
- **El firewall:** `ufw` dentro del servidor. No hay registro de un *Cloud
  Firewall* de DigitalOcean; la guía lo deja como capa extra opcional.
- **El certificado:** `certificado.sh` se corrió una vez; después lo renueva
  el servicio `certbot` del compose.

**Por qué no es IaC completa:** no hay un archivo que declare los recursos
de la nube, ni estado, ni un "plan" que muestre qué va a cambiar. Recrear
QA desde cero son varios pasos manuales documentados (ver abajo), no un
comando.

## Cómo se levanta un ambiente nuevo hoy

1. Crear el droplet en el panel con `cloud-init.yml` como *user-data* (la
   llave del deploy reemplaza `CLAVE_PUBLICA_DEPLOY`).
2. Verificar la huella del servidor y guardar los secretos `DEPLOY_*` en
   GitHub.
3. Hacer el primer deploy, que aplica las migraciones sobre la base vacía.
4. Apuntar el DNS de DuckDNS a la IP y correr `certificado.sh`.
5. Cargar los secretos de los servicios con `cargar-secretos.sh` e instalar
   el crontab.
6. Si es una recuperación, restaurar el último respaldo con `restaurar.sh`.

Los pasos están en [infra/deploy/README.md](../../infra/deploy/README.md#crear-el-droplet).

## Objetivo: IaC completa

- **Terraform con el proveedor `digitalocean`**, en `infra/terraform/`:
  - App Platform (`digitalocean_app`) o, mientras tanto, el droplet;
  - la VPC y el firewall;
  - el dominio y sus registros (o los de Cloudflare, con su proveedor);
  - MySQL y Valkey administrados (`digitalocean_database_cluster`), con
    *trusted sources*;
  - los buckets de Spaces.
- **El estado de Terraform** en un bucket de Spaces, con bloqueo.
- **Alternativa más liviana** para el paso a App Platform: el *app spec*
  (`.do/app.yaml`) versionado y aplicado con `doctl apps update`. Terraform
  cubre además la base, Valkey, Spaces y el DNS.
- **En el CI:**
  - `terraform fmt -check`, `validate` y `plan` en cada PR que toque
    `infra/terraform/`, con el plan como comentario;
  - `apply` solo al hacer merge, en un GitHub Environment con aprobación
    manual.
- **Secretos:** las variables de Terraform salen de GitHub Secrets y llegan
  al gestor de App Platform; nunca quedan en el repo ni en el estado sin
  cifrar.

| Pieza | Hoy | Objetivo |
|---|---|---|
| Servidor o plataforma | Droplet creado a mano con `cloud-init.yml` | `digitalocean_app`, o droplet en Terraform |
| Servicios y red interna | `docker-compose.prod.yml` | App spec (componentes y variables) |
| Firewall | `ufw` en el servidor | `digitalocean_firewall` y *trusted sources* de las bases |
| DNS y TLS | DuckDNS a mano, certbot | Registros en Terraform (Cloudflare o DigitalOcean); TLS de la plataforma |
| Base y colas | Contenedores en el compose | `digitalocean_database_cluster` (MySQL y Valkey) |
| Archivos | Volumen `cotizapp-uploads` | `digitalocean_spaces_bucket` (público y privado) |
| Cambios | `desplegar.sh` por SSH | `terraform plan` en PR y `apply` con aprobación |

No hay nada de esto creado: es el paso 0 de [INFRA-OBJETIVO.md](INFRA-OBJETIVO.md#orden-de-migración-y-por-qué).

## Almacenamiento de archivos

**Hoy:**

- `STORAGE_DRIVER=local` es la única opción del adaptador (`apps/backend/src/lib/storage.ts`).
- Los archivos se guardan en el volumen `cotizapp-uploads`, que
  `respaldar.sh` incluye en el respaldo diario.
- **Las fotos de producto** las sirve nginx en `/uploads/productos/…`, con
  caché inmutable, `nosniff` y CSP `sandbox`.
- **Los documentos de los proveedores** (inicio de actividades, resolución
  sanitaria, certificado de vigencia) se guardan en el mismo volumen, pero
  nginx devuelve 404 a todo lo que no sea una foto de producto, y
  `/api/uploads/` también da 404. En QA no son públicos. Desde KAN-259
  (2026-12-11) se abren por un endpoint con permisos que lee el archivo con
  `AlmacenArchivos`: `GET /proveedor/documentos/:id/archivo` (el proveedor
  dueño) y `GET /proveedores/:id/documentos/:documentoId/archivo` (admin con
  `aprobar_proveedor`), con `Cache-Control: no-store`
  ([era la decisión abierta 19](../decisiones/DECISIONES-CERRADAS.md#documentos-del-proveedor-por-un-endpoint-con-permisos-era-la-abierta-19)).
  En desarrollo local el backend ya no los sirve en `:8000/uploads/`.

**Por qué no Spaces todavía:** con un solo servidor, el volumen alcanza y
entra en el respaldo. Spaces pasa a ser obligatorio antes de tener más de
una instancia del backend, porque el disco local no se comparte entre
ellas ([ESCALADO.md](ESCALADO.md), etapa 3). El puerto `AlmacenArchivos` ya
existe: Spaces es un adaptador S3 más y no cambia ninguna ruta ni caso de
uso.

**Objetivo:**

- **Dos buckets:**
  - uno **público con CDN**, para las fotos;
  - uno **privado**, para los documentos, que se entregan con **URLs
    firmadas** de corta duración, tras revisar que quien pide sea el
    proveedor dueño o un admin. Los endpoints de KAN-259 mantienen su
    contrato y pasan a redirigir a esa URL firmada.
- **Costo:** US$5 al mes, con 250 GiB de almacenamiento y 1 TiB de
  transferencia incluidos; el excedente cuesta US$0,02 por GiB guardado y
  US$0,01 por GiB transferido. Precios leídos el 2026-12-11 en la
  [página de Spaces](https://www.digitalocean.com/pricing/spaces-object-storage).
- **Migración:** copiar el volumen a los buckets, cambiar `STORAGE_DRIVER`
  y reescribir las URLs guardadas de las fotos, que hoy incluyen
  `PUBLIC_BASE_URL`.
