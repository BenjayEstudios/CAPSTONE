#!/usr/bin/env bash
# Respaldo de la base MySQL y de los volúmenes de archivos del stack de
# producción (KAN-160). Pensado para cron, como el usuario deploy (grupo
# docker, sin sudo). Guía: infra/deploy/README.md, "Respaldos".
#
#   infra/deploy/respaldar.sh               # respaldo + rotación + copia fuera (si está configurada)
#   infra/deploy/respaldar.sh --sin-copia   # sin la copia fuera del droplet
#
# Deja en RESPALDO_DIR una carpeta por respaldo, AAAA-MM-DD_HHMMSS (UTC), con:
#   <base>.sql.gz         mysqldump --single-transaction (consistente, sin
#                         bloquear la app: las tablas son InnoDB)
#   <volumen>.tar.gz      un tar por volumen (imágenes de producto y certificados)
#   manifiesto.txt        tablas, archivos y tamaños
#   SHA256SUMS            para verificar antes de restaurar (restaurar.sh lo hace)
# y borra las carpetas de más de RESPALDO_DIAS días, SOLO si este respaldo
# salió bien. Restaurar: infra/deploy/restaurar.sh.
#
# Configuración: variables de entorno o líneas RESPALDO_*=valor en infra/.env
# (las del entorno ganan). Todas opcionales:
#   RESPALDO_DIR            carpeta local de respaldos     (default: $HOME/respaldos)
#   RESPALDO_DIAS           días que se guardan en local   (default: 7)
#   RESPALDO_VOLUMENES      volúmenes a respaldar          (default: "cotizapp-uploads cotizapp-letsencrypt")
#   RESPALDO_BASE           base de datos                  (default: cotizapp)
#   RESPALDO_MIN_LIBRE_MB   espacio libre mínimo para partir (default: 500)
#   RESPALDO_COPIA          copia fuera del droplet: "" (apagada, default), rclone, rsync o scp
#   RESPALDO_DESTINO        rclone: remoto:ruta (ej. spaces:cotizapp-respaldos/qa)
#                           rsync/scp: usuario@host:/ruta (llave SSH sin passphrase del usuario deploy)
#   RESPALDO_DIAS_COPIA     días que se guardan en el destino, solo rclone (default: 30)
#   RESPALDO_MYSQL_CONTENEDOR  contenedor de MySQL (default: el servicio mysql de
#                           docker-compose.prod.yml; para pruebas locales, ej. cotizapp-mysql)
#   RESPALDO_ENV_FILE       archivo de donde leer RESPALDO_* (default: infra/.env)
#
# Salida: 0 bien; 1 el respaldo falló (no se rota nada); 3 el respaldo local
# quedó bien pero falló la copia fuera del droplet.
set -euo pipefail

cd "$(dirname "$0")/.." # Proyecto/infra

copiar=1
for opcion in "$@"; do
  case "$opcion" in
    --sin-copia) copiar=0 ;;
    -h|--ayuda) sed -n '2,/^set -euo/p' "$0" | sed '$d; s/^# \{0,1\}//'; exit 0 ;;
    *) echo "Opción desconocida: $opcion" >&2; exit 2 ;;
  esac
done

env_file="${RESPALDO_ENV_FILE:-.env}"
# Lee NOMBRE=valor de infra/.env sin ejecutarlo (no se hace "source").
leer_env() {
  [ -f "$env_file" ] || return 0
  sed -n "s/^$1=//p" "$env_file" | tail -n 1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}
conf() {
  local valor="${!1:-}"
  [ -n "$valor" ] || valor="$(leer_env "$1")"
  printf '%s' "${valor:-$2}"
}

dir="$(conf RESPALDO_DIR "$HOME/respaldos")"
dias="$(conf RESPALDO_DIAS 7)"
volumenes="$(conf RESPALDO_VOLUMENES "cotizapp-uploads cotizapp-letsencrypt")"
base="$(conf RESPALDO_BASE cotizapp)"
min_libre_mb="$(conf RESPALDO_MIN_LIBRE_MB 500)"
copia="$(conf RESPALDO_COPIA "")"
destino="$(conf RESPALDO_DESTINO "")"
dias_copia="$(conf RESPALDO_DIAS_COPIA 30)"
contenedor="$(conf RESPALDO_MYSQL_CONTENEDOR "")"

log() { printf '%s %s\n' "$(date -u +%FT%TZ)" "$*"; }
fallar() { log "ERROR: $*" >&2; exit 1; }

for n in "$dias" "$min_libre_mb" "$dias_copia"; do
  case "$n" in ''|*[!0-9]*) fallar "RESPALDO_DIAS, RESPALDO_DIAS_COPIA y RESPALDO_MIN_LIBRE_MB deben ser enteros" ;; esac
done
case "$base" in ''|*[!A-Za-z0-9_]*) fallar "RESPALDO_BASE inválido: $base" ;; esac
case "$copia" in ''|rclone|rsync|scp) ;; *) fallar "RESPALDO_COPIA debe ser vacío, rclone, rsync o scp" ;; esac
if [ "$copiar" = 1 ] && [ -n "$copia" ] && [ -z "$destino" ]; then
  fallar "RESPALDO_COPIA=$copia necesita RESPALDO_DESTINO"
fi

umask 077 # el dump tiene hashes de claves y datos personales
mkdir -p "$dir"
chmod 700 "$dir"

# Un respaldo a la vez (cron + uno a mano).
exec 9>"$dir/.bloqueo"
flock -n 9 || fallar "ya hay un respaldo corriendo"

