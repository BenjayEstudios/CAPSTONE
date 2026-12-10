#!/usr/bin/env bash
# Vigilancia del droplet para cron (KAN-163), como el usuario deploy. Revisa:
#   - /api/health-check responde {"status":"ok"} (por el dominio público)
#   - los contenedores del stack están corriendo y no "unhealthy"
#   - disco, RAM disponible y uso de swap
#   - días que le quedan al certificado HTTPS (si PUBLIC_SCHEME=https)
#   - si Ubuntu pide reiniciar por una actualización
# Imprime una línea por chequeo y sale con 1 si hay problemas. Con
# VIGILAR_WEBHOOK_URL avisa por webhook cuando el estado CAMBIA (aparece un
# problema o se resuelve) y, si sigue igual, cada VIGILAR_REPETIR_HORAS.
#
#   infra/deploy/vigilar.sh            # un chequeo (cron: cada 5 minutos)
#   infra/deploy/vigilar.sh --probar-aviso   # manda un aviso de prueba al webhook
#
# Configuración: variables de entorno o líneas VIGILAR_*=valor en infra/.env
# (las del entorno ganan). APP_DOMAIN, ADMIN_DOMAIN y PUBLIC_SCHEME se leen
# de infra/.env. Todas opcionales:
#   VIGILAR_URL            default <PUBLIC_SCHEME>://<APP_DOMAIN>/api/health-check
#   VIGILAR_TLS            host[:puerto] a revisar el certificado (default: APP_DOMAIN
#                          y ADMIN_DOMAIN si PUBLIC_SCHEME=https; "no" para saltarlo)
#   VIGILAR_CERT_DIAS      días mínimos de vigencia del certificado (default 14;
#                          certbot renueva con 30, así que menos es que no renovó)
#   VIGILAR_DISCO_MAX      % máximo de uso del disco de / y de Docker (default 85)
#   VIGILAR_RAM_MIN        % mínimo de RAM disponible (default 10)
#   VIGILAR_SWAP_MAX       % máximo de swap usada (default 80)
#   VIGILAR_SERVICIOS      servicios del compose que deben correr (default "nginx backend mysql certbot")
#   VIGILAR_PROYECTO       proyecto de compose (default cotizapp)
#   VIGILAR_WEBHOOK_URL    vacío = sin aviso (default). Slack, Discord, Google Chat,
#                          Mattermost o ntfy.sh. Es un secreto: solo en infra/.env.
#   VIGILAR_WEBHOOK_FORMATO json (default: {"text","content"}) o texto (cuerpo plano, ntfy.sh)
#   VIGILAR_REPETIR_HORAS  repetir el aviso si el problema sigue (default 6; 0 = no repetir)
#   VIGILAR_ESTADO         archivo de estado (default ~/.cache/cotizapp-vigilar.estado)
#   VIGILAR_ENV_FILE       de dónde leer la configuración (default infra/.env)
set -euo pipefail

cd "$(dirname "$0")/.." # Proyecto/infra

probar_aviso=0
for opcion in "$@"; do
  case "$opcion" in
    --probar-aviso) probar_aviso=1 ;;
    -h|--ayuda) sed -n '2,/^set -euo/p' "$0" | sed '$d; s/^# \{0,1\}//'; exit 0 ;;
    *) echo "Opción desconocida: $opcion" >&2; exit 2 ;;
  esac
done

env_file="${VIGILAR_ENV_FILE:-.env}"
leer_env() {
  [ -f "$env_file" ] || return 0
  sed -n "s/^$1=//p" "$env_file" | tail -n 1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}
conf() {
  local valor="${!1:-}"
  [ -n "$valor" ] || valor="$(leer_env "$1")"
  printf '%s' "${valor:-$2}"
}

