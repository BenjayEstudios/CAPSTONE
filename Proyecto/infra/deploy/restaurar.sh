#!/usr/bin/env bash
# Restaura un respaldo hecho por respaldar.sh (KAN-160). Guía:
# infra/deploy/README.md, "Respaldos".
#
#   infra/deploy/restaurar.sh <carpeta> --prueba
#       Simulacro: verifica SHA256SUMS, restaura la base en una base temporal
#       (<base>_prueba_restauracion) y cada volumen en uno temporal
#       (<volumen>-prueba-restauracion), compara y los BORRA. No toca la base
#       ni los volúmenes en uso. Sirve para probar los respaldos de verdad.
#
#   infra/deploy/restaurar.sh <carpeta> --si [--solo-base | --solo-archivos] [--base NOMBRE]
#       Restauración real: REEMPLAZA la base (DROP + CREATE) y el contenido de
#       los volúmenes por lo del respaldo. Antes: detener la app para que no
#       escriba durante la restauración:
#         docker compose -f docker-compose.prod.yml stop nginx backend
#       y después: docker compose -f docker-compose.prod.yml up -d --no-build
#       --base restaura en otra base (ej. para inspeccionar un respaldo viejo).
#
# <carpeta>: una carpeta AAAA-MM-DD_HHMMSS de RESPALDO_DIR (o su ruta).
# Variables: las mismas de respaldar.sh (RESPALDO_DIR, RESPALDO_BASE,
# RESPALDO_MYSQL_CONTENEDOR, RESPALDO_ENV_FILE).
set -euo pipefail

cd "$(dirname "$0")/.." # Proyecto/infra

env_file="${RESPALDO_ENV_FILE:-.env}"
leer_env() {
  [ -f "$env_file" ] || return 0
  sed -n "s/^$1=//p" "$env_file" | tail -n 1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}
conf() {
  local valor="${!1:-}"
  [ -n "$valor" ] || valor="$(leer_env "$1")"
  printf '%s' "${valor:-$2}"
}
log() { printf '%s %s\n' "$(date -u +%FT%TZ)" "$*"; }
fallar() { log "ERROR: $*" >&2; exit 1; }
uso() { sed -n '2,/^set -euo/p' "$0" | sed '$d; s/^# \{0,1\}//'; exit "${1:-0}"; }

carpeta=""
modo=""
base_destino=""
hacer_base=1
hacer_archivos=1
while [ $# -gt 0 ]; do
  case "$1" in
    --prueba) modo=prueba ;;
    --si) modo=real ;;
    --solo-base) hacer_archivos=0 ;;
    --solo-archivos) hacer_base=0 ;;
    --base) base_destino="${2:-}"; shift ;;
    -h|--ayuda) uso 0 ;;
    -*) echo "Opción desconocida: $1" >&2; uso 2 ;;
    *) [ -z "$carpeta" ] || uso 2; carpeta="$1" ;;
  esac
  shift
done
[ -n "$carpeta" ] && [ -n "$modo" ] || uso 2
[ "$hacer_base" = 1 ] || [ "$hacer_archivos" = 1 ] || fallar "--solo-base y --solo-archivos juntos no restauran nada"

dir="$(conf RESPALDO_DIR "$HOME/respaldos")"
base="$(conf RESPALDO_BASE cotizapp)"
contenedor="$(conf RESPALDO_MYSQL_CONTENEDOR "")"
[ -d "$carpeta" ] || carpeta="$dir/$carpeta"
[ -d "$carpeta" ] || fallar "no existe la carpeta de respaldo $carpeta"
carpeta="$(cd "$carpeta" && pwd)"

log "Verificando $carpeta/SHA256SUMS"
(cd "$carpeta" && sha256sum --quiet -c SHA256SUMS) || fallar "el respaldo no pasa la verificación de SHA256SUMS"
dump="$carpeta/$base.sql.gz"
[ -f "$dump" ] || fallar "no está $dump (¿otra RESPALDO_BASE?)"

if [ "$modo" = prueba ]; then
  base_destino="${base}_prueba_restauracion"
else
  base_destino="${base_destino:-$base}"
fi
case "$base_destino" in ''|*[!A-Za-z0-9_]*) fallar "nombre de base inválido: $base_destino" ;; esac

if [ -z "$contenedor" ]; then
  contenedor="$(docker compose -f docker-compose.prod.yml ps -q mysql)"
fi
[ -n "$contenedor" ] && [ "$(docker inspect -f '{{.State.Running}}' "$contenedor" 2>/dev/null)" = true ] \
  || fallar "MySQL no está corriendo (contenedor '${contenedor:-servicio mysql del compose}')"
