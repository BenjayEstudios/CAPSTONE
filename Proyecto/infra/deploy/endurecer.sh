#!/usr/bin/env bash
# Hardening del droplet (KAN-162). Idempotente: se puede correr las veces que
# se quiera; solo cambia lo que no está como debe. Como root, en el droplet
# (Ubuntu 24.04). Lo corre también cloud-init al crear un droplet nuevo.
#
#   sudo /opt/cotizapp/Proyecto/infra/deploy/endurecer.sh [opciones]
#
#   --admin NOMBRE      usuario administrador con sudo y las llaves de root
#                       (default: admin). Se crea si no existe.
#   --mantener-root     deja entrar a root por SSH con llave (PermitRootLogin
#                       prohibit-password) en vez de prohibirlo.
#   --reinicio-automatico HH:MM
#                       unattended-upgrades reinicia a esa hora (UTC) si una
#                       actualización lo pide (default: no reinicia).
#
# Qué deja:
#   - ufw: entrante solo 22, 80 y 443 (avisa de otras reglas, no las borra).
#   - fail2ban: jail sshd (5 intentos en 10 min -> 1 h de bloqueo).
#   - SSH: sin password ni teclado interactivo; root sin login (si el usuario
#     admin tiene llaves; si no, prohibit-password y un aviso).
#   - unattended-upgrades: actualizaciones de seguridad diarias.
#   - Docker: tope de logs por defecto (json-file 10 MB x 3) en daemon.json.
#   - logrotate para ~deploy/logs/*.log (logs de cron).
#   - Avisa si algún contenedor publica puertos distintos de 80/443.
#
# ANTES de cerrar la sesión de root, probar en OTRA terminal:
#   ssh admin@<ip> sudo -v
# Guía: infra/deploy/README.md, "Hardening".
set -euo pipefail

admin=admin
permit_root=no
reinicio=""
while [ $# -gt 0 ]; do
  case "$1" in
    --admin) admin="${2:-}"; shift ;;
    --mantener-root) permit_root=prohibit-password ;;
    --reinicio-automatico) reinicio="${2:-}"; shift ;;
    -h|--ayuda) sed -n '2,/^set -euo/p' "$0" | sed '$d; s/^# \{0,1\}//'; exit 0 ;;
    *) echo "Opción desconocida: $1" >&2; exit 2 ;;
  esac
  shift
done

log() { printf '==> %s\n' "$*"; }
aviso() { printf 'AVISO: %s\n' "$*" >&2; }
fallar() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || fallar "hay que correrlo como root (sudo)"
case "$admin" in ''|root|deploy|*[!a-z0-9_-]*) fallar "--admin inválido: '$admin'" ;; esac
if [ -n "$reinicio" ] && ! [[ "$reinicio" =~ ^([01][0-9]|2[0-3]):[0-5][0-9]$ ]]; then
  fallar "--reinicio-automatico necesita HH:MM"
fi
if ! grep -q '^ID=ubuntu' /etc/os-release 2>/dev/null; then
  aviso "pensado para Ubuntu 24.04; sigue igual"
fi

# Escribe el archivo solo si el contenido cambia. Devuelve 0 si lo cambió.
escribir() {
  local ruta="$1" modo="$2" contenido
  contenido="$(cat)"
  if [ -f "$ruta" ] && [ "$(cat "$ruta")" = "$contenido" ]; then
    return 1
  fi
  install -d -m 0755 "$(dirname "$ruta")"
  printf '%s\n' "$contenido" > "$ruta.nuevo"
  chmod "$modo" "$ruta.nuevo"
  mv "$ruta.nuevo" "$ruta"
  echo "    escrito $ruta"
  return 0
}

# ---------------------------------------------------------------- paquetes
log "Paquetes: ufw, fail2ban, unattended-upgrades"
faltan=()
for p in ufw fail2ban python3-systemd unattended-upgrades; do
  dpkg -s "$p" >/dev/null 2>&1 || faltan+=("$p")
