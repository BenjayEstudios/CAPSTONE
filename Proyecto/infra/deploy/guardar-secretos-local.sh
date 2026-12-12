#!/usr/bin/env bash
# Guarda en TU PC los secretos de los servicios externos (Brevo, PayPal
# sandbox, Anthropic) y el correo de la nómina de liquidaciones una sola
# vez, y los deja sincronizados en:
#   1. ~/.config/cotizapp/secretos-qa.env   (copia maestra, permisos 600)
#   2. apps/backend/.env                     (desarrollo local)
# Después, para el droplet de QA (cuando el PR #36 esté desplegado):
#   ./infra/deploy/guardar-secretos-local.sh --subir
# copia la maestra al droplet y corre cargar-secretos.sh --desde, sin
# volver a pegar nada. Nunca imprime los valores.
#
#   cd Proyecto && ./infra/deploy/guardar-secretos-local.sh
set -euo pipefail

raiz="$(cd "$(dirname "$0")/../.." && pwd)"   # Proyecto/
MAESTRA="$HOME/.config/cotizapp/secretos-qa.env"
LOCAL_ENV="$raiz/apps/backend/.env"
DROPLET="${DROPLET:-deploy@167.71.17.12}"
LLAVE="${LLAVE:-$HOME/.ssh/cotizapp_deploy}"
REMOTO=/opt/cotizapp/Proyecto/infra

mkdir -p "$(dirname "$MAESTRA")"; chmod 700 "$(dirname "$MAESTRA")"
touch "$MAESTRA"; chmod 600 "$MAESTRA"

if [ "${1:-}" = "--subir" ]; then
  [ -s "$MAESTRA" ] || { echo "La copia maestra está vacía: corre primero el script sin --subir."; exit 1; }
  tmp="/tmp/cotizapp-secretos-$$.env"
  scp -q -i "$LLAVE" "$MAESTRA" "$DROPLET:$tmp"
  ssh -t -i "$LLAVE" "$DROPLET" "chmod 600 $tmp; cd $REMOTO && ./deploy/cargar-secretos.sh --desde $tmp; rm -f $tmp"
  exit 0
fi

