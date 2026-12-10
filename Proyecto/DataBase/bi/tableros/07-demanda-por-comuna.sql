-- titulo: Demanda por comuna
-- descripcion: Compras pagadas por la comuna de entrega: la dirección del envío si es despacho, la del cliente si retira.
-- visualizacion: row
-- x: comuna
-- y: monto_productos
-- moneda: monto_productos
-- columnas: region=Región, comuna=Comuna, ordenes=Órdenes, clientes=Clientes, monto_productos=Monto en productos
SELECT c.region_nombre AS region,
       c.nombre AS comuna,
       COUNT(DISTINCT o.id) AS ordenes,
       COUNT(DISTINCT o.organizacion_id) AS clientes,
       SUM(oe.subtotal) AS monto_productos
FROM orden o
JOIN orden_envio oe ON oe.orden_id = o.id AND oe.estado <> 'cancelado'
JOIN organizacion cli ON cli.id = o.organizacion_id
LEFT JOIN direccion de ON de.id = oe.direccion_entrega_id
LEFT JOIN direccion dc ON dc.id = cli.direccion_id
JOIN comuna c ON c.id = COALESCE(de.comuna_id, dc.comuna_id)
WHERE o.estado_pago = 'pagado' AND o.estado <> 'reembolsada'
  [[AND o.creada_en >= {{desde}}]]
GROUP BY c.region_nombre, c.nombre
ORDER BY monto_productos DESC
