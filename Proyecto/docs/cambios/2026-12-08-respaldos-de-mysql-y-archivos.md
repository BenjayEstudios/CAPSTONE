# Respaldos de MySQL y de los archivos subidos

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** KAN-160

**Qué cambió**

- `infra/deploy/respaldar.sh`: respaldo del stack de producción, pensado para
  el cron del usuario `deploy`.
  - `mysqldump --single-transaction` dentro del contenedor de MySQL. La clave
    de root se lee ahí mismo (`MYSQL_PWD`), sin pasar por el host.
  - Un `tar.gz` por volumen (`cotizapp-uploads` y `cotizapp-letsencrypt`),
    hecho con la imagen `mysql:8.4` que ya está en el droplet.
  - Todo en `~/respaldos/AAAA-MM-DD_HHMMSS/` con `manifiesto.txt` y
    `SHA256SUMS`, permisos 600.
  - Verifica que el dump tenga tablas y termine en `-- Dump completed`, y que
    los tar sean válidos. Rota (`RESPALDO_DIAS`, default 7) **solo si el
    respaldo salió bien**.
  - También: bloqueo con `flock`, espacio libre mínimo y escritura en una
    carpeta temporal que se renombra al final.
- Copia fuera del droplet lista para `rclone` (bucket), `rsync` o `scp`
  (otra máquina), **apagada** mientras `RESPALDO_COPIA` esté vacía. Si falla,
  el respaldo local queda y el script sale con código 3.
- `infra/deploy/restaurar.sh`:
  - `--prueba` es un simulacro: verifica `SHA256SUMS`, restaura en una base y
    volúmenes temporales, compara tablas, filas y archivos, y los borra.
  - `--si` restaura de verdad (base limpia con `DROP` + `CREATE` y volúmenes
    vaciados antes de extraer). Se niega si el backend está corriendo.
    `--base` restaura en otra base.
- `infra/deploy/crontab.ejemplo`: crontab de `deploy`, con el respaldo diario
  a las 03:30 UTC.
- Variables `RESPALDO_*` en `infra/.env.example`.

**Por qué**: producción usa el MySQL del compose (no Aiven), así que los
respaldos son nuestros. La decisión abierta 6 (destino de la copia fuera del
droplet) **sigue abierta**: en `infra/deploy/README.md` están las opciones y
su costo (Spaces US$5/mes, B2 o R2 gratis hasta 10 GB, Google Drive, una
máquina del equipo, backups de DO +20 %), sin elegir.

**Verificación** (local, contra el contenedor `cotizapp-mysql` de
desarrollo, respaldando a una carpeta temporal y con un volumen de prueba):

- Respaldo: 23 tablas y 2 archivos.
- Simulacro `--prueba`: 23/23 tablas, filas iguales a las de la base actual
  y 2/2 archivos; la base y el volumen temporales quedaron borrados.
- Restauración `--si` en una base temporal: particiones restauradas, y en el
  volumen de prueba devolvió los archivos borrados, quitó uno ajeno y
  conservó el dueño 1000.
- Rotación de una carpeta de 10 días, copia por `rsync` a una carpeta local,
  y los errores: volumen inexistente, SHA256 alterado, copia sin destino y
  días no numéricos.
- La base `cotizapp` local solo se leyó. La base, el volumen y la carpeta de
  prueba se borraron al terminar.

**Toca**: `infra/deploy/respaldar.sh`, `infra/deploy/restaurar.sh`,
`infra/deploy/crontab.ejemplo` (nuevos), `infra/.env.example`,
`infra/deploy/README.md`, `infra/README.md`,
`docs/decisiones/DECISIONES-ABIERTAS.md`.