imagen="$(docker inspect -f '{{.Config.Image}}' "$contenedor")"

# mysql como root dentro del contenedor; la clave no sale de ahí.
mysql_root() { docker exec -i "$contenedor" sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$@"' sh "$@"; }
contar_tablas() {
  mysql_root -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$1' AND table_type='BASE TABLE'"
}
filas_por_tabla() {
  local t
  for t in $(mysql_root -N -e "SELECT table_name FROM information_schema.tables WHERE table_schema='$1' AND table_type='BASE TABLE' ORDER BY table_name"); do
    printf '%s %s\n' "$t" "$(mysql_root -N -e "SELECT COUNT(*) FROM \`$1\`.\`$t\`")"
  done
}

volumenes_temporales=()
limpiar() {
  if [ "$modo" = prueba ]; then
    mysql_root -e "DROP DATABASE IF EXISTS \`$base_destino\`" || true
    local v
    for v in "${volumenes_temporales[@]}"; do docker volume rm -f "$v" >/dev/null || true; done
    log "Simulacro: base y volúmenes temporales borrados"
  fi
}
trap limpiar EXIT

# ---------------------------------------------------------------- base
if [ "$hacer_base" = 1 ]; then
  if [ "$modo" = real ] && [ "$base_destino" = "$base" ] && [ -z "${RESPALDO_MYSQL_CONTENEDOR:-}" ] \
    && [ -n "$(docker compose -f docker-compose.prod.yml ps -q --status running backend 2>/dev/null)" ]; then
    fallar "el backend está corriendo: detenlo antes (docker compose -f docker-compose.prod.yml stop nginx backend)"
  fi
  esperadas="$(gzip -dc "$dump" | grep -c '^CREATE TABLE' || true)"
  log "Restaurando $base.sql.gz en la base $base_destino ($esperadas tablas)"
  # Base limpia: así no sobreviven tablas que no están en el respaldo. Los
  # permisos del usuario cotizapp son por nombre de base y se conservan.
  mysql_root -e "DROP DATABASE IF EXISTS \`$base_destino\`; CREATE DATABASE \`$base_destino\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
  gzip -dc "$dump" | mysql_root "$base_destino"
  restauradas="$(contar_tablas "$base_destino")"
  [ "$restauradas" = "$esperadas" ] || fallar "se restauraron $restauradas tablas de $esperadas"
  log "  $restauradas/$esperadas tablas"
  if [ "$modo" = prueba ]; then
    log "  Filas por tabla (respaldo / base $base actual; difieren si hubo escrituras después del respaldo):"
    actual="$(filas_por_tabla "$base")"
    filas_por_tabla "$base_destino" | while read -r t n; do
      printf '    %-32s %10s / %s\n' "$t" "$n" "$(printf '%s\n' "$actual" | awk -v t="$t" '$1==t {print $2}')"
    done
  fi
fi

# ---------------------------------------------------------------- volúmenes
if [ "$hacer_archivos" = 1 ]; then
  for tar in "$carpeta"/*.tar.gz; do
    [ -e "$tar" ] || continue
    vol="$(basename "$tar" .tar.gz)"
    case "$vol" in *[!A-Za-z0-9_.-]*) fallar "nombre de volumen inválido: $vol" ;; esac
    if [ "$modo" = prueba ]; then
      destino="$vol-prueba-restauracion"
      docker volume rm -f "$destino" >/dev/null 2>&1 || true
      docker volume create "$destino" >/dev/null
      volumenes_temporales+=("$destino")
    else
      destino="$vol"
      docker volume inspect "$destino" >/dev/null 2>&1 || docker volume create "$destino" >/dev/null
    fi
    log "Restaurando $(basename "$tar") en el volumen $destino"
    # Vacía el volumen y extrae conservando dueños y permisos (corre como root).
    docker run --rm -i --network none -v "$destino:/datos" --entrypoint sh "$imagen" \
      -c 'find /datos -mindepth 1 -delete && tar -xzf - -C /datos' < "$tar"
    esperados="$(tar -tvzf "$tar" | grep -c '^-' || true)"
    restaurados="$(docker run --rm --network none -v "$destino:/datos:ro" --entrypoint sh "$imagen" -c 'find /datos -type f | wc -l')"
    [ "$restaurados" = "$esperados" ] || fallar "$destino tiene $restaurados archivos y el respaldo $esperados"
    log "  $restaurados/$esperados archivos"
  done
fi

if [ "$modo" = prueba ]; then
  log "Simulacro OK: el respaldo $(basename "$carpeta") se puede restaurar"
else
  log "Restauración terminada. Levantar la app: docker compose -f docker-compose.prod.yml up -d --no-build"
fi
