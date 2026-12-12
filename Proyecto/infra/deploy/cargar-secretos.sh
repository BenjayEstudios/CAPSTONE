#!/usr/bin/env bash
# Carga interactiva de secretos y opciones en infra/.env del droplet
# (KAN-233 PayPal, KAN-234 correo, KAN-235 planificador, KAN-236 IA,
# KAN-237 Redis, KAN-163 aviso de vigilancia, KAN-259 correo de la nómina
# de liquidaciones). Se corre A MANO como deploy:
#
#   cd /opt/cotizapp/Proyecto/infra && ./deploy/cargar-secretos.sh
#
# - Pregunta sección por sección; Enter salta la sección.
# - Las claves se leen sin eco (no quedan en pantalla ni en el historial).
# - Respalda infra/.env antes de tocarlo y lo deja con permisos 600.
# - Valida el compose y, si se pide, recrea el backend y espera el health-check.
# - Al activar el planificador, respalda el crontab y quita las líneas de los
#   jobs del backend (ver docs/desarrollo/TAREAS-PROGRAMADAS.md).
# Nunca imprime los valores secretos.
set -euo pipefail

# --desde ARCHIVO: toma Brevo, PayPal y Anthropic de un archivo KEY=valor
# (el que sube guardar-secretos-local.sh --subir) y salta esas preguntas.
DESDE=""
if [ "${1:-}" = "--desde" ]; then DESDE=$(readlink -f "${2:?falta el archivo}"); fi

cd "$(dirname "$0")/.."
ENV_FILE=.env
COMPOSE=(docker compose -f docker-compose.prod.yml)

[ -f "$ENV_FILE" ] || { echo "No existe $(pwd)/$ENV_FILE"; exit 1; }
if ! grep -q 'SMTP_HOST' docker-compose.prod.yml; then
  echo "Este compose todavía no tiene las variables de KAN-233 a KAN-236."
  echo "Primero hay que desplegar el PR #36 (merge main -> dev)."
  exit 1
fi

respaldo="$ENV_FILE.antes-$(date +%Y%m%d-%H%M%S)"
cp -p "$ENV_FILE" "$respaldo"
chmod 600 "$respaldo"
echo "Respaldo: $(pwd)/$respaldo"
echo

