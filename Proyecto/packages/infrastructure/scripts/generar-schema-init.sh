#!/usr/bin/env bash
# Regenera DataBase/init/01-schema.sql: el esquema EXACTO que dejan las
# migraciones (packages/infrastructure/migrations), con particiones, FULLTEXT,
# CHECK, indices, FKs y la tabla __drizzle_migrations con sus filas. Asi un
# volumen vacio del MySQL de Docker arranca igual que una base migrada, y un
# `db:migrate` posterior no tiene nada que aplicar (KAN-225).
#
# Uso (desde Proyecto/packages/infrastructure, con el MySQL del compose arriba):
#   bash scripts/generar-schema-init.sh            # genera 01-schema.sql
#   bash scripts/generar-schema-init.sh --probar   # ademas lo carga en otra base temporal y comprueba que db:migrate no aplica nada
#
# Como lo hace, sin tocar la base `cotizapp`:
#   1. Crea la base temporal `cotizapp_init_tmp` en el MySQL local de Docker.
#   2. Aplica las migraciones con `pnpm db:migrate` (drizzle-kit, el mismo
#      migrator de drizzle-orm que usa el deploy) apuntando a esa base.
#      No asegura particiones futuras (eso depende de la fecha): despues de
#      arrancar se corre `pnpm db:particiones`.
#   3. mysqldump --no-data de todas las tablas + los datos de __drizzle_migrations.
#   4. Escribe DataBase/init/01-schema.sql y borra la base temporal.
#
# Variables: MYSQL_CONTAINER (default cotizapp-mysql), MYSQL_ROOT_PASSWORD
# (default cotizapp, la del docker-compose.yml de desarrollo).
#
# TODO(KAN-225): DataBase/init/02-seed.sql NO se genera aca. Esta escrito a
# mano contra el esquema viejo y se regenera cuando termine el cambio del seed
# de precios por caja (otro agente). Mientras tanto, despues del arranque, el
# seed real es `pnpm db:seed` (ver docs/desarrollo/DEMO-12-12.md).
set -euo pipefail

CONTENEDOR="${MYSQL_CONTAINER:-cotizapp-mysql}"
CLAVE_ROOT="${MYSQL_ROOT_PASSWORD:-cotizapp}"
BASE_TMP="cotizapp_init_tmp"
BASE_PRUEBA="cotizapp_init_prueba"
DIR_INFRA="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SALIDA="$DIR_INFRA/../../DataBase/init/01-schema.sql"
PROBAR=0
[ "${1:-}" = "--probar" ] && PROBAR=1

mysql_root() { docker exec -i -e MYSQL_PWD="$CLAVE_ROOT" "$CONTENEDOR" mysql -uroot "$@"; }
mysqldump_root() { docker exec -e MYSQL_PWD="$CLAVE_ROOT" "$CONTENEDOR" mysqldump -uroot "$@"; }
url_de() { echo "mysql://root:${CLAVE_ROOT}@localhost:3306/$1"; }

borrar_temporales() {
  mysql_root -e "DROP DATABASE IF EXISTS \`$BASE_TMP\`; DROP DATABASE IF EXISTS \`$BASE_PRUEBA\`;" >/dev/null 2>&1 || true
}
trap borrar_temporales EXIT

docker exec "$CONTENEDOR" true 2>/dev/null || {
  echo "No hay contenedor $CONTENEDOR: levanta el MySQL del compose (docker compose up -d mysql)." >&2
  exit 1
}

echo "1. Base temporal $BASE_TMP"
mysql_root -e "DROP DATABASE IF EXISTS \`$BASE_TMP\`; CREATE DATABASE \`$BASE_TMP\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"

echo "2. Migraciones"
(cd "$DIR_INFRA" && DATABASE_URL="$(url_de "$BASE_TMP")" pnpm --silent db:migrate)

echo "3. Dump"
OPCIONES=(--skip-comments --skip-dump-date --no-tablespaces --set-gtid-purged=OFF --skip-add-drop-table)
TMP_SALIDA="$(mktemp)"
{
  cat <<'CABECERA'
-- Esquema de desarrollo del MySQL de Docker: el resultado EXACTO de aplicar
-- packages/infrastructure/migrations (0000 en adelante), con particiones,
-- FULLTEXT, CHECK, indices, FKs y __drizzle_migrations con sus filas, asi que
-- un `db:migrate` posterior no aplica nada.
--
-- NO EDITAR A MANO. Se genera con:
--   cd packages/infrastructure && bash scripts/generar-schema-init.sh
-- y se regenera cada vez que se agrega una migracion.
--
-- MySQL lo ejecuta solo en el primer arranque (volumen de datos vacio), sobre
-- la base MYSQL_DATABASE. Las particiones de evento_analitico llegan hasta las
-- que crea 0001; despues del arranque, `pnpm db:particiones` agrega los meses
-- que falten.
CABECERA
  echo
  mysqldump_root "${OPCIONES[@]}" --no-data "$BASE_TMP"
  echo
  echo "-- Historial de migraciones (hash = sha256 del .sql, created_at = \"when\" del journal)."
  mysqldump_root "${OPCIONES[@]}" --no-create-info --compact "$BASE_TMP" __drizzle_migrations
} > "$TMP_SALIDA"
mv "$TMP_SALIDA" "$SALIDA"
echo "   escrito $(realpath "$SALIDA")"

if [ "$PROBAR" = 1 ]; then
  echo "4. Prueba: cargar 01-schema.sql en $BASE_PRUEBA y migrar encima"
  mysql_root -e "DROP DATABASE IF EXISTS \`$BASE_PRUEBA\`; CREATE DATABASE \`$BASE_PRUEBA\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
  mysql_root "$BASE_PRUEBA" < "$SALIDA"
  (cd "$DIR_INFRA" && DATABASE_URL="$(url_de "$BASE_PRUEBA")" pnpm --silent exec tsx src/db/migrar/run.ts)
  (cd "$DIR_INFRA" && DATABASE_URL="$(url_de "$BASE_PRUEBA")" pnpm --silent db:migrate)
  mysql_root -N "$BASE_PRUEBA" -e "
    SELECT CONCAT('migraciones: ', COUNT(*)) FROM __drizzle_migrations;
    SELECT CONCAT('particiones de evento_analitico: ', COUNT(*)) FROM information_schema.PARTITIONS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'evento_analitico';
    SELECT CONCAT('FULLTEXT: ', GROUP_CONCAT(DISTINCT INDEX_NAME)) FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND INDEX_TYPE = 'FULLTEXT';"
fi
echo "Listo."