done
if [ ${#faltan[@]} -gt 0 ]; then
  apt-get update -q
  DEBIAN_FRONTEND=noninteractive apt-get install -y -q "${faltan[@]}"
fi

# ---------------------------------------------------------------- firewall
log "Firewall (ufw): entrante solo 22, 80 y 443"
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw allow 22/tcp >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null
# Reglas de más (no se borran solas: podrían ser a propósito).
extra="$(ufw status | awk 'NR>4 && $1 !~ /^(22|80|443)\/tcp$/ && $1 !~ /^(OpenSSH|22|80|443)$/ && NF')"
if [ -n "$extra" ]; then
  aviso "ufw tiene otras reglas además de 22/80/443 (revisar con 'ufw status numbered'):"
  printf '%s\n' "$extra" >&2
fi

# ---------------------------------------------------------------- SSH
log "SSH: usuario $admin con sudo y llaves de root"
if ! id "$admin" >/dev/null 2>&1; then
  useradd --create-home --shell /bin/bash "$admin"
  echo "    creado el usuario $admin (sin password, solo llave)"
fi
usermod -aG sudo "$admin"
home_admin="$(getent passwd "$admin" | cut -d: -f6)"
llaves_admin="$home_admin/.ssh/authorized_keys"
if [ ! -s "$llaves_admin" ] && [ -s /root/.ssh/authorized_keys ]; then
  install -d -m 0700 -o "$admin" -g "$admin" "$home_admin/.ssh"
  install -m 0600 -o "$admin" -g "$admin" /root/.ssh/authorized_keys "$llaves_admin"
  echo "    copiadas las llaves de root a $llaves_admin"
fi
# Sin password (solo llave), así que sudo sin password. Validado con visudo
# antes de dejarlo en su lugar: un sudoers roto deja a todos sin sudo.
sudoers="/etc/sudoers.d/90-cotizapp-$admin"
install -d -m 0755 /etc/sudoers.d
printf '%s ALL=(ALL) NOPASSWD:ALL\n' "$admin" > "$sudoers.nuevo"
chmod 0440 "$sudoers.nuevo"
visudo -cqf "$sudoers.nuevo" || { rm -f "$sudoers.nuevo"; fallar "sudoers inválido"; }
mv "$sudoers.nuevo" "$sudoers"

if [ "$permit_root" = no ] && [ ! -s "$llaves_admin" ]; then
  aviso "$admin no tiene llaves SSH: root queda con prohibit-password para no dejar a nadie afuera."
  permit_root=prohibit-password
fi
# 00-: sshd se queda con el PRIMER valor que lee, y Ubuntu incluye
# sshd_config.d/*.conf al principio; así gana a 50-cloud-init.conf.
sshd_conf=/etc/ssh/sshd_config.d/00-cotizapp.conf
anterior_sshd="$(cat "$sshd_conf" 2>/dev/null || true)"
if escribir "$sshd_conf" 0644 <<EOF
# Hardening de Cotizapp (KAN-162, infra/deploy/endurecer.sh). Solo llaves.
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitEmptyPasswords no
PermitRootLogin $permit_root
X11Forwarding no
EOF
then
  if ! sshd -t; then
    if [ -n "$anterior_sshd" ]; then printf '%s\n' "$anterior_sshd" > "$sshd_conf"; else rm -f "$sshd_conf"; fi
    fallar "la configuración de sshd no valida (sshd -t); se dejó como estaba"
  fi
  systemctl try-reload-or-restart ssh
  echo "    sshd recargado (las sesiones abiertas siguen)"
fi

# ---------------------------------------------------------------- fail2ban
log "fail2ban: jail sshd"
if escribir /etc/fail2ban/jail.d/cotizapp.local 0644 <<'EOF'
# Hardening de Cotizapp (KAN-162). Ubuntu 24.04 registra sshd en journald.
[sshd]
enabled  = true
backend  = systemd
port     = ssh
maxretry = 5
findtime = 10m
bantime  = 1h
EOF
then
  systemctl enable fail2ban >/dev/null 2>&1
  systemctl restart fail2ban
else
  systemctl enable --now fail2ban >/dev/null 2>&1
fi
for _ in 1 2 3 4 5; do
  fail2ban-client status sshd >/dev/null 2>&1 && break
  sleep 1
done
fail2ban-client status sshd >/dev/null 2>&1 || fallar "fail2ban no levantó el jail sshd (journalctl -u fail2ban)"

# ---------------------------------------------------------------- actualizaciones
log "unattended-upgrades: actualizaciones de seguridad diarias"
escribir /etc/apt/apt.conf.d/20auto-upgrades 0644 <<'EOF' || true
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
if [ -n "$reinicio" ]; then reinicio_auto=true; hora="$reinicio"; else reinicio_auto=false; hora="04:00"; fi
escribir /etc/apt/apt.conf.d/52cotizapp-unattended-upgrades 0644 <<EOF || true
// Hardening de Cotizapp (KAN-162). Origenes: los de 50unattended-upgrades
// (seguridad de Ubuntu). Docker (download.docker.com) no se actualiza solo.
Unattended-Upgrade::Remove-Unused-Kernel-Packages "true";
Unattended-Upgrade::Remove-Unused-Dependencies "true";
Unattended-Upgrade::Automatic-Reboot "$reinicio_auto";
Unattended-Upgrade::Automatic-Reboot-Time "$hora";
EOF
systemctl enable --now unattended-upgrades >/dev/null 2>&1

# ---------------------------------------------------------------- Docker
log "Docker: tope de logs por defecto"
daemon=/etc/docker/daemon.json
if [ ! -s "$daemon" ]; then
  escribir "$daemon" 0644 <<'EOF' || true
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
EOF
  aviso "daemon.json nuevo: aplica a contenedores creados después de reiniciar Docker (systemctl restart docker, unos segundos sin servicio; los del compose vuelven solos). Los del compose ya traen su propio tope (KAN-163)."
elif grep -q '"max-size"' "$daemon"; then
  echo "    $daemon ya tiene tope de logs"
else
  aviso "$daemon ya existe y no tiene tope de logs: agregar a mano \"log-opts\": {\"max-size\": \"10m\", \"max-file\": \"3\"}"
fi

# ---------------------------------------------------------------- logrotate
log "logrotate de ~deploy/logs (logs de cron)"
if id deploy >/dev/null 2>&1; then
  escribir /etc/logrotate.d/cotizapp 0644 <<'EOF' || true
# Logs de las tareas de cron de Cotizapp (infra/deploy/crontab.ejemplo).
/home/deploy/logs/*.log {
    su deploy deploy
    weekly
    rotate 8
    compress
    delaycompress
    missingok
    notifempty
    copytruncate
}
EOF
fi

# ---------------------------------------------------------------- puertos
# Docker publica puertos con sus propias reglas de iptables, POR ENCIMA de
# ufw: un "ports:" de más en el compose quedaría abierto a internet.
if command -v docker >/dev/null 2>&1; then
  log "Puertos publicados por Docker"
  expuestos="$(docker ps --format '{{.Names}} {{.Ports}}' | grep -E '(0\.0\.0\.0|\[::\]|:::)' \
    | grep -vE '^[^ ]+ ((0\.0\.0\.0|\[::\]|::):(80|443)->[0-9]+/tcp(, )?)+$' || true)"
  if [ -n "$expuestos" ]; then
    aviso "contenedores con puertos distintos de 80/443 abiertos a internet (ufw NO los filtra):"
    printf '%s\n' "$expuestos" >&2
  else
    echo "    solo 80/443 (nginx)"
  fi
fi

log "Listo. Prueba en OTRA terminal antes de cerrar esta: ssh $admin@<ip> sudo -v"
