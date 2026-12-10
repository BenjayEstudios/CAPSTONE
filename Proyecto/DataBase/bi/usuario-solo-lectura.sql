-- Usuario MySQL de SOLO LECTURA para Metabase (KAN-221).
--
-- La clave NO va en este archivo: se pasa en la variable de sesion @clave_bi
-- al ejecutarlo. Si falta, CONCAT devuelve NULL, el PREPARE falla y no se
-- crea nada. Ejemplo contra el MySQL de Docker (desde Proyecto/):
--
--   docker exec -i cotizapp-mysql mysql -uroot -p"$MYSQL_ROOT_PASSWORD" \
--     --init-command="SET @clave_bi='$CLAVE_BI'" cotizapp < DataBase/bi/usuario-solo-lectura.sql
--
-- Es idempotente: si el usuario ya existe, le cambia la clave y vuelve a dar
-- los permisos. Guia completa: docs/desarrollo/METABASE.md.
--
-- Solo SELECT y solo sobre las tablas que usan los tableros. No ve `usuario`
-- (hashes de clave, secretos 2FA, correos) ni los datos bancarios de
-- `organizacion` (permiso por columna). Base: `cotizapp`, la del compose; si
-- la tuya se llama distinto, cambia `cotizapp.` en los GRANT.

SET @crear = CONCAT('CREATE USER IF NOT EXISTS ''cotizapp_bi''@''%'' IDENTIFIED BY ', QUOTE(@clave_bi));
PREPARE sentencia FROM @crear;
EXECUTE sentencia;
DEALLOCATE PREPARE sentencia;

-- Si ya existia, la clave queda la de esta ejecucion.
SET @clave = CONCAT('ALTER USER ''cotizapp_bi''@''%'' IDENTIFIED BY ', QUOTE(@clave_bi), ' WITH MAX_USER_CONNECTIONS 5');
PREPARE sentencia FROM @clave;
EXECUTE sentencia;
DEALLOCATE PREPARE sentencia;

GRANT SELECT ON cotizapp.orden TO 'cotizapp_bi'@'%';
GRANT SELECT ON cotizapp.orden_envio TO 'cotizapp_bi'@'%';
GRANT SELECT ON cotizapp.orden_linea TO 'cotizapp_bi'@'%';
GRANT SELECT ON cotizapp.evento_analitico TO 'cotizapp_bi'@'%';
GRANT SELECT ON cotizapp.producto TO 'cotizapp_bi'@'%';
GRANT SELECT ON cotizapp.categoria TO 'cotizapp_bi'@'%';
GRANT SELECT ON cotizapp.oferta TO 'cotizapp_bi'@'%';
GRANT SELECT ON cotizapp.oferta_precio_historial TO 'cotizapp_bi'@'%';
GRANT SELECT ON cotizapp.calificacion TO 'cotizapp_bi'@'%';
GRANT SELECT ON cotizapp.liquidacion TO 'cotizapp_bi'@'%';
GRANT SELECT ON cotizapp.comuna TO 'cotizapp_bi'@'%';
GRANT SELECT ON cotizapp.direccion TO 'cotizapp_bi'@'%';
GRANT SELECT (id, tipo, razon_social, nombre_fantasia, giro, direccion_id, estado, comision_pct, creada_en)
  ON cotizapp.organizacion TO 'cotizapp_bi'@'%';

SHOW GRANTS FOR 'cotizapp_bi'@'%';
