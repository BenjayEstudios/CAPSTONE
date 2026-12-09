# Tablero de Metabase armado con un script

**Fecha:** 2026-12-09 · **Épica:** KAN-88 · **Ticket:** KAN-221

## Qué cambió

Hasta el 08-12, Metabase tenía el servicio en Docker, el usuario de solo
lectura y el SQL de los tableros dentro de la guía, pero nadie había armado
los tableros. Ahora:

- **`DataBase/bi/armar-tableros.py`** arma el tablero **Cotizapp · BI**
  completo por la API de Metabase:
  - el asistente inicial, la conexión con `cotizapp_bi` y la zona horaria;
  - el formato chileno: montos como `$ 20.759.370` y fechas en español con
    hora de 24 h;
  - sin el contenido de ejemplo de Metabase;
  - 9 preguntas y un filtro **Desde**.

  Es Python con la biblioteca estándar, sin dependencias.
- **`DataBase/bi/tableros/*.sql`** tiene una pregunta por archivo. Es la
  única fuente del SQL, que antes estaba copiado en la guía. Respecto de la
  guía se agregaron tres números (monto transado, órdenes y comisión) y un
  embudo con forma de embudo.
- **Base `cotizapp_metabase`**, con el esquema, el seed y los `datos-qa`.
  Con solo el seed había 11 órdenes y los gráficos se veían vacíos; ahora
  hay 53, y el tablero muestra lo mismo que QA.
- **Cuenta `metabase@cotizapp.test`**, con la clave común de prueba.
  Anotada en `CUENTAS-DE-PRUEBA.md`.
- **Captura del tablero** en `docs/desarrollo/metabase-tablero.png`. Sirve
  de respaldo para la diapositiva 11.
- **Presentación.** La nota de la diapositiva 11 ya no dice "si Metabase
  está listo": indica qué mostrar.

## Por qué

- Metabase se eligió como herramienta de BI para la tecnología emergente que
  pide la rúbrica. Sin tableros armados, en la presentación no había nada
  que mostrar.
- Metabase corre en el computador de quien presenta, porque el droplet no
  tiene RAM para él. Sus tableros quedan en un volumen local de Docker, no
  en el repo. Con el script, cualquiera del equipo los recrea en un minuto.

## Cómo se probó

- Se armó dos veces desde un volumen vacío.
- Las nueve preguntas corrieron con el usuario de solo lectura, sin errores
  de permisos.
- El filtro **Desde** se probó: desde el 01-11 quedan 12 órdenes pagadas.
- Una segunda corrida del script con el tablero ya creado no cambia nada.

**Problemas encontrados:**

- En la v0.58, el gráfico de barras horizontales falla si tiene títulos de
  eje. Por eso el script no se los pone a ese gráfico.
- Justo después de armar el tablero, una pestaña abierta de antes muestra
  "Hubo un problema": se arregla recargando.

## Archivos

- `Proyecto/DataBase/bi/armar-tableros.py`, `README.md` y `tableros/*.sql`
  (nuevos)
- `Proyecto/docs/desarrollo/METABASE.md`, `README.md` y
  `CUENTAS-DE-PRUEBA.md`
- `Proyecto/docs/desarrollo/metabase-tablero.png` (nuevo)
- `Fase 3/Cotizapp-Presentacion-Fase3-topicos.pptx` y
  `Fase 3/Cotizapp-Guion-Presentacion.pdf` (nota de la diapositiva 11)
