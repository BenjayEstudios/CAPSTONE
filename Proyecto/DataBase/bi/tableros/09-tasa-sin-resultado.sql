-- titulo: Búsquedas sin resultado por semana (%)
-- descripcion: Porcentaje de búsquedas que no devolvieron ningún producto, por semana.
-- visualizacion: line
-- x: semana
-- y: pct_sin_resultado
-- eje_x: Semana (lunes)
-- eje_y: % sin resultado
-- columnas: semana=Semana, busquedas=Búsquedas, sin_resultado=Sin resultado, pct_sin_resultado=% sin resultado
SELECT DATE_FORMAT(DATE(e.creado_en) - INTERVAL WEEKDAY(e.creado_en) DAY, '%Y-%m-%d') AS semana,
       COUNT(*) AS busquedas,
       SUM(e.resultados = 0) AS sin_resultado,
       ROUND(100 * SUM(e.resultados = 0) / COUNT(*), 1) AS pct_sin_resultado
FROM evento_analitico e
WHERE e.tipo_evento = 'busqueda' AND e.creado_en >= '2026-09-01'
  [[AND e.creado_en >= {{desde}}]]
GROUP BY semana
ORDER BY semana
