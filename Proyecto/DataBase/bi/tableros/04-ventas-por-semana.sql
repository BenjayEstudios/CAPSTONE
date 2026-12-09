-- titulo: Ventas por semana
-- descripcion: Órdenes pagadas y no reembolsadas por semana (lunes, UTC), como GET /dashboard/resumen.
-- visualizacion: bar
-- x: semana
-- y: monto_transado
-- moneda: monto_transado, comision, ticket_promedio
-- eje_x: Semana (lunes)
-- eje_y: Monto transado
-- columnas: semana=Semana, ordenes=Órdenes, monto_transado=Monto transado, comision=Comisión, ticket_promedio=Ticket promedio
SELECT DATE_FORMAT(DATE(o.creada_en) - INTERVAL WEEKDAY(o.creada_en) DAY, '%Y-%m-%d') AS semana,
       COUNT(*) AS ordenes,
       SUM(o.total) AS monto_transado,
       SUM(o.comision_total) AS comision,
       ROUND(AVG(o.total)) AS ticket_promedio
FROM orden o
WHERE o.estado_pago = 'pagado' AND o.estado <> 'reembolsada'
  [[AND o.creada_en >= {{desde}}]]
  [[AND o.creada_en < {{hasta}}]]
GROUP BY semana
ORDER BY semana
