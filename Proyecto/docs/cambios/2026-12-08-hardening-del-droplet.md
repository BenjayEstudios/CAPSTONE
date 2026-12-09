# Hardening del droplet

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** KAN-162

**Qué cambió**

- `infra/deploy/endurecer.sh` (root, idempotente: solo escribe un archivo si
  su contenido cambia):
  - **ufw**: entrante solo 22, 80 y 443. Avisa de reglas de más, no las
    borra.
  - **fail2ban**: jail `sshd` con backend systemd, 5 intentos en 10 min → 1 h.
  - **SSH** (`sshd_config.d/00-cotizapp.conf`, validado con `sshd -t` antes
    de recargar): sin password ni teclado interactivo, `PermitRootLogin no`,
    sin X11.
  - **Usuario `admin`**: sudo y las llaves de root, para no quedar afuera al
    prohibir root. Si no tiene llaves, root queda en `prohibit-password`.
  - **unattended-upgrades** diario (solo seguridad de Ubuntu). Sin reinicio
    automático, salvo `--reinicio-automatico HH:MM`.
  - **Docker**: `daemon.json` con tope de logs (`json-file` 10 MB × 3).
  - **logrotate** para los logs de cron de `deploy`.
  - Aviso si algún contenedor publica puertos distintos de 80/443.
- `infra/deploy/cloud-init.yml` (sigue solo ASCII): instala fail2ban,
  python3-systemd y unattended-upgrades, y al final corre `endurecer.sh` del
  clon y reinicia Docker (todavía sin contenedores). En un droplet nuevo se
  entra como `admin`, no como `root`.
- Revisado `docker-compose.prod.yml`: solo `nginx` publica puertos;
  `mysql`, `backend` y `certbot` no tienen `ports:`. Documentado que Docker
  abre los puertos publicados por encima de ufw.

**Por qué**: el droplet tenía firewall, swap y `ssh_pwauth: false` del
cloud-init, pero root entraba por SSH, no había fail2ban ni actualizaciones
automáticas, y los logs de Docker crecían sin tope en un disco de 25 GB.

**Verificación**: no se aplicó en el droplet. En un contenedor `ubuntu:24.04`
sin red, con `ufw`, `systemctl`, `sshd`, `fail2ban-client` y `apt-get`
simulados:

- Dos corridas seguidas: la primera crea `admin` y copia las llaves; la
  segunda no escribe nada.
- El caso sin llaves (queda `prohibit-password`), `--reinicio-automatico` y
  el rechazo de `--admin root`.
- Los filtros de reglas de ufw y de puertos publicados, con ejemplos.
- `cloud-init schema -c cloud-init.yml`: válido. Sin caracteres no ASCII.
- shellcheck no se corrió: no está instalado y no se pudo usar su imagen de
  Docker en esta sesión. `bash -n` OK.

**Para aplicarlo**: [infra/deploy/README.md](../../infra/deploy/README.md#hardening-kan-162)
(como root, sin cerrar la sesión hasta probar `ssh admin@<ip> sudo -v` en
otra terminal).

**Toca**: `infra/deploy/endurecer.sh` (nuevo), `infra/deploy/cloud-init.yml`,
`infra/deploy/README.md`, `infra/README.md`.
