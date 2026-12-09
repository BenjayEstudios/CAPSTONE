-- titulo: Comisión de Cotizapp
-- descripcion: Comisión sobre las órdenes pagadas y no reembolsadas (antes de IVA y de la tarifa de la pasarela).
-- visualizacion: scalar
-- moneda: comision
SELECT SUM(o.comision_total) AS comision
FROM orden o
WHERE o.estado_pago = 'pagado' AND o.estado <> 'reembolsada'
  [[AND o.creada_en >= {{desde}}]]
