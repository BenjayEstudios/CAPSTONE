# QA lista para la demo del 12-12

**Fecha:** 2026-12-10 · **Épica:** KAN-88 · **Tickets:** KAN-225, KAN-160,
KAN-163 (y KAN-222, KAN-228)

## Qué cambió

QA (`cotizapp.duckdns.org`) quedó con la versión de la demo, los datos solo
con alimentos y las tareas programadas activas. El trabajo en el droplet lo
hizo Infraestructura, coordinado por la sesión orquestadora. **Lo que
depende del droplet lo verificó Infraestructura el 10-12; desde el repo no
se puede comprobar.**

### Deploy

- **PRs:** el PR #27 (`dev-smy` → `main`) entró como `7cf7529` y el PR #29
  (`main` → `dev`) como `e52be6a`.
- **Despliegue:** `deploy-dev.yml` terminó bien y aplicó las migraciones
  `0004` a `0006`. La `0006` (`0006_kan230_inventario.sql`) es la última del
  repo.
- **Qué incluye:** el trabajo del 08 al 10-12, entre otros KAN-212, 213,
  220, 223, 224 y la incorporación de proveedores (KAN-227 a KAN-230).

### Datos

- **Respaldo previo:** `/home/deploy/respaldos/2026-12-10_181408/`,
  verificado.
- **Recarga:** el seed solo con alimentos (KAN-222) y los cuatro `.sql` de
  `datos-qa/`. Quedaron:
  - 80 productos visibles; en la base hay 81 publicados, pero uno no sale en
    el catálogo público;
  - 14 categorías con productos, sin "Aseo y desechables";
  - 53 órdenes de agosto a noviembre: 11 del seed y 42 de `datos-qa`.
- **EAN de prueba** en los productos 1, 3 y 5: `2001000000012`,
  `2001000000029` y `2001000000036`. Ver la aclaración más abajo.
- **Fotos:** Samuel subió 76 con `fotos:off`. 75 de los 80 productos tienen
  foto, con la atribución "Jumbo.cl" o "Unsplash · Imagen referencial, solo
  demo". No tienen foto la cobertura semiamarga, el jugo de naranja, el polvo
  de hornear, el queso mantecoso y el parmesano rallado.

### Tareas programadas (crontab del usuario `deploy`)

| Tarea | Cuándo (UTC) | Ticket |
|---|---|---|
| `infra/deploy/respaldar.sh` | Diario, 03:30 | KAN-160 |
| `infra/deploy/vigilar.sh` | Cada 5 min | KAN-163 |
| `job:webhooks` (`apps/backend/dist/jobs/webhooks.js`) | Cada minuto | KAN-228 |
| `db:particiones` | Día 1 de cada mes, 04:00 | KAN-143, KAN-163 |

Son las líneas de `infra/deploy/crontab.ejemplo`. Las particiones de
`evento_analitico` llegan hasta `p202703`. Todavía no hay `logrotate` para
`~/logs`, porque lo instala `endurecer.sh`.

**Reinicio.** A las 18:53 UTC el droplet se reinició desde el panel de
DigitalOcean (apagado ordenado y encendido) por una actualización de Ubuntu.
Volvió en menos de 30 s, con los contenedores sanos, el health-check en `ok`
y las fotos intactas.

### Checklist de la demo, por API

- Ninguna cuenta de la demo tiene 2FA.
- El comparador del aceite muestra a Los Andes a $12.490 con ★ 4,45 (11
  calificaciones) y a Valle Central a $12.890.
- Las Palmas sigue en revisión.
- El dashboard de noviembre tiene datos.
- No quedan tokens de API de ensayos.
- **Pasarela:** `PASARELA` no está definida en `infra/.env`, así que el
  backend usa sus valores por defecto. Según `apps/backend/src/config/env.ts`
  son `PASARELA=webpay` y `WEBPAY_ENTORNO=integracion`.

## Aclaración: EAN de prueba por SQL en QA

`DEMO-12-12.md` pedía cargar los EAN desde el admin-site y nunca por SQL en
QA. En QA se cargaron **por SQL** porque el admin-site no deja guardar el EAN
de un producto sin imagen principal (regla de KAN-116/117). Son códigos de
prueba (prefijo GS1 interno `20`), no de productos reales. Se deshacen con:

```sql
UPDATE producto SET ean = NULL WHERE id IN (1, 3, 5);
```

En Aiven no se cargaron. La entrada de KAN-230
(`2026-12-10-modulo-de-inventario.md`) no se reescribió; la corrección está
en `DEMO-12-12.md`.

## Decisión cerrada

La **decisión abierta 8**, automatizar `db:particiones`, pasó a
[cerradas](../decisiones/DECISIONES-CERRADAS.md#dbparticiones-mensual-por-cron-en-el-droplet-era-la-abierta-8).
Se eligió el cron en el droplet y no GitHub Actions, porque no necesita
secretos fuera del droplet. Está activo desde hoy.

## Pendiente (después del 12-12)

- `endurecer.sh` en el droplet (KAN-162), que trae la rotación de logs.
- Simulacro de `restaurar.sh` en el droplet (KAN-160).
- Copia de los respaldos fuera del droplet (decisión abierta 6).
- Repetir la checklist de `DEMO-12-12.md` el 11 y el 12-12: compra de
  ensayo, panel de Los Andes, APK, la búsqueda "guantes" en el navegador,
  la planilla y el video.

## Cómo se verificó desde el repo

- Commits: `git log` muestra `7cf7529` (merge del PR #27) y `e52be6a`
  (merge del PR #29).
- La última migración es `0006_kan230_inventario.sql`.
- Las líneas y horarios de `crontab.ejemplo`, los scripts de `infra/deploy/`
  y el script `db:particiones` de `packages/infrastructure` existen.
- El default de `PASARELA` está en `env.ts`, línea 56.
- La numeración de la decisión 8 se revisó en `DECISIONES-ABIERTAS.md`.
- Las cifras 80 y 81 coinciden con el conteo en una base local con seed y
  `datos-qa` (ver la entrada de presentación y docs del mismo día).
- Las 53 órdenes son 11 del seed más 42 de `datos-qa`, según
  `CUENTAS-DE-PRUEBA.md` y el README de `datos-qa`.

## Archivos

- `Proyecto/docs/desarrollo/DEMO-12-12.md` (checklist marcada, EAN por SQL,
  `PASARELA` por defecto, ★ 4,45) y `OPERAR-LA-BASE.md` (última recarga,
  cron de particiones)
- `Proyecto/docs/epicas/EPICA-KAN-88-plataforma.md` (KAN-159, 160, 162,
  163, 222, 224, 225 y 228) y `README.md`
- `Proyecto/docs/decisiones/DECISIONES-ABIERTAS.md` y
  `DECISIONES-CERRADAS.md`
- `Proyecto/infra/deploy/README.md` (estado en QA por tarea)
- `Proyecto/docs/cambios/README.md`
