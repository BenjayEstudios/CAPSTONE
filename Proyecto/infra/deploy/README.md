# infra/deploy — droplet y script de deploy

| Archivo | Qué es |
|---|---|
| [`cloud-init.yml`](cloud-init.yml) | Prepara un droplet nuevo en su primer arranque (Docker, usuario `deploy`, firewall, swap, clon del repo, `infra/.env` con secretos generados ahí). |
| [`certificado.sh`](certificado.sh) | Emite el certificado HTTPS de Let's Encrypt (una vez). Ver [Activar HTTPS](#activar-https-kan-159). |
| [`respaldar.sh`](respaldar.sh) | Respaldo de MySQL y de los volúmenes, con rotación y copia fuera del droplet opcional. Ver [Respaldos](#respaldos-kan-160). |
| [`restaurar.sh`](restaurar.sh) | Simulacro de restauración (`--prueba`) o restauración real (`--si`) de un respaldo. |
| [`vigilar.sh`](vigilar.sh) | Chequeo para cron: health-check, contenedores, disco, RAM, swap, certificado; aviso por webhook opcional. Ver [Monitoreo y logs](#monitoreo-y-logs-kan-163). |
| [`crontab.ejemplo`](crontab.ejemplo) | Crontab del usuario `deploy` con las tareas programadas. Con `SCHEDULER_ENABLED=true` (KAN-235) se quitan las líneas de los jobs del backend: ver [Planificador del backend](#planificador-del-backend-kan-235-reemplaza-las-líneas-de-jobs-del-crontab). |
| [`endurecer.sh`](endurecer.sh) | Hardening idempotente del droplet: ufw, fail2ban, SSH solo con llave y sin root, unattended-upgrades, tope de logs de Docker. Ver [Hardening](#hardening-kan-162). |
| [`cargar-secretos.sh`](cargar-secretos.sh) | Carga interactiva de secretos en `infra/.env` (Brevo, PayPal sandbox, Anthropic, Redis, aviso de vigilancia, correo de la nómina de liquidaciones `LIQUIDACIONES_CORREO_BANCO`, planificador): lee las claves sin eco, respalda el `.env`, valida el compose, recrea el backend y, al activar el planificador, quita los jobs del crontab. Ver [docs/desarrollo/CARGAR-SECRETOS-QA.md](../../docs/desarrollo/CARGAR-SECRETOS-QA.md). |
| [`desplegar.sh`](desplegar.sh) | El deploy en sí: pull de GHCR → migraciones → `up` sin build → health-check → humo del retorno de pago (no debe redirigir a localhost). Lo llama `deploy-dev.yml` por SSH; ver [../README.md](../README.md#deploy-devyml--imágenes-en-ghcr-y-deploy-al-droplet). |

## Costo (precios de Digital Ocean, noviembre 2026)

| Qué | Costo | Nota |
|---|---|---|
| Droplet Basic 1 GB / 1 vCPU / 25 GB (**elegido**, entorno `dev` = QA) | US$6/mes | Alcanza porque el droplet no compila (las imágenes vienen de GHCR) y tiene 2 GB de swap. Incluye IPv4 y 1 TB de tráfico. |
| Droplet Basic 2 GB / 1 vCPU / 50 GB | US$12/mes | Si con 1 GB MySQL se queda corto (se cambia de tamaño sin recrear el droplet). |
| Droplet Basic 512 MB (US$4) | — | No sirve: MySQL 8.4 solo ya usa casi toda la RAM. |
| IVA (Chile, servicios digitales extranjeros) | +19 % | Lo cobra DO o el banco; además, la tarjeta puede cobrar comisión por compra en dólares. |
| Backups semanales de DO (opcional) | +20 % del droplet | Opción de copia fuera del droplet, ver [Respaldos](#respaldos-kan-160) (decisión abierta 6). |
| GHCR, GitHub Actions | US$0 | Repo público: minutos de Actions y paquetes públicos gratis. |
| Dominio | US$0 | Subdominios gratuitos de DuckDNS (`cotizapp.duckdns.org` y `admin.cotizapp.duckdns.org`), con HTTPS de Let's Encrypt desde el 2026-11-21 (KAN-159). Un dominio propio (`.cl` en NIC Chile o `.com`) se pagaría aparte por año. |

Se cobra por segundo de existencia del droplet, **aunque esté apagado**; solo
deja de cobrar al **destruirlo**. Digital Ocean pide tarjeta o PayPal al crear
la cuenta. El crédito de DO del GitHub Student Pack ya no está disponible.

## Crear el droplet

1. **Llave del deploy** (en tu máquina, fuera del repo):

   ```bash
   ssh-keygen -t ed25519 -N "" -C deploy-cotizapp -f ~/.ssh/cotizapp_deploy
   cat ~/.ssh/cotizapp_deploy.pub     # esta línea va en el cloud-init
   ```

   La privada (`~/.ssh/cotizapp_deploy`) va después al secret
   `DEPLOY_SSH_KEY`. No se versiona ni se comparte por chat.

2. **Digital Ocean → Create → Droplets**:
   - Región: **New York** (la más cercana a Chile; DO no tiene región en
     Sudamérica).
   - Imagen: **Ubuntu 24.04 (LTS) x64**.
   - Tamaño: Basic → Regular → US$6 (1 GB). Sin backups de DO por ahora.
   - Autenticación: **SSH Key**, con tu llave personal (para administrar;
     `endurecer.sh` la copia al usuario `admin` y prohíbe el login de
     `root`). No usar password.
   - *Advanced options → Add Initialization scripts*: pegar
     [`cloud-init.yml`](cloud-init.yml) completo, con `CLAVE_PUBLICA_DEPLOY`
     reemplazado por la línea del paso 1.
   - Hostname: `cotizapp-dev`.

3. **Esperar ~3 minutos** y revisar como `admin` (el hardening del final
   del cloud-init deja a `root` sin login por SSH; mientras corre, todavía se
   puede entrar como `root`):

   ```bash
   ssh admin@<ip>
   sudo cloud-init status --wait                 # status: done
   sudo cat /var/log/cotizapp-preparacion.log    # "compose config OK", el hardening y "Listo"
   ```

4. **Fingerprint del servidor** (para `DEPLOY_KNOWN_HOSTS`, sin aceptar a
   ciegas). En el droplet, desde la sesión de `admin` o desde la consola web de
   DO (*Access → Launch Droplet Console*):

   ```bash
   ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
   ```

   En tu máquina:

   ```bash
   ssh-keyscan -t ed25519 <ip> > known_hosts_cotizapp
   ssh-keygen -lf known_hosts_cotizapp      # debe mostrar el MISMO SHA256:...
   ```

   Si coinciden, el contenido de `known_hosts_cotizapp` va al secret
   `DEPLOY_KNOWN_HOSTS`.

5. **Probar la llave del deploy**:

   ```bash
   ssh -i ~/.ssh/cotizapp_deploy -o UserKnownHostsFile=known_hosts_cotizapp deploy@<ip> docker ps
   ```

   Debe responder con la tabla vacía de contenedores (sin pedir password).

6. Secrets y `DEPLOY_ENABLED` en GitHub: ver la tabla en
   [../README.md](../README.md#deploy-devyml--imágenes-en-ghcr-y-deploy-al-droplet).
   El primer deploy aplica las migraciones sobre la base vacía y levanta el
   stack en `http://<ip>.nip.io` y `http://admin.<ip>.nip.io`.

### Si el cloud-init no hizo nada

`cloud-init status --long` muestra `degraded done` y `Failed loading yaml
blob. unacceptable character`: el user-data no es ASCII puro. Digital Ocean
recodifica mal las tildes y símbolos (`á`, `→`) y cloud-init descarta el YAML
completo. Por eso `cloud-init.yml` es solo ASCII; no agregarle tildes. Para
un droplet ya creado, los mismos pasos se corren como root: crear `deploy` con
la llave y ejecutar el script de `write_files` (así se preparó el droplet
actual).

### Qué deja el cloud-init

- Docker Engine + plugin Compose desde el repo oficial de Docker.
- Usuario `deploy`: solo llave, sin password ni sudo, en el grupo `docker`
  (ojo: el grupo `docker` equivale a root en ese servidor; por eso la llave es
  dedicada y solo la usa el workflow).
- `ssh_pwauth: false`: nadie entra por SSH con password.
- Firewall `ufw`: 22, 80 y 443. MySQL no publica puertos.
- Al final, [`endurecer.sh`](endurecer.sh) (ver [Hardening](#hardening-kan-162)):
  usuario `admin` con sudo y las llaves de root, `root` sin login por SSH,
  fail2ban, unattended-upgrades y tope de logs de Docker.
- 2 GB de swap en `/swapfile`.
- `/opt/cotizapp`: clon del repo, del usuario `deploy`.
- `Proyecto/infra/.env` (600, de `deploy`): `APP_DOMAIN=<ip>.nip.io`,
  `ADMIN_DOMAIN=admin.<ip>.nip.io` (IP leída de la metadata del droplet) y los
  tres secretos con `openssl rand -hex 32`. **Se generan en el droplet y no
  salen de ahí**; si se necesitan (respaldos, consola MySQL), se leen ahí. Si
  el `.env` ya existe, no se toca.

No levanta el stack: eso lo hace el primer deploy, con las imágenes del
commit.

Sin cloud-init (droplet ya creado), los mismos pasos a mano están en el script
dentro de `cloud-init.yml` (`write_files`); se pueden correr como root.

## Activar HTTPS (KAN-159)

Dominio: **DuckDNS** (gratis). Un subdominio de DuckDNS también resuelve
todos sus sub-subdominios a la misma IP, así que basta con uno:
`cotizapp.duckdns.org` (ecommerce) y `admin.cotizapp.duckdns.org` (admin).
No sirve nip.io: Let's Encrypt comparte su límite de certificados con todo el
mundo (`certificado.sh` lo rechaza).

1. **DuckDNS** (duckdns.org, se entra con una cuenta de GitHub o Google):
   crear el subdominio y poner la IP del droplet. Comprobar desde cualquier
   máquina: `getent hosts cotizapp.duckdns.org admin.cotizapp.duckdns.org`
   → las dos con la IP del droplet. La IP es fija, así que no hace falta el
   script de actualización de DuckDNS.
2. **`infra/.env` del droplet** (como `deploy`): cambiar `APP_DOMAIN`,
   `ADMIN_DOMAIN` y, opcional, `LETSENCRYPT_EMAIL` (avisos de vencimiento).
   Dejar `PUBLIC_SCHEME=http` por ahora y aplicar:
   `docker compose -f docker-compose.prod.yml up -d`.
3. **Ensayo** contra el staging de Let's Encrypt (no guarda nada ni gasta
   límites): `./deploy/certificado.sh --prueba`.
4. **Certificado real**: `./deploy/certificado.sh` (acepta los términos de
   Let's Encrypt).
5. **Pasar a HTTPS**: `PUBLIC_SCHEME=https` en `infra/.env` y
   `docker compose -f docker-compose.prod.yml up -d`. Nginx pasa a 443 y
   redirige el 80; el backend arma sus URL (CORS, uploads, Webpay, links del
   admin) con `https`.
6. **Verificar**: `curl -I http://cotizapp.duckdns.org` → `301` a https;
   `curl https://cotizapp.duckdns.org/api/health-check` → `{"status":"ok"}`.

Después no hay que hacer nada: el servicio `certbot` intenta renovar cada
12 h (Let's Encrypt renueva desde 30 días antes del vencimiento) y Nginx
recarga cada 12 h. Los deploys siguientes validan el health-check por HTTPS.
Volver a HTTP: `PUBLIC_SCHEME=http` y `up -d`.

La app móvil apunta a `API_URL=https://cotizapp.duckdns.org/api`.

## Hardening (KAN-162)

**Estado: pendiente en QA** (para después del 12-12). Hasta que corra, no
hay `/etc/logrotate.d/cotizapp` para los logs del crontab.

[`endurecer.sh`](endurecer.sh), como root. Idempotente: la segunda vez no
cambia nada; solo escribe un archivo si su contenido es distinto.

| Qué | Cómo |
|---|---|
| Firewall | `ufw`: entrante denegado salvo 22, 80 y 443. Avisa de otras reglas (no las borra). |
| Docker y el firewall | Docker publica puertos con sus propias reglas de iptables, **por encima de ufw**. En `docker-compose.prod.yml` solo `nginx` publica (80/443); `mysql`, `backend` y `certbot` no tienen `ports:` (revisado 2026-12-08). El script avisa si algún contenedor publica otro puerto. |
| fail2ban | Jail `sshd` leyendo journald: 5 intentos fallidos en 10 min → 1 h de bloqueo. |
| SSH | `sshd_config.d/00-cotizapp.conf`: sin password ni teclado interactivo, `PermitRootLogin no`, sin X11. Validado con `sshd -t` antes de recargar (si no valida, vuelve atrás). |
| Usuario `admin` | Con sudo sin password (no tiene password: solo llave) y las llaves de root. Si no tiene llaves, root queda en `prohibit-password` para no dejar a nadie afuera. `--admin otro` cambia el nombre; `--mantener-root` deja root con llave. |
| Actualizaciones | `unattended-upgrades` diario, solo seguridad de Ubuntu (Docker no se actualiza solo). Sin reinicio automático salvo `--reinicio-automatico HH:MM` (UTC); `vigilar.sh` avisa si hace falta reiniciar. |
| Logs | `/etc/docker/daemon.json` con `json-file` 10 MB × 3 (si el archivo no existe; si existe sin tope, avisa) y logrotate de `~deploy/logs/*.log`. |

**Aplicarlo en el droplet actual** (no lo aplica el deploy; root por SSH o
consola web de DO):

```bash
ssh root@<ip>
cd /opt/cotizapp && git log -1 --oneline       # el clon debe traer infra/deploy/endurecer.sh
bash /opt/cotizapp/Proyecto/infra/deploy/endurecer.sh
# SIN cerrar esa sesión, en OTRA terminal:
ssh admin@<ip> sudo -v && echo OK
ssh -i ~/.ssh/cotizapp_deploy deploy@<ip> docker ps    # el deploy sigue entrando
# Cuando convenga (unos segundos sin servicio; los contenedores vuelven solos):
sudo systemctl restart docker
sudo fail2ban-client status sshd
sudo ufw status verbose
```

Si algo sale mal con SSH, la consola web de DO (*Access → Launch Droplet
Console*) entra igual. Una capa extra opcional y gratis: un *Cloud Firewall*
de DO con 22/80/443, que filtra antes de llegar al droplet (y a Docker).

Probado (2026-12-08) en un contenedor `ubuntu:24.04` sin red, con `ufw`,
`systemctl`, `sshd`, `fail2ban-client` y `apt-get` simulados: dos corridas
seguidas (la segunda no escribe nada), el caso sin llaves
(`prohibit-password`) y `--reinicio-automatico`. Sin probar en un droplet
real.

## Respaldos (KAN-160)

**Estado: activo en QA desde el 10-12-2026** (cron diario a las 03:30 UTC,
verificado por Infraestructura). Pendientes: el simulacro de `restaurar.sh`
en el droplet y la copia fuera del droplet (decisión abierta 6).

`respaldar.sh` (como `deploy`, desde cron) hace en `~/respaldos/AAAA-MM-DD_HHMMSS/`:

- `cotizapp.sql.gz`: `mysqldump --single-transaction` dentro del contenedor
  de MySQL (consistente y sin bloquear la app; la clave de root no sale del
  contenedor). Incluye `__drizzle_migrations`.
- `cotizapp-uploads.tar.gz` y `cotizapp-letsencrypt.tar.gz`: un tar por
  volumen, hecho con la imagen `mysql:8.4` que ya está en el droplet (no
  descarga nada).
- `manifiesto.txt` y `SHA256SUMS`.

Verifica que el dump esté completo (termina en `-- Dump completed`) y tenga
tablas, y que los tar sean válidos; si algo falla, sale con error y **no
rota**. Si sale bien, borra los respaldos de más de `RESPALDO_DIAS` días
(default 7). Archivos con permisos 600: el dump tiene hashes de claves y
datos personales. Variables (`RESPALDO_*`, en `infra/.env` o en el entorno):
ver el encabezado del script y `.env.example`.

**Activar en el droplet** (como `deploy`):

```bash
cd /opt/cotizapp/Proyecto/infra
./deploy/respaldar.sh --sin-copia               # primer respaldo a mano
./deploy/restaurar.sh <AAAA-MM-DD_HHMMSS> --prueba   # simulacro: restaura en una base y volúmenes temporales y los borra
mkdir -p ~/logs && crontab deploy/crontab.ejemplo    # diario a las 03:30 UTC (ojo: reemplaza el crontab)
```

**Restaurar de verdad** (reemplaza la base y los archivos):

```bash
docker compose -f docker-compose.prod.yml stop nginx backend
./deploy/restaurar.sh <AAAA-MM-DD_HHMMSS> --si      # o --solo-base / --solo-archivos
docker compose -f docker-compose.prod.yml up -d --no-build
```

Desde un droplet nuevo: cloud-init, copiar la carpeta del respaldo a
`~/respaldos/`, `docker compose -f docker-compose.prod.yml up -d --wait mysql`,
`restaurar.sh ... --si` y después el deploy normal. `--base otra_base`
restaura en otra base para mirar un respaldo viejo sin tocar la real.

Probado en local (2026-12-08) contra el MySQL de Docker de desarrollo, con un
volumen de prueba: respaldo, simulacro, restauración real en una base y un
volumen temporales (con particiones y dueños de archivos), rotación, `rsync`
a una carpeta, y los errores (volumen inexistente, SHA256 alterado, copia sin
destino).

### Copia fuera del droplet (decisión abierta 6)

Un respaldo que vive solo en el droplet no sirve si se pierde el droplet.
`respaldar.sh` deja lista la copia, **apagada** mientras `RESPALDO_COPIA`
esté vacía. El destino lo decide el equipo
([decisión abierta 6](../../docs/decisiones/DECISIONES-ABIERTAS.md#6-destino-de-los-respaldos)).
Opciones (precios aproximados a diciembre de 2026, verificarlos al elegir; el
respaldo de QA pesa menos de 1 MB comprimido):

| Destino | `RESPALDO_COPIA` | Costo | Ojo |
|---|---|---|---|
| DO Spaces (bucket S3) | `rclone` | US$5/mes (250 GB) | Mismo proveedor que el droplet; si se cae la cuenta, se pierden los dos. |
| Backblaze B2 o Cloudflare R2 (S3) | `rclone` | Gratis hasta 10 GB | Otro proveedor. Piden cuenta (R2, además, tarjeta). |
| Google Drive de una cuenta del equipo | `rclone` | Gratis (15 GB) | Token OAuth de una persona en el droplet. |
| Máquina del equipo o un segundo servidor | `rsync` / `scp` | US$0 | Tiene que estar encendida y alcanzable por SSH; llave dedicada sin passphrase para `deploy`. |
| Backups semanales de DO | — | +20 % del droplet (US$1,20/mes) | Imagen del disco entero, semanal; no reemplaza el dump (no es consistente para MySQL), es una red extra. |

Con un proveedor externo conviene cifrar (un remoto `crypt` de rclone sobre
el bucket): el dump tiene datos personales. Para activar, por ejemplo con
rclone: `sudo apt install rclone`, `rclone config` como `deploy` (crea el
remoto y guarda sus credenciales en `~/.config/rclone/`), y en `infra/.env`
`RESPALDO_COPIA=rclone`, `RESPALDO_DESTINO=<remoto>:<bucket>/qa` y
`RESPALDO_DIAS_COPIA=30`. rclone borra en el destino lo que tenga más de esos
días: que la ruta sea solo para esto. Con `rsync`/`scp` la retención del
destino la maneja esa máquina. Si la copia falla, el respaldo local queda y
el script sale con código 3 (queda en `~/logs/respaldar.log`).

## Monitoreo y logs (KAN-163)

**Estado: `vigilar.sh` activo en QA desde el 10-12-2026** (cada 5 min),
junto con `job:webhooks` (cada minuto) y `db:particiones` (día 1 de cada
mes). Falta la rotación de `~/logs/*.log`, que instala `endurecer.sh`
(KAN-162), y el monitor externo.

**Logs**. Cada servicio del compose escribe con `json-file` y tope de
10 MB × 3 archivos (`x-logging` en `docker-compose.prod.yml`): como mucho
~120 MB entre los cuatro. El backend loguea en JSON (una línea por evento y
por request, sin query string, a nivel `LOG_LEVEL`, default `info`; el
health-check no se loguea salvo que falle):

```bash
docker compose -f docker-compose.prod.yml logs -f --since 10m backend
docker compose -f docker-compose.prod.yml logs --no-log-prefix backend | grep '"level":50'   # errores de Fastify
docker compose -f docker-compose.prod.yml logs --no-log-prefix backend | grep '"statusCode":5'
```

**`vigilar.sh`** (cron cada 5 min, como `deploy`). Revisa:

- `/api/health-check` por el dominio público;
- que `nginx`, `backend`, `mysql` y `certbot` estén corriendo y no
  `unhealthy`;
- disco (máx. 85 %), RAM disponible (mín. 10 %) y swap (máx. 80 %);
- días del certificado (mín. 14; certbot renueva a los 30, así que menos
  es que no está renovando);
- si Ubuntu pide reiniciar.

Escribe una línea por chequeo en `~/logs/vigilar.log` y sale con 1 si hay
problemas. Umbrales y opciones: encabezado del script.

El aviso es opcional, **apagado** mientras `VIGILAR_WEBHOOK_URL` esté vacía.
Avisa solo cuando cambia el estado (aparece un problema o se resuelve) y lo
repite cada 6 h si sigue. Sirve cualquier webhook que acepte
`{"text": ...}` o `{"content": ...}`: un canal de Slack, Discord o Google
Chat del equipo. También ntfy.sh, con `VIGILAR_WEBHOOK_FORMATO=texto`. La URL
es un secreto: va solo en `infra/.env`.

```bash
# en infra/.env:  VIGILAR_WEBHOOK_URL=https://discord.com/api/webhooks/...   (crearlo en el canal)
./deploy/vigilar.sh                      # chequeo a mano
./deploy/vigilar.sh --probar-aviso       # manda un mensaje de prueba
mkdir -p ~/logs && crontab deploy/crontab.ejemplo   # respaldo, vigilancia y particiones
```

**Monitor externo (recomendado)**. `vigilar.sh` corre en el mismo droplet:
si el droplet se cae entero, no avisa nadie. Un monitor externo gratuito lo
cubre (no se creó ninguna cuenta). Por ejemplo:

- UptimeRobot (plan gratis: 50 monitores cada 5 min, aviso por correo o
  app);
- Better Stack Uptime (gratis: 10 monitores cada 3 min).

En cualquiera de los dos: monitor HTTP(S) a
`https://cotizapp.duckdns.org/api/health-check` con palabra clave `"ok"`, y
otro a `https://admin.cotizapp.duckdns.org/`; los dos avisan además si el
certificado está por vencer. Complemento opcional: Healthchecks.io (gratis
hasta 20 chequeos) como "latido". Se le agrega un `curl` al final de la línea
del respaldo en el crontab, y avisa si un día el respaldo **no** corrió.

**Particiones**: `crontab.ejemplo` también corre `db:particiones` el día 1
de cada mes dentro del backend
([decisión cerrada](../../docs/decisiones/DECISIONES-CERRADAS.md#dbparticiones-mensual-por-cron-en-el-droplet-era-la-abierta-8)).

Probado en local (2026-12-08) con un health-check, un webhook y un servidor
TLS falsos (certificado de 5 días):

- los chequeos OK y MAL, el código de salida y el aviso JSON y en texto;
- que no repite un aviso si el problema sigue igual, que avisa al cambiar,
  al repetir tras las horas configuradas y al recuperarse.

## Droplet actual

| Dato | Valor |
|---|---|
| Nombre | `cotizapp-dev` (NYC1, Basic 1 GB, Ubuntu 24.04), creado 2026-11-20 |
| IP | `167.71.17.12` |
| Dominios | https://cotizapp.duckdns.org y https://admin.cotizapp.duckdns.org (DuckDNS → la IP; certificado de Let's Encrypt). Los nombres nip.io del primer arranque ya no sirven: con HTTPS, Nginx solo atiende estos dominios. |
| Llave del host (ED25519) | `SHA256:VCscBviySg1va796paDUcKgO8ispJJYw7KY1fmdsNnc` (verificada en la consola web de DO) |
| Llave del deploy | `SHA256:KDDbWX7uGq003YZ8zfrsSBkiO+c2NMrglA/DYXJAdA0` (`deploy-cotizapp`) |

### Tareas programadas en QA (al 2026-12-10)

Verificado por Infraestructura el 2026-12-10 con el crontab del usuario
`deploy` instalado desde [`crontab.ejemplo`](crontab.ejemplo):

| Tarea | Frecuencia (UTC) | Estado |
|---|---|---|
| `respaldar.sh` (KAN-160) | diario 03:30 | Activo en QA desde el 10-12-2026 |
| `vigilar.sh` (KAN-163) | cada 5 min | Activo en QA desde el 10-12-2026 |
| `job:webhooks` (KAN-228) | cada minuto | Activo en QA desde el 10-12-2026 |
| `db:particiones` (KAN-143) | día 1 de cada mes, 04:00 | Activo en QA desde el 10-12-2026; particiones creadas hasta `p202703` |
| `job:liquidaciones` (KAN-152) | lunes 05:00 | Activo en QA desde el 11-12-2026 (UTC); log en `~/logs/liquidaciones.log` |
| `job:vigencia-documentos` (KAN-150) | diario 05:30 | Activo en QA desde el 11-12-2026 (UTC); log en `~/logs/vigencia-documentos.log` |
| Rotación de `~/logs` | — | Pendiente: la instala `endurecer.sh` (KAN-162) |

**Liquidaciones y vigencia** (agregadas el 11-12-2026 02:17 UTC, con OK de
Samuel). Se agregaron al final del crontab sin tocar las otras líneas, y el
anterior quedó en `~/crontab-respaldos/crontab-2026-12-11_021720.txt`.
Liquidaciones corre el lunes a las 05:00 UTC (02:00 en Chile en verano) y
liquida la semana anterior completa, de lunes a domingo en hora de Chile.
Los dos jobs son idempotentes:

- liquidaciones solo toma envíos `entregado` sin `liquidacion_id`, dentro de
  una transacción con `FOR UPDATE`;
- vigencia solo cambia los documentos cuyo estado guardado difiere del que
  corresponde hoy, y deja cada cambio en `auditoria_log`.

Primera corrida a mano, con el mismo comando del cron (exit 0 en las dos):

- liquidaciones, período del 30-11 al 06-12: 0 creadas (no había envíos
  pendientes);
- vigencia: 27 documentos revisados y 1 pasó a `vencido`.

Las dos líneas se retiran cuando se active el planificador del backend
(KAN-235), junto con las de webhooks y particiones (ver la sección
siguiente). Ojo con el horario: el planificador usa el de `tarea_programada`
(la migración 0008 deja liquidaciones el martes a las 06:00 y vigencia a
diario a las 05:00, hora de Chile), que no es el mismo de estas líneas de
cron. Si se quiere conservar el de QA, ajustarlo en el admin (**Tareas
programadas**) al activar el planificador.

El 10-12 a las 18:53 UTC el droplet se reinició desde el panel de
DigitalOcean (apagado ordenado) por una actualización de Ubuntu. Volvió en
menos de 30 s, con los contenedores sanos, el health-check en `ok` y las
fotos subidas intactas.

### Planificador del backend (KAN-235): reemplaza las líneas de jobs del crontab

Desde KAN-235, el backend trae un planificador propio para `webhooks`,
`particiones`, `liquidaciones` y `vigencia-documentos`. El horario se
configura en el admin (**Tareas programadas**) y hay un historial de cada
ejecución. Se enciende con `SCHEDULER_ENABLED=true` en `infra/.env` (por
defecto `false`); el compose se la pasa al backend.

**Al activarlo hay que QUITAR del crontab las líneas de webhooks,
particiones, liquidaciones y vigencia**, y dejar solo `respaldar.sh` y
`vigilar.sh`, que son del sistema operativo. El candado en la base impide que
una tarea corra dos veces a la vez aunque se olvide, pero se duplica el
trabajo. Con el OK de Samuel, después del deploy que aplica la migración
0008:

```bash
cd /opt/cotizapp/Proyecto/infra
grep -q '^SCHEDULER_ENABLED=' .env && sed -i 's/^SCHEDULER_ENABLED=.*/SCHEDULER_ENABLED=true/' .env || echo 'SCHEDULER_ENABLED=true' >> .env
docker compose -f docker-compose.prod.yml up -d backend
docker compose -f docker-compose.prod.yml logs --since 2m backend | grep -i planificador   # "...iniciado"
crontab -l > ~/crontab.antes-kan235
crontab -l | grep -vE 'jobs/(webhooks|liquidaciones|vigencia-documentos|particiones)\.js|db/particiones/run\.js|job:(webhooks|liquidaciones|vigencia-documentos|particiones)' | crontab -
crontab -l    # solo SHELL, PATH, respaldar.sh y vigilar.sh
```

Para volver atrás: `SCHEDULER_ENABLED=false`, `up -d backend` y
`crontab ~/crontab.antes-kan235`. Detalle y verificación en
[docs/desarrollo/TAREAS-PROGRAMADAS.md](../../docs/desarrollo/TAREAS-PROGRAMADAS.md).

### Validación (local, 2026-11-19)

- `cloud-init schema -c cloud-init.yml`: válido.
- shellcheck v0.11.0 del script embebido: OK.
- El script corrido en un contenedor `ubuntu:24.04` (con `systemctl`, `ufw`
  y swap simulados, e IP de metadata falsa): instala Docker Engine + Compose,
  `deploy` queda en el grupo `docker`, clona el repo, genera `.env` 600 de
  `deploy` con dominios nip.io y secretos de 64 hex, y `docker compose config`
  pasa.
- Sin probar en un droplet real.

2026-12-08 (KAN-162): con el hardening agregado, `cloud-init schema -c
cloud-init.yml` sigue válido y el archivo sigue siendo solo ASCII
(`LC_ALL=C grep -nP '[^\x00-\x7F]' cloud-init.yml` no encuentra nada).
