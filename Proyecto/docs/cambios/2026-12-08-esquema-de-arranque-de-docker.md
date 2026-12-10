# Esquema de arranque de Docker regenerado desde las migraciones

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** KAN-225

## Qué cambió

`DataBase/init/01-schema.sql`, lo que el MySQL de Docker ejecuta con un
volumen vacío, ahora es **exactamente** el resultado de aplicar las
migraciones `0000`–`0004`:

- 22 tablas con sus FKs, los CHECK, los FULLTEXT de `producto`, `usuario` y
  `organizacion`, los índices compuestos de la `0004` y `evento_analitico`
  particionada por mes (hasta `p202702` + `pmax`, como deja la `0001`);
- la tabla `__drizzle_migrations` con sus 5 filas (hash y `created_at`
  iguales a los de `db:migrate`), así que un `db:migrate` posterior no aplica
  nada.

Lo genera un script nuevo, `packages/infrastructure/scripts/generar-schema-init.sh`:

1. Crea la base temporal `cotizapp_init_tmp` en el MySQL local de Docker.
2. Aplica las migraciones con `pnpm db:migrate`, con `DATABASE_URL`
   apuntando a esa base.
3. Hace `mysqldump --no-data` de las tablas y un dump de los datos de
   `__drizzle_migrations`.
4. Escribe `01-schema.sql` y borra la base temporal (también si algo falla).

Nunca toca la base `cotizapp`. Con `--probar`, además carga el resultado en
otra base temporal y corre encima el migrador del deploy (`src/db/migrar`) y
`db:migrate`.

## Cómo se probó

- `--probar`: el migrador del deploy reporta "5 aplicada(s), 0 pendiente(s)"
  y `db:migrate` no aplica nada. Quedan 9 particiones (el migrador del deploy
  agrega `p202703`) y los 3 índices FULLTEXT.
- La secuencia real del arranque, `01-schema.sql` + `02-seed.sql` en una
  base temporal, carga sin errores (5 usuarios, rol 1 `admin_general`).
- Correr el script dos veces da un archivo idéntico.
- La base `cotizapp` local no cambió: 11 órdenes y 5 migraciones antes y
  después. Los tests de `infrastructure` pasan (108).

## Por qué así

- **Se genera, no se escribe a mano.** El archivo anterior era un
  `drizzle-kit export` de antes de la `0001`. No tenía FULLTEXT, así que la
  búsqueda del catálogo fallaba; tampoco particiones ni historial de
  migraciones, así que `db:migrate` encima fallaba en la `0000`.
- **Con `__drizzle_migrations`.** Así el volumen de Docker queda igual que
  una base migrada, y el migrador del deploy y `drizzle-kit` lo reconocen.
- **Con `db:migrate` y no con el migrador del deploy.** El migrador del
  deploy además crea particiones según la fecha de hoy, y el archivo dejaría
  de ser reproducible. Las particiones futuras se agregan después del
  arranque con `pnpm db:particiones`.
- **`02-seed.sql` no se regeneró:** otro cambio en curso toca el seed de
  precios. Sigue cargando con el esquema nuevo, pero con sus cuentas
  viejas; `db:seed` lo reemplaza. Hay un TODO en el script.

## Además

- `DEMO-12-12.md`: el plan B usa el camino nuevo. Un volumen creado antes de
  hoy todavía tiene el esquema viejo y hay que rehacer la base. También
  queda documentado que el `docker-compose.override.yml` commiteado deja
  `mysql` tras el perfil `local-db` y le pone al backend `mysql:3306` sin
  `depends_on`: un `docker compose up` normal no levanta la base. No se
  cambió el comportamiento; queda para que el equipo decida.
- `CLAUDE.md`, `OPERAR-LA-BASE.md` y el README de `infrastructure`
  documentan el script.

## Archivos

- `packages/infrastructure/scripts/generar-schema-init.sh` (nuevo), `packages/infrastructure/README.md`
- `DataBase/init/01-schema.sql` (regenerado)
- `docs/desarrollo/DEMO-12-12.md`, `docs/desarrollo/OPERAR-LA-BASE.md`, `CLAUDE.md`
