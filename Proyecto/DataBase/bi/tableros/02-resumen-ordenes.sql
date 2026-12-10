-- titulo: Órdenes pagadas
-- descripcion: Órdenes pagadas y no reembolsadas.
-- visualizacion: scalar
SELECT COUNT(*) AS ordenes
FROM orden o
WHERE o.estado_pago = 'pagado' AND o.estado <> 'reembolsada'
  [[AND o.creada_en >= {{desde}}]]
