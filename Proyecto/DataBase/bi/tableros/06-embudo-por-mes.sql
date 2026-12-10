-- titulo: Embudo por mes
-- descripcion: Las tasas del embudo mes a mes. El filtro de 2026-09-01 acota las particiones mensuales que se leen.
-- visualizacion: table
-- columnas: mes=Mes, vistas=Vistas, clics=Clics, compras_tras_clic=Compras tras el clic, pct_vista_clic=% vista → clic, pct_clic_compra=% clic → compra, pct_vista_compra=% vista → compra
SELECT DATE_FORMAT(e.creado_en, '%Y-%m') AS mes,
       SUM(e.tipo_evento = 'vista_producto') AS vistas,
       SUM(e.tipo_evento = 'click_oferta') AS clics,
       SUM(e.tipo_evento = 'click_oferta' AND e.convirtio = 1) AS compras_tras_clic,
       ROUND(100 * SUM(e.tipo_evento = 'click_oferta') / NULLIF(SUM(e.tipo_evento = 'vista_producto'), 0), 1) AS pct_vista_clic,
       ROUND(100 * SUM(e.tipo_evento = 'click_oferta' AND e.convirtio = 1) / NULLIF(SUM(e.tipo_evento = 'click_oferta'), 0), 1) AS pct_clic_compra,
       ROUND(100 * SUM(e.tipo_evento = 'click_oferta' AND e.convirtio = 1) / NULLIF(SUM(e.tipo_evento = 'vista_producto'), 0), 2) AS pct_vista_compra
FROM evento_analitico e
WHERE e.creado_en >= '2026-09-01'
  [[AND e.creado_en >= {{desde}}]]
GROUP BY mes
ORDER BY mes