# poner ARCHIVO CLAVE VALOR: reemplaza o agrega, literal para Docker Compose.
poner() {
  local archivo=$1 clave=$2 valor=$3 tmp
  if [[ $valor == *"'"* ]]; then echo "   $clave tiene comilla simple: genera otro valor." >&2; return 1; fi
  if [[ $valor =~ [\$\"\#\\[:space:]] ]]; then valor="'$valor'"; fi
  tmp=$(mktemp "$archivo.XXXX"); chmod 600 "$tmp"
  CLAVE="$clave" VALOR="$valor" awk '
    BEGIN { c = ENVIRON["CLAVE"]; v = ENVIRON["VALOR"]; hecho = 0 }
    index($0, c "=") == 1 { print c "=" v; hecho = 1; next }
    { print }
    END { if (!hecho) print c "=" v }' "$archivo" > "$tmp"
  mv "$tmp" "$archivo"
}
ambos() { poner "$MAESTRA" "$1" "$2"; [ -f "$LOCAL_ENV" ] && poner "$LOCAL_ENV" "$1" "$2"; return 0; }
actual() { grep -E "^$1=" "$MAESTRA" | tail -1 | cut -d= -f2- | tr -d "'" || true; }
estado() { if [ -n "$(actual "$1")" ]; then echo "guardado"; else echo "vacío"; fi; }
pedir() { local r; read -r -p "$2${3:+ [$3]}: " r; printf -v "$1" '%s' "${r:-${3:-}}"; }
pedir_secreto() { local r; read -r -s -p "$2 (no se muestra): " r; echo; printf -v "$1" '%s' "$r"; }
si() { local r; read -r -p "$1 [s/N]: " r; [[ $r =~ ^[sS] ]]; }
# 1 a 5 correos separados por coma (lo mismo que valida el backend al arrancar).
lista_correos() {
  local IFS=, c n=0
  for c in $1; do
    c=$(echo "$c" | xargs)
    [[ $c =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || return 1
    n=$((n + 1))
  done
  [ "$n" -ge 1 ] && [ "$n" -le 5 ]
}

[ -f "$LOCAL_ENV" ] && cp -p "$LOCAL_ENV" "$LOCAL_ENV.antes-$(date +%Y%m%d-%H%M%S)"

echo "== Brevo (correo). Clave actual: $(estado SMTP_PASS)"
if si "¿Guardar los datos de Brevo?"; then
  pedir login "Login SMTP (xxxx@smtp-brevo.com)" "$(actual SMTP_USER)"
  pedir_secreto clave "Clave SMTP de Brevo"
  pedir remitente "Remitente verificado en Brevo (email)" ""
  # Una o varias casillas (hasta 5) separadas por coma; poner() la deja entre comillas simples si trae espacios.
  pedir redirigir "MAIL_REDIRIGIR_A: casillas que reciben TODOS los correos, varias separadas por coma (máx. 5; \"-\" = destinatarios reales)" "$remitente"
  if [ "$redirigir" = "-" ]; then redirigir=""; fi
  if [ -n "$login" ] && [ -n "$clave" ] && [ -n "$remitente" ]; then
    ambos MAIL_DRIVER smtp; ambos SMTP_HOST smtp-relay.brevo.com; ambos SMTP_PORT 2525
    ambos SMTP_SECURE false; ambos SMTP_USER "$login"; ambos SMTP_PASS "$clave"
    ambos SMTP_FROM "Cotizapp <$remitente>"; ambos MAIL_REDIRIGIR_A "$redirigir"
    echo "   Guardado."
  else echo "   Faltan datos; no se guardó."; fi
fi

echo "== PayPal sandbox. Secret actual: $(estado PAYPAL_CLIENT_SECRET)"
if si "¿Guardar los datos de PayPal?"; then
  pedir cid "Client ID (sandbox)" "$(actual PAYPAL_CLIENT_ID)"
  pedir_secreto csec "Secret (sandbox)"
  if [ -n "$cid" ] && [ -n "$csec" ]; then
    ambos PASARELAS webpay,paypal; ambos PAYPAL_ENTORNO sandbox
    ambos PAYPAL_CLIENT_ID "$cid"; ambos PAYPAL_CLIENT_SECRET "$csec"; ambos PAYPAL_CLP_POR_USD 950
    echo "   Guardado."
  else echo "   Faltan datos; no se guardó."; fi
fi

echo "== Anthropic. Clave actual: $(estado ANTHROPIC_API_KEY)"
if si "¿Guardar la clave de Anthropic?"; then
  pedir_secreto ak "Clave de API (sk-ant-...)"
  if [ -n "$ak" ]; then ambos ANTHROPIC_API_KEY "$ak"; echo "   Guardado."; fi
fi

echo "== Nómina de liquidaciones (LIQUIDACIONES_CORREO_BANCO). Actual: $(actual LIQUIDACIONES_CORREO_BANCO)"
if si "¿Guardar las casillas que reciben el Excel de la nómina?"; then
  pedir banco "Casillas separadas por coma (máx. 5; \"-\" = vacía, no se envía)" "$(actual LIQUIDACIONES_CORREO_BANCO)"
  if [ "$banco" = "-" ]; then banco=""; fi
  if [ -z "$banco" ] || lista_correos "$banco"; then
    ambos LIQUIDACIONES_CORREO_BANCO "$banco"; echo "   Guardado."
  else echo "   No es una lista de 1 a 5 correos válidos; no se guardó."; fi
fi

echo
echo "Listo. Copia maestra: $MAESTRA"
[ -f "$LOCAL_ENV" ] && echo "Local: $LOCAL_ENV (reinicia el backend local para usarlos)"
echo "Cuando el PR #36 esté en QA: ./infra/deploy/guardar-secretos-local.sh --subir"
