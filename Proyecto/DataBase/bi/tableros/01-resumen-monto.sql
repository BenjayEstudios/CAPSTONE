-- titulo: Monto transado
-- descripcion: Total de órdenes pagadas y no reembolsadas (como GET /dashboard/resumen).
-- visualizacion: scalar
-- moneda: monto_transado
SELECT SUM(o.total) AS monto_transado
FROM orden o
WHERE o.estado_pago = 'pagado' AND o.estado <> 'reembolsada'
  [[AND o.creada_en >= {{desde}}]]