esquema="$(conf PUBLIC_SCHEME http)"
app="$(conf APP_DOMAIN "")"
admin="$(conf ADMIN_DOMAIN "")"
url="$(conf VIGILAR_URL "")"
[ -n "$url" ] || { [ -n "$app" ] && url="$esquema://$app/api/health-check"; }
tls_defecto=""
[ "$esquema" = https ] && tls_defecto="$app $admin"
tls="$(conf VIGILAR_TLS "$tls_defecto")"
[ "$tls" = no ] && tls=""
cert_dias="$(conf VIGILAR_CERT_DIAS 14)"
disco_max="$(conf VIGILAR_DISCO_MAX 85)"
ram_min="$(conf VIGILAR_RAM_MIN 10)"
swap_max="$(conf VIGILAR_SWAP_MAX 80)"
servicios="$(conf VIGILAR_SERVICIOS "nginx backend mysql certbot")"
proyecto="$(conf VIGILAR_PROYECTO cotizapp)"
webhook="$(conf VIGILAR_WEBHOOK_URL "")"
formato="$(conf VIGILAR_WEBHOOK_FORMATO json)"
repetir_horas="$(conf VIGILAR_REPETIR_HORAS 6)"
estado="$(conf VIGILAR_ESTADO "$HOME/.cache/cotizapp-vigilar.estado")"

for n in "$cert_dias" "$disco_max" "$ram_min" "$swap_max" "$repetir_horas"; do
  case "$n" in ''|*[!0-9]*) echo "Los umbrales VIGILAR_* deben ser enteros" >&2; exit 2 ;; esac
done

host="$(hostname)"
problemas=()
claves=()
ok() { printf 'OK    %s\n' "$*"; }
# mal <clave> <mensaje>: la clave (estable, sin números ni tiempos) decide si
# el estado cambió; el mensaje es lo que se muestra y se avisa.
mal() { printf 'MAL   %s\n' "$2"; claves+=("$1"); problemas+=("$2"); }

# Manda el aviso. La URL del webhook (un secreto) va a curl por stdin, no
# como argumento: así no aparece en el ps del droplet.
avisar() {
  local mensaje="$1" cuerpo tipo
  [ -n "$webhook" ] || return 0
  if [ "$formato" = texto ]; then
    cuerpo="$mensaje"
    tipo="text/plain; charset=utf-8"
  else
    local e="${mensaje//\\/\\\\}"
    e="${e//\"/\\\"}"
    e="${e//$'\n'/\\n}"
    cuerpo="{\"text\":\"$e\",\"content\":\"$e\"}"
    tipo="application/json"
  fi
  if printf 'url = "%s"\n' "$webhook" | curl -fsS --max-time 15 -o /dev/null -K - -H "Content-Type: $tipo" --data-binary "$cuerpo"; then
    echo "Aviso enviado al webhook"
  else
    echo "No se pudo enviar el aviso al webhook" >&2
  fi
}

if [ "$probar_aviso" = 1 ]; then
  [ -n "$webhook" ] || { echo "VIGILAR_WEBHOOK_URL está vacía" >&2; exit 2; }
  avisar "Cotizapp ($host): aviso de prueba de vigilar.sh"
  exit 0
fi

# ---------------------------------------------------------------- health-check
if [ -z "$url" ]; then
  mal health "sin URL de health-check (falta APP_DOMAIN en infra/.env o VIGILAR_URL)"
elif respuesta="$(curl -fsS --max-time 10 "$url" 2>&1)" && [[ "$respuesta" == *'"status":"ok"'* ]]; then
  ok "health-check $url"
else
  mal health "health-check $url: ${respuesta:0:200}"
fi

# ---------------------------------------------------------------- contenedores
if command -v docker >/dev/null 2>&1; then
  contenedores="$(docker ps -a --filter "label=com.docker.compose.project=$proyecto" --filter "label=com.docker.compose.oneoff=False" \
    --format '{{.Label "com.docker.compose.service"}}|{{.State}}|{{.Status}}' 2>/dev/null || true)"
  for s in $servicios; do
    linea="$(printf '%s\n' "$contenedores" | grep "^$s|" | head -n 1 || true)"
    if [ -z "$linea" ]; then
      mal "contenedor:$s" "contenedor $s: no existe"
    elif [[ "$linea" != "$s|running|"* ]]; then
      mal "contenedor:$s" "contenedor $s: ${linea#*|}"
    elif [[ "$linea" == *"(unhealthy)"* ]]; then
      mal "contenedor:$s" "contenedor $s: unhealthy"
    fi
  done
  [[ "${claves[*]:-}" == *contenedor:* ]] || ok "contenedores: $servicios"
fi

