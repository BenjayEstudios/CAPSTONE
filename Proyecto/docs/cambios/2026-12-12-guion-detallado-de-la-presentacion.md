# Guion detallado de la presentación oficial

**Fecha:** 2026-12-12 · **Épica:** KAN-203 · **Ticket:** KAN-205

## Por qué

Samuel pidió un documento guion para la presentación, que explicara bien
cada diapositiva. La presentación es la oficial de Canva:
`Fase 3/Defensa_final_Cotizapp.pptx`, con 17 diapositivas y 20:00 de
exposición.

## Qué cambió

Archivos nuevos: `Fase 3/Cotizapp-Guion-Detallado.docx` y su PDF, de
22 páginas en A4, Arial de 11 pt y márgenes de 2,54 cm.

**Tabla de tiempos.** Muestra minuto, duración y una columna «Presenta: ___»
para que el equipo asigne cada diapositiva. Ni las notas ni el guion
anterior decían quién presenta.

**Por cada diapositiva:**

- qué se ve en pantalla y el objetivo;
- qué decir, en primera persona plural y a unas 140 palabras por minuto, con
  las cifras y su fuente;
- cómo explicar lo que se ve: las dos líneas del gráfico del flujo de caja,
  los diagramas de infraestructura de izquierda a derecha y el sentido de
  las dependencias de la arquitectura;
- la transición a la siguiente;
- 2 o 3 preguntas probables con su respuesta.

**Preguntas clave de la comisión.** Respuestas verificadas en la rama
integrada `e9b3216`, en el código y en `docs/`:

1. **Dónde está la IA:**
   - `POST /ofertas/importar-ia`, con el adaptador `claude` en
     `packages/infrastructure/src/ia`;
   - el botón «Cargar lista con IA» en Mis productos;
   - el recorrido: leer, asociar por EAN, SKU o nombre con confianza,
     simular y aplicar con las reglas del Excel;
   - el archivo no se guarda;
   - el registro en `auditoria_log` y la tarjeta «Tecnología emergente» del
     dashboard;
   - el costo: unos US$0,10 por lista.
2. **La app móvil no tiene la carga con IA.** Se dice así y se explica que
   llevarla a la app es solo interfaz sobre el mismo endpoint.
3. **Inventario:**
   - **sin sistema:** cupo, catálogo maestro, IA, Excel y el módulo
     Inventario con lector de códigos;
   - **con sistema:** la escalera de Excel, archivo programado, API con token
     y webhook firmado, y conector ERP.

   La fuente es `docs/negocio/INCORPORACION-DE-PROVEEDORES.md`.
4. **BI descriptivo:**
   - qué es y dónde está: la sección «Análisis descriptivo» del dashboard y
     Metabase (KAN-221);
   - cómo se relaciona con la tecnología emergente, que es la IA generativa;
   - qué responder si nos dicen que el BI no es emergente.

## Cómo se genera

Desde `cotizapp-demo/generadores-presentacion/guion-detallado/`, fuera del
repositorio:

1. `contenido.js` tiene el texto.
2. `generar.js` arma el Word con docx-js y revisa que los tiempos sumen
   20:00.
3. El PDF se exporta con LibreOffice.

Se renderizaron las 22 páginas y no hay páginas en blanco ni tablas
cortadas.

## Archivos

- `Fase 3/Cotizapp-Guion-Detallado.docx` (nuevo)
- `Fase 3/Cotizapp-Guion-Detallado.pdf` (nuevo)
