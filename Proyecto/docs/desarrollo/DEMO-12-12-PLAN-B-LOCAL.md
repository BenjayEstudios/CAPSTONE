# Demo del 12-12: plan B en local

Parte de [DEMO-12-12.md](DEMO-12-12.md): cómo hacer el mismo recorrido de la
demo en un computador, con MySQL en Docker, si QA o la red fallan.

## Lo que hay que saber antes

Revisado el 2026-12-08:

1. **`DataBase/init/01-schema.sql` ya sale de las migraciones.** Lo genera
   `packages/infrastructure/scripts/generar-schema-init.sh` (KAN-225): es el
   esquema exacto de las migraciones (`0000`–`0008` desde el 2026-12-11), con FULLTEXT, particiones, CHECK, índices
   y `__drizzle_migrations` con sus filas. Un volumen nuevo arranca con la
   búsqueda funcionando y un `db:migrate` posterior no aplica nada (probado en
   una base temporal). Pero **un volumen creado antes del 2026-12-08 tiene
   el esquema viejo**: hay que rehacer la base (paso 4).
2. **`02-seed.sql` es el seed actual** (`db:seed`, con el precio por caja de
   KAN-212), generado por el mismo script desde el 2026-12-08: un volumen
   nuevo arranca con las cuentas de [CUENTAS-DE-PRUEBA.md](CUENTAS-DE-PRUEBA.md).
3. **El override del compose está commiteado** (`docker-compose.override.yml`,
   desde un merge del 2026-11-21). Deja `mysql` detrás del perfil `local-db`,
   le quita al backend el `depends_on` de mysql y le pone
   `DATABASE_URL=mysql:3306`. Resultado: **un `docker compose up` normal no
   levanta la base y el backend del contenedor no conecta.** Siempre usar
   `docker compose --profile local-db ...`. Su comentario dice "no commitear"
   y que el backend usa Aiven, pero no hace eso; conviene que el equipo
   decida si se borra del repo (no se cambió acá).
4. **Los contenedores de desarrollo hacen `pnpm install` al arrancar**, que
   necesita internet. Si el plan B es por falta de red, conviene correr las
   apps en el host con `pnpm dev`.
5. **El seed local trae órdenes de septiembre y octubre de 2026.** Los
   `datos-qa` no se cargan en local. Sin más datos, los dashboards de
   diciembre se ven en cero (ver paso 7).
6. **Webpay de integración necesita internet.** Sin red, usar
   `PASARELA=simulada`, que aprueba el pago sin pasarela.

## Camino correcto (preparar con internet el día antes)

Desde `Proyecto/`:

```bash
# 1. Dependencias e imagen de MySQL descargadas de antemano
pnpm install
docker pull mysql:8.4

# 2. Variables (el compose exige que existan los tres .env)
cp apps/backend/.env.example apps/backend/.env       # PORT=8000, BD local, Webpay integración
cp apps/ecommerce/.env.example apps/ecommerce/.env
cp apps/admin-site/.env.example apps/admin-site/.env
# Sin red: en apps/backend/.env poner PASARELA=simulada

# 3. MySQL local (perfil local-db por el override). Con un volumen nuevo,
#    MySQL carga 01-schema.sql (migraciones) y 02-seed.sql (el seed de db:seed).
docker compose --profile local-db up -d mysql

# 4. ¿El volumen tiene el esquema de las migraciones?
docker exec cotizapp-mysql mysql -ucotizapp -pcotizapp cotizapp \
  -e "SELECT COUNT(*) FROM __drizzle_migrations"
#   Responde 5 o más -> ir al paso 5 (db:migrate aplica lo que falte; hoy son 7).
#   Error "doesn't exist" -> volumen creado con el 01-schema.sql viejo: rehacer la base vacía.
#   (Borra todo lo de esa base local; nunca correrlo contra otra.)
docker exec cotizapp-mysql mysql -uroot -pcotizapp \
  -e "DROP DATABASE cotizapp; CREATE DATABASE cotizapp;"
#   Alternativa: borrar el volumen (docker compose --profile local-db down -v) y volver al paso 3.

# 5. Esquema al día, particiones del mes y datos de la demo
#    (DATABASE_URL vacía -> localhost:3306/cotizapp)
env -u DATABASE_URL pnpm --filter @cotizapp/infrastructure db:migrate      # en un volumen nuevo: nada que aplicar
env -u DATABASE_URL pnpm --filter @cotizapp/infrastructure db:particiones
env -u DATABASE_URL pnpm --filter @cotizapp/infrastructure db:seed         # en un volumen nuevo es opcional: recarga lo mismo

# 6. Backend (:8000), ecommerce (:4200) y admin (:4300) en el host
pnpm dev
```

Que `db:migrate` + `db:seed` sobre una base vacía funciona lo prueba el CI
en cada PR: el job de Newman hace exactamente eso con MySQL 8.4 limpio. El
usuario `cotizapp` conserva sus permisos después del `DROP`/`CREATE` porque
están dados sobre el nombre de la base.

**7. Datos del mes en curso (opcional, con el backend arriba):**
`job:datos-de-prueba` compra por la API real con cuentas `qa-*` y deja
órdenes, pagos, envíos, liquidaciones y eventos **con fecha de hoy**:

```bash
SEED_ADMIN_EMAIL=admin@cotizapp.test SEED_ADMIN_PASSWORD='<clave de CUENTAS-DE-PRUEBA.md>' \
  pnpm --filter=@cotizapp/backend job:datos-de-prueba
```

Solo corre contra una base local, necesita que el admin no tenga 2FA (en el
seed no lo tiene) y es de una sola vez. Si no se corre, en los dashboards
elegir octubre de 2026.

**8. Verificar:** `curl http://localhost:8000/health-check`, ingreso con las
cuatro cuentas en <http://localhost:4200> y <http://localhost:4300>, y la
búsqueda "aceite". En local, Los Andes tiene ★ 4,7 como dice el guion. Con
el seed solo (sin `datos-qa`), el inicio muestra 16 productos comparados y 3
proveedores; los guantes de nitrilo están archivados (KAN-222).

**Para el paso 5 de la demo (inventario) en local:** cargar los EAN de
prueba con el `UPDATE` de la
[entrada de KAN-230](../cambios/2026-12-10-modulo-de-inventario.md#datos-para-la-demo-cargar-ean),
solo en la base local (en una base recién sembrada los productos no tienen
foto y el admin-site no deja guardar el EAN de un producto publicado).

**9. App móvil:** el mismo APK con `USE_FAKES=true`, o `mobile-demo`
([ATAJOS-DE-TERMINAL.md](ATAJOS-DE-TERMINAL.md)). Contra el backend local
desde el emulador: `--dart-define=USE_FAKES=false --dart-define=API_URL=http://10.0.2.2:8000`.

## Plan C

El video grabado del recorrido en QA (checklist).