# ---------------------------------------------------------------- disco
docker_root="$(docker info --format '{{.DockerRootDir}}' 2>/dev/null || true)"
declare -A vistos=()
for ruta in / "$docker_root" "$HOME"; do
  [ -n "$ruta" ] && [ -e "$ruta" ] || continue
  read -r fs uso <<< "$(df -P "$ruta" | awk 'NR==2 {gsub("%","",$5); print $1, $5}')"
  [ -n "${vistos[$fs]:-}" ] && continue
  vistos[$fs]=1
  if [ "$uso" -ge "$disco_max" ]; then mal "disco:$fs" "disco $ruta ($fs): ${uso}% usado (máximo ${disco_max}%)"; else ok "disco $ruta: ${uso}% usado"; fi
done

# ---------------------------------------------------------------- memoria
if [ -r /proc/meminfo ]; then
  read -r total disponible swap_total swap_libre <<< "$(awk '
    /^MemTotal:/ {t=$2} /^MemAvailable:/ {a=$2} /^SwapTotal:/ {st=$2} /^SwapFree:/ {sf=$2}
    END {print t, a, st, sf}' /proc/meminfo)"
  ram_pct=$(( disponible * 100 / total ))
  if [ "$ram_pct" -lt "$ram_min" ]; then mal ram "RAM: ${ram_pct}% disponible (mínimo ${ram_min}%)"; else ok "RAM: ${ram_pct}% disponible"; fi
  if [ "$swap_total" -gt 0 ]; then
    swap_pct=$(( (swap_total - swap_libre) * 100 / swap_total ))
    if [ "$swap_pct" -gt "$swap_max" ]; then mal swap "swap: ${swap_pct}% usada (máximo ${swap_max}%)"; else ok "swap: ${swap_pct}% usada"; fi
  fi
fi

# ---------------------------------------------------------------- certificado
for destino in $tls; do
  nombre="${destino%%:*}"
  puerto="${destino##*:}"
  [ "$puerto" != "$destino" ] || puerto=443
  fin="$(openssl s_client -connect "$nombre:$puerto" -servername "$nombre" </dev/null 2>/dev/null \
    | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2 || true)"
  if [ -z "$fin" ]; then
    mal "cert:$nombre" "certificado $nombre: no se pudo leer"
    continue
  fi
  dias=$(( ($(date -d "$fin" +%s) - $(date +%s)) / 86400 ))
  if [ "$dias" -lt "$cert_dias" ]; then
    mal "cert:$nombre" "certificado $nombre: vence en $dias días ($fin); certbot no está renovando"
  else
    ok "certificado $nombre: vence en $dias días"
  fi
done

# ---------------------------------------------------------------- reinicio
if [ -f /var/run/reboot-required ]; then
  mal reinicio "Ubuntu pide reiniciar tras una actualización (sudo reboot en una ventana tranquila)"
fi

# ---------------------------------------------------------------- aviso
ahora="$(date +%s)"
if [ "${#problemas[@]}" -eq 0 ]; then
  resumen="OK"
else
  resumen="$(printf '%s\n' "${claves[@]}")"
fi
huella="$(printf '%s' "$resumen" | sha256sum | cut -c1-16)"
anterior_huella=""
anterior_hora=0
if [ -f "$estado" ]; then read -r anterior_huella anterior_hora < "$estado" || true; fi
anterior_huella="${anterior_huella:-}"
anterior_hora="${anterior_hora:-0}"

enviar=0
if [ "$huella" != "$anterior_huella" ]; then
  # El primer chequeo sin problemas no avisa (no hay nada que "resolver").
  if [ -n "$anterior_huella" ] || [ "$resumen" != OK ]; then enviar=1; fi
elif [ "$resumen" != OK ] && [ "$repetir_horas" -gt 0 ] && [ $(( ahora - anterior_hora )) -ge $(( repetir_horas * 3600 )) ]; then
  enviar=1
fi

if [ "$enviar" = 1 ]; then
  if [ "$resumen" = OK ]; then
    avisar "Cotizapp ($host): todo OK de nuevo"
  else
    avisar "$(printf 'Cotizapp (%s): %d problema(s)\n' "$host" "${#problemas[@]}"; printf -- '- %s\n' "${problemas[@]}")"
  fi
  mkdir -p "$(dirname "$estado")"
  printf '%s %s\n' "$huella" "$ahora" > "$estado"
elif [ "$huella" != "$anterior_huella" ]; then
  mkdir -p "$(dirname "$estado")"
  printf '%s %s\n' "$huella" "$ahora" > "$estado"
fi

[ "${#problemas[@]}" -eq 0 ]