libre_mb="$(df -Pm "$dir" | awk 'NR==2 {print $4}')"
[ "$libre_mb" -ge "$min_libre_mb" ] || fallar "quedan ${libre_mb} MB libres en $dir (mínimo $min_libre_mb)"

if [ -z "$contenedor" ]; then
  contenedor="$(docker compose -f docker-compose.prod.yml ps -q mysql)"
fi
[ -n "$contenedor" ] && [ "$(docker inspect -f '{{.State.Running}}' "$contenedor" 2>/dev/null)" = true ] \
  || fallar "MySQL no está corriendo (contenedor '${contenedor:-servicio mysql del compose}')"
# El tar de los volúmenes corre en un contenedor de una sola vez con la misma
# imagen de MySQL: ya está en el host (no se descarga nada) y trae tar y gzip.
imagen="$(docker inspect -f '{{.Config.Image}}' "$contenedor")"

marca="$(date -u +%Y-%m-%d_%H%M%S)"
tmp="$dir/.en-curso-$marca"
final="$dir/$marca"
mkdir "$tmp"
trap 'rm -rf "$tmp"' EXIT

# Antes de empezar: si un volumen no existe, "docker run -v" crearía uno
# vacío y el respaldo saldría vacío sin avisar.
for vol in $volumenes; do
  case "$vol" in *[!A-Za-z0-9_.-]*) fallar "nombre de volumen inválido: $vol" ;; esac
  docker volume inspect "$vol" >/dev/null 2>&1 || fallar "no existe el volumen $vol"
done

# ---------------------------------------------------------------- base
log "Respaldando la base $base ($contenedor)"
# La clave de root la lee el shell DENTRO del contenedor (MYSQL_PWD): no
# aparece en el ps del host ni en este script.
docker exec "$contenedor" sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot \
    --single-transaction --quick --routines --triggers --events --hex-blob \
    --no-tablespaces --set-gtid-purged=OFF "$1"' sh "$base" \
  | gzip -6 > "$tmp/$base.sql.gz"

gzip -t "$tmp/$base.sql.gz" || fallar "el dump quedó corrupto"
tablas="$(gzip -dc "$tmp/$base.sql.gz" | grep -c '^CREATE TABLE' || true)"
[ "$tablas" -gt 0 ] || fallar "el dump no tiene tablas"
gzip -dc "$tmp/$base.sql.gz" | tail -n 1 | grep -q '^-- Dump completed' \
  || fallar "el dump quedó incompleto (falta '-- Dump completed' al final)"
log "  $tablas tablas, $(du -h "$tmp/$base.sql.gz" | cut -f1) comprimido"

# ---------------------------------------------------------------- volúmenes
declare -A archivos_por_volumen=()
for vol in $volumenes; do
  log "Respaldando el volumen $vol"
  docker run --rm --network none -v "$vol:/datos:ro" --entrypoint tar "$imagen" \
    -czf - -C /datos . > "$tmp/$vol.tar.gz"
  gzip -t "$tmp/$vol.tar.gz" || fallar "el tar de $vol quedó corrupto"
  n="$(tar -tvzf "$tmp/$vol.tar.gz" | grep -c '^-' || true)"
  archivos_por_volumen[$vol]="$n"
  if [ "$n" -eq 0 ]; then
    log "  AVISO: $vol no tiene archivos (válido si todavía no se sube ninguno)"
  else
    log "  $n archivos, $(du -h "$tmp/$vol.tar.gz" | cut -f1) comprimido"
  fi
done

{
  echo "respaldo: $marca (UTC)"
  echo "host: $(hostname)"
  echo "base: $base ($tablas tablas)"
  for vol in $volumenes; do echo "volumen: $vol (${archivos_por_volumen[$vol]} archivos)"; done
  echo
  (cd "$tmp" && du -h -- *.gz)
} > "$tmp/manifiesto.txt"
(cd "$tmp" && sha256sum -- *.gz manifiesto.txt > SHA256SUMS)

mv "$tmp" "$final"
trap - EXIT
log "Respaldo listo en $final ($(du -sh "$final" | cut -f1))"

# ---------------------------------------------------------------- rotación
# Solo tras un respaldo bueno: si el respaldo falla, los viejos se conservan.
find "$dir" -mindepth 1 -maxdepth 1 -type d -name '20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]_[0-9]*' \
  -mtime +"$dias" -print -exec rm -rf {} + | sed 's/^/  rotado: /'
find "$dir" -mindepth 1 -maxdepth 1 -type d -name '.en-curso-*' -mmin +720 -exec rm -rf {} +

# ---------------------------------------------------------------- copia fuera
if [ "$copiar" = 0 ] || [ -z "$copia" ]; then
  log "Copia fuera del droplet: apagada (RESPALDO_COPIA vacío o --sin-copia)"
  exit 0
fi
log "Copiando a $copia:$destino"
case "$copia" in
  rclone)
    if rclone copy "$final" "${destino%/}/$marca" \
      && rclone delete --min-age "${dias_copia}d" "${destino%/}" \
      && rclone rmdirs --leave-root "${destino%/}"; then
      ok=1
    else
      ok=0
    fi ;;
  rsync)
    if rsync -a -e "ssh -o BatchMode=yes" "$final" "${destino%/}/"; then ok=1; else ok=0; fi ;;
  scp)
    if scp -rpq -o BatchMode=yes "$final" "${destino%/}/"; then ok=1; else ok=0; fi ;;
esac
if [ "$ok" = 1 ]; then
  log "Copia fuera del droplet OK"
else
  log "ERROR: falló la copia fuera del droplet; el respaldo local está en $final" >&2
  exit 3
fi
