# Presentación y guiones al día con la versión desplegada en QA

**Fecha:** 2026-12-12 · **Épicas:** KAN-202 y KAN-203 · **Ticket:** KAN-205

## Por qué

Hoy se desplegó en QA la versión `235db4b`. Cambia cifras y funciones que
ya estaban en la presentación oficial y en los guiones.

## Cifras verificadas en `235db4b`

| Qué | Valor | Fuente |
|---|---|---|
| Tablas | **32** | `DataBase/init/01-schema.sql` |
| Migraciones | **12**, de la 0000 a la 0011 | `packages/infrastructure/migrations`. La `0011_anticipo_solicitudes` agrega `liquidacion_solicitud` y `orden_envio.solicitud_anticipo_id` |
| Pruebas | **2.160**: domain 57, application 628, infrastructure 251, backend 281, ecommerce 341, admin-site 307 y mobile 295 | Conteo de la versión desplegada |
| Plantillas de correo | **10**. Se suman la solicitud de depósito anticipado (al admin) y el anticipo aprobado o rechazado (al proveedor) | `packages/domain/src/dtos/plantilla-correo.dto.ts` |

## Qué cambió

### `Fase 3/Defensa_final_Cotizapp.pptx`

| Diapositiva | Cambio |
|---|---|
| 7 | El depósito anticipado lo aprueba el admin. |
| 8 | El diagrama de arquitectura dice 32 tablas y 12 migraciones. |
| 9 | 32 tablas y migraciones 0000 a 0011. |
| 10 | La tarjeta pasa a «Nuevo en QA (12-12)»: la revisión del 12-12 y el APK v8. |
| 11 | 2.160 pruebas y el gráfico por capa al día. |
| 12 | La IA también lee con la cámara de la app. |
| 14 | Tienda en portada, anticipo con aprobación y app con IA; el pie dice que está desplegado en QA. |
| 15 | Demo: comprador → proveedor, que pide el anticipo → admin, que lo aprueba → app con la IA desde la cámara. |
| 16 | La tarjeta pasa a «Ya en QA (12-12)», con las listas con IA en la web y en la app. |

Las notas de cada diapositiva siguen las mismas cifras y la demo trae sus
tramos nuevos.

### Guiones y banco

- **Guion detallado (docx y pdf):**
  - **«¿La app móvil tiene la carga con IA?»:** la respuesta ahora es
    **sí**, con cámara, galería, PDF o texto, por el mismo endpoint que la
    web.
  - **Tarjeta del dashboard:** se llama «Lectura de listas de precios con
    IA», porque se quitó el sello «Tecnología emergente» (`559ac75`).
  - **Demostración:** tramos nuevos.
- **Guion de la presentación (PDF):** se regeneró desde el pptx.
- **Banco de preguntas:** se actualizaron cuatro preguntas:
  - 27 y 27 b: 2.160 pruebas;
  - 48: 10 plantillas;
  - 87: el anticipo con aprobación del admin;
  - 88: la IA en la app.

## Cómo se probó

- El pptx pasa `validate.py --original`.
- Se renderizaron con LibreOffice las diapositivas 7 a 16 y las 23 páginas
  del guion detallado.
- En el texto de las diapositivas, las notas y el guion no queda ninguna
  cifra vieja: «2.060», «31 tablas», «0000–0010» ni «no tiene la carga».

## Archivos

- `Fase 3/Defensa_final_Cotizapp.pptx`
- `Fase 3/Cotizapp-Guion-Presentacion.pdf`
- `Fase 3/Cotizapp-Guion-Detallado.docx`
- `Fase 3/Cotizapp-Guion-Detallado.pdf`
- `Fase 3/Cotizapp-Preguntas-Comision.pdf`
