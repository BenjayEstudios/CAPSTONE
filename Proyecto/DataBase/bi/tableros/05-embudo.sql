-- titulo: Embudo vista → clic → compra
-- descripcion: Vistas de producto, clics en ofertas y clics que terminaron en una orden pagada (convirtio = 1, KAN-220).
-- visualizacion: funnel
-- x: etapa
-- y: eventos
SELECT etapa, eventos FROM (
  SELECT 1 AS orden_etapa, 'Vistas de producto' AS etapa, SUM(e.tipo_evento = 'vista_producto') AS eventos
  FROM evento_analitico e WHERE e.creado_en >= '2026-09-01' [[AND e.creado_en >= {{desde}}]]
  UNION ALL
  SELECT 2, 'Clics en ofertas', SUM(e.tipo_evento = 'click_oferta')
  FROM evento_analitico e WHERE e.creado_en >= '2026-09-01' [[AND e.creado_en >= {{desde}}]]
  UNION ALL
  SELECT 3, 'Compras tras el clic', SUM(e.tipo_evento = 'click_oferta' AND e.convirtio = 1)
  FROM evento_analitico e WHERE e.creado_en >= '2026-09-01' [[AND e.creado_en >= {{desde}}]]
) t
ORDER BY orden_etapa
