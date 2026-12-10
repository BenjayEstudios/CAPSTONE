-- titulo: Búsquedas sin resultado
-- descripcion: Lo que los compradores buscan y el catálogo no tiene: los 20 términos más repetidos.
-- visualizacion: table
-- columnas: termino=Término buscado, veces=Veces, ultima_vez=Última vez
SELECT LOWER(TRIM(e.termino)) AS termino, COUNT(*) AS veces, MAX(e.creado_en) AS ultima_vez
FROM evento_analitico e
WHERE e.tipo_evento = 'busqueda' AND e.resultados = 0
  AND e.creado_en >= '2026-09-01'
  [[AND e.creado_en >= {{desde}}]]
GROUP BY LOWER(TRIM(e.termino))
ORDER BY veces DESC, termino
LIMIT 20
