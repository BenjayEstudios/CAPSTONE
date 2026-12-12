-- Despublica la categoria "Frutas y verduras" completa en una base viva (QA).
-- 2026-12-12, pedido de Samuel: no corresponde al rubro de la demo.
--
-- NO lo corre ningun agente: lo aplica Samuel (o el agente infra con su OK).
-- Es idempotente: una segunda pasada no cambia nada ni duplica auditoria.
-- Hace lo mismo que el seed con CATEGORIAS_ARCHIVADAS (KAN-222):
--   1. una fila 'editar' en auditoria_log por cada ficha que cambia, con el motivo;
--   2. producto.estado 'publicado' -> 'archivado' (sale del catalogo, la
--      busqueda, la ficha publica, la portada y el carro; NO se borra: las
--      ordenes, liquidaciones, DTE y la analitica siguen apuntando a ella);
--   3. sus ofertas 'publicada' -> 'pausada' (el proveedor las ve pausadas);
--   4. la categoria (y sus subcategorias) 'activa' -> 'oculta', para que no
--      salga vacia en el menu del ecommerce ni en la app.
-- La categoria se busca por slug, no por id.
--
-- Uso en el droplet (ver docs/desarrollo/OPERAR-LA-BASE.md para la conexion):
--   mysql cotizapp < 2026-12-12-despublicar-frutas-y-verduras.sql
-- Para volver atras: en el admin, Catalogo maestro > Estado "Despublicado" +
-- categoria Frutas y verduras > seleccionar > Publicar (con motivo), mostrar la
-- categoria en Categorias, y que cada proveedor reanude sus ofertas.

START TRANSACTION;

SET @cat := (SELECT id FROM categoria WHERE slug = 'frutas-y-verduras' LIMIT 1);
SET @motivo := 'Frutas y verduras no corresponde al rubro; sus ofertas quedan pausadas';

-- 1. Auditoria (antes del UPDATE, para leer el estado anterior).
INSERT INTO auditoria_log (usuario_id, entidad, entidad_id, accion, datos_antes, datos_despues)
SELECT NULL, 'producto', p.id, 'editar',
       JSON_OBJECT('sku', p.sku, 'estado', p.estado),
       JSON_OBJECT('sku', p.sku, 'estado', 'archivado', 'operacion', 'despublicar_producto', 'motivo', @motivo, 'masivo', TRUE)
FROM producto p
JOIN categoria c ON c.id = p.categoria_id
WHERE (c.id = @cat OR c.padre_id = @cat) AND p.estado = 'publicado';

-- 2. Fichas.
UPDATE producto p
JOIN categoria c ON c.id = p.categoria_id
SET p.estado = 'archivado'
WHERE (c.id = @cat OR c.padre_id = @cat) AND p.estado = 'publicado';

-- 3. Ofertas.
UPDATE oferta o
JOIN producto p ON p.id = o.producto_id
JOIN categoria c ON c.id = p.categoria_id
SET o.estado = 'pausada'
WHERE (c.id = @cat OR c.padre_id = @cat) AND o.estado = 'publicada';

-- 4. Categoria y subcategorias.
UPDATE categoria SET estado = 'oculta' WHERE (id = @cat OR padre_id = @cat) AND estado = 'activa';

COMMIT;

-- Resumen (debe dar 0 publicadas y 0 ofertas publicadas).
SELECT
  (SELECT COUNT(*) FROM producto p JOIN categoria c ON c.id = p.categoria_id WHERE (c.id = @cat OR c.padre_id = @cat) AND p.estado = 'publicado') AS fichas_publicadas,
  (SELECT COUNT(*) FROM producto p JOIN categoria c ON c.id = p.categoria_id WHERE (c.id = @cat OR c.padre_id = @cat) AND p.estado = 'archivado') AS fichas_archivadas,
  (SELECT COUNT(*) FROM oferta o JOIN producto p ON p.id = o.producto_id JOIN categoria c ON c.id = p.categoria_id WHERE (c.id = @cat OR c.padre_id = @cat) AND o.estado = 'publicada') AS ofertas_publicadas,
  (SELECT estado FROM categoria WHERE id = @cat) AS estado_categoria;