# Reemplaza o agrega CLAVE=valor sin pasar el valor por sed ni por la línea de comandos.
poner() {
  local clave=$1 valor=$2 tmp
  # Docker Compose interpola $ y quita comillas en .env: con caracteres
  # especiales el valor va entre comillas simples (literal, sin interpolar).
  if [[ $valor == *"'"* ]]; then
    echo "   El valor de $clave contiene comilla simple ('): Compose no lo puede leer literal. Genera otro." >&2
    return 1
  fi
  if [[ $valor =~ [\$\"\#\\[:space:]] ]]; then valor="'$valor'"; fi
  tmp=$(mktemp "$ENV_FILE.XXXX")
  CLAVE="$clave" VALOR="$valor" awk '
    BEGIN { c = ENVIRON["CLAVE"]; v = ENVIRON["VALOR"]; hecho = 0 }
    index($0, c "=") == 1 { print c "=" v; hecho = 1; next }
    { print }
    END { if (!hecho) print c "=" v }
  ' "$ENV_FILE" > "$tmp"
  chmod 600 "$tmp"
  mv "$tmp" "$ENV_FILE"
}
actual() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- || true; }
pedir() { # pedir VAR "texto" [defecto]
  local __v r; read -r -p "$2${3:+ [$3]}: " r; __v=${r:-${3:-}}; printf -v "$1" '%s' "$__v"; }
pedir_secreto() { # pedir_secreto VAR "texto"
  local r; read -r -s -p "$2 (no se muestra): " r; echo; printf -v "$1" '%s' "$r"; }
si() { local r; read -r -p "$1 [s/N]: " r; [[ $r =~ ^[sS] ]]; }
estado() { if [ -n "$(actual "$1")" ]; then echo "definido"; else echo "vacío"; fi; }
# lista_correos "a@x.cl, b@y.cl": 0 si son 1 a 5 correos con forma válida. El
# backend valida lo mismo al arrancar (listaCorreosSchema) y NO arranca con un
# valor inválido, así que es mejor rechazarlo acá.
lista_correos() {
  local IFS=, c n=0
  for c in $1; do
    c=$(echo "$c" | xargs)
    [[ $c =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || return 1
    n=$((n + 1))
  done
  [ "$n" -ge 1 ] && [ "$n" -le 5 ]
}

cambios=0

if [ -n "$DESDE" ]; then
  [ -r "$DESDE" ] || { echo "No puedo leer $DESDE"; exit 1; }
  n=0
  while IFS= read -r linea || [ -n "$linea" ]; do
    clave=${linea%%=*}; valor=${linea#*=}
    case "$clave" in
      MAIL_DRIVER|SMTP_HOST|SMTP_PORT|SMTP_SECURE|SMTP_USER|SMTP_PASS|SMTP_FROM|MAIL_REDIRIGIR_A|PASARELAS|PAYPAL_ENTORNO|PAYPAL_CLIENT_ID|PAYPAL_CLIENT_SECRET|PAYPAL_CLP_POR_USD|ANTHROPIC_API_KEY|LIQUIDACIONES_CORREO_BANCO)
        valor=${valor#\'}; valor=${valor%\'}
        poner "$clave" "$valor"; n=$((n + 1)) ;;
    esac
  done < "$DESDE"
  echo "Tomadas $n variables de $DESDE (Brevo, PayPal, Anthropic, nómina de liquidaciones)."
  [ "$n" -gt 0 ] && cambios=1
  echo
fi

if [ -z "$DESDE" ]; then
echo "== 1. Correo real con Brevo (KAN-234). En el droplet solo sirve el puerto 2525."
echo "   SMTP_PASS actual: $(estado SMTP_PASS)"
if si "¿Configurar el correo?"; then
  pedir login "Login SMTP de Brevo (xxxx@smtp-brevo.com)" "$(actual SMTP_USER)"
  pedir_secreto clave "Clave SMTP de Brevo"
  pedir remitente "Remitente verificado en Brevo (email)" ""
  # Una o varias casillas (hasta 5) separadas por coma, ej. "a@x.cl, b@y.cl, c@z.cl":
  # con espacios, poner() la escribe entre comillas simples y Compose la pasa literal.
  pedir redirigir "MAIL_REDIRIGIR_A: casillas que reciben TODOS los correos en QA, varias separadas por coma (máx. 5; \"-\" = destinatarios reales)" "$remitente"
  if [ "$redirigir" = "-" ]; then redirigir=""; fi
  [ -n "$login" ] && [ -n "$clave" ] && [ -n "$remitente" ] || { echo "Faltan datos; no se cambia el correo."; }
  if [ -n "$login" ] && [ -n "$clave" ] && [ -n "$remitente" ]; then
    poner MAIL_DRIVER smtp; poner SMTP_HOST smtp-relay.brevo.com; poner SMTP_PORT 2525
    poner SMTP_SECURE false; poner SMTP_USER "$login"; poner SMTP_PASS "$clave"
    poner SMTP_FROM "Cotizapp <$remitente>"; poner MAIL_REDIRIGIR_A "$redirigir"
    cambios=1; echo "   Correo configurado."
  fi
fi
echo

echo "== 2. PayPal sandbox (KAN-233). PAYPAL_CLIENT_SECRET actual: $(estado PAYPAL_CLIENT_SECRET)"
if si "¿Configurar PayPal sandbox?"; then
  pedir cid "Client ID de la app sandbox" "$(actual PAYPAL_CLIENT_ID)"
  pedir_secreto csec "Secret de la app sandbox"
  pedir tasa "Pesos por dólar (PAYPAL_CLP_POR_USD)" "$(actual PAYPAL_CLP_POR_USD)"
  if [ -n "$cid" ] && [ -n "$csec" ]; then
    poner PASARELAS webpay,paypal; poner PAYPAL_ENTORNO sandbox
    poner PAYPAL_CLIENT_ID "$cid"; poner PAYPAL_CLIENT_SECRET "$csec"
    poner PAYPAL_CLP_POR_USD "${tasa:-950}"
    cambios=1; echo "   PayPal configurado (el comprador elige Webpay o PayPal)."
  else echo "   Faltan datos; no se cambia PayPal."; fi
fi
echo

echo "== 3. IA para listas de precios (KAN-236). ANTHROPIC_API_KEY actual: $(estado ANTHROPIC_API_KEY)"
if si "¿Configurar la clave de Anthropic?"; then
  pedir_secreto ak "Clave de API de Anthropic (sk-ant-...)"
  if [ -n "$ak" ]; then poner ANTHROPIC_API_KEY "$ak"; cambios=1; echo "   Clave guardada."; fi
fi
echo

fi # fin de las secciones 1 a 3 (sin --desde)

echo "== 4. Redis para colas (KAN-237). REDIS_URL actual: $(estado REDIS_URL)"
echo "   Solo tiene efecto con la versión que incluye KAN-237."
if si "¿Configurar Redis?"; then
  echo "   a) contenedor en el droplet (red interna)   b) Redis gestionado (URL externa)"
  pedir modo "Opción" "a"
  if [ "$modo" = "b" ]; then
    pedir_secreto rurl "URL completa (rediss://default:CLAVE@host:puerto)"
    if [ -n "$rurl" ]; then poner REDIS_URL "$rurl"; poner COMPOSE_PROFILES ""; cambios=1; fi
  else
    poner COMPOSE_PROFILES redis; poner REDIS_URL redis://redis:6379; cambios=1
  fi
  echo "   Redis configurado."
fi
echo

echo "== 5. Aviso de vigilancia (vigilar.sh). VIGILAR_WEBHOOK_URL actual: $(estado VIGILAR_WEBHOOK_URL)"
if si "¿Configurar el aviso cuando algo falla?"; then
  pedir_secreto vurl "URL del webhook (ntfy, Discord o Slack)"
  if [ -n "$vurl" ]; then poner VIGILAR_WEBHOOK_URL "$vurl"; cambios=1
    echo "   Probar después con: ./deploy/vigilar.sh --probar-aviso"; fi
fi
echo

echo "== 6. Nómina de pago de liquidaciones (KAN-259). LIQUIDACIONES_CORREO_BANCO actual: $(actual LIQUIDACIONES_CORREO_BANCO)"
echo "   Casillas que reciben el Excel de cada corrida (tarea semanal y depósitos anticipados)."
echo "   Vacía = no se envía; el Excel se baja igual desde el admin (Liquidaciones > Nóminas de pago)."
if si "¿Configurar el correo de la nómina?"; then
  pedir banco "Casillas separadas por coma (máx. 5; \"-\" = vacía)" "$(actual LIQUIDACIONES_CORREO_BANCO)"
  if [ "$banco" = "-" ] || [ -z "$banco" ]; then
    poner LIQUIDACIONES_CORREO_BANCO ""; cambios=1; echo "   Queda vacía: no se envía la nómina por correo."
  elif lista_correos "$banco"; then
    poner LIQUIDACIONES_CORREO_BANCO "$banco"; cambios=1; echo "   Guardado."
  else
    echo "   \"$banco\" no es una lista de 1 a 5 correos válidos; no se cambia."
  fi
fi
echo

planificador=0
echo "== 7. Planificador de tareas (KAN-235). SCHEDULER_ENABLED actual: $(actual SCHEDULER_ENABLED)"
if si "¿Activar el planificador y quitar los jobs del crontab?"; then
  poner SCHEDULER_ENABLED true; cambios=1; planificador=1
fi
echo

if [ "$cambios" = 0 ]; then echo "Sin cambios."; rm -f "$respaldo"; exit 0; fi

echo "Validando el compose…"
"${COMPOSE[@]}" config --quiet
echo "Compose OK."

recreado=0
if si "¿Recrear el backend ahora para aplicar los cambios?"; then
  recreado=1
  if grep -qE '^COMPOSE_PROFILES=.*redis' "$ENV_FILE"; then
    "${COMPOSE[@]}" up -d --wait --wait-timeout 120 redis
  fi
  "${COMPOSE[@]}" up -d --no-build --wait --wait-timeout 180 backend
  dominio=$(actual APP_DOMAIN); esquema=$(actual PUBLIC_SCHEME)
  echo "Health-check:"
  curl -fsS "${esquema:-http}://${dominio}/api/health-check" && echo
fi

if [ "$planificador" = 1 ] && [ "$recreado" = 0 ]; then
  echo "El planificador se activa al recrear el backend: el crontab NO se tocó."
  echo "Después de recrearlo, vuelve a correr este script o sigue docs/desarrollo/TAREAS-PROGRAMADAS.md."
elif [ "$planificador" = 1 ]; then
  crontab -l > "$HOME/crontab.antes-kan235"
  crontab -l \
    | grep -vE 'jobs/(webhooks|liquidaciones|vigencia-documentos|particiones)\.js|db/particiones/run\.js|job:(webhooks|liquidaciones|vigencia-documentos|particiones)' \
    | crontab -
  echo "Crontab respaldado en ~/crontab.antes-kan235. Quedan:"
  crontab -l | grep -v '^#' | grep -v '^$' || true
fi

echo
echo "Listo. Para volver atrás: cp $respaldo .env y recrear el backend."
