# Incorporación de proveedores, planes y escalado

**Fecha:** 2026-12-10 · **Épicas:** KAN-202, KAN-88 · **Ticket:** KAN-210
(material de la presentación)

## Qué cambió

Se dejó por escrito la respuesta a tres preguntas probables de la comisión
que no estaban cubiertas. Son **propuestas por validar con el equipo**; no se
implementó nada.

- **[INCORPORACION-DE-PROVEEDORES.md](../negocio/INCORPORACION-DE-PROVEEDORES.md):**
  - el **cupo Cotizapp**: el proveedor asigna una cantidad para vender en
    línea y no hace falta conocer todo su inventario;
  - la escalera de integración para quien tiene sistema: Excel, archivo
    programado, API con token propio y conector;
  - el módulo de inventario con lector de códigos como servicio pagado;
  - la gestión del cambio;
  - lo que deben decir el contrato del proveedor y la política de
    privacidad.
- **[PLANES-DEL-PROVEEDOR.md](../negocio/PLANES-DEL-PROVEEDOR.md):** propuesta
  de tres niveles (básico, premium ya decidido y un plan Empresa por definir),
  y qué cambiaría en la proyección si se aprueba.
- **[ESCALADO.md](../arquitectura/ESCALADO.md):** el despliegue de hoy, las dos
  cosas que atan el backend a un servidor (archivos en disco y límite de
  intentos en memoria) y cinco etapas de crecimiento en DigitalOcean.
- **Banco de preguntas:** se agregaron la 12 a la 17 en
  `PRESENTACION-NEGOCIO.md`. En `Fase 3/Cotizapp-Preguntas-Comision.pdf` hay
  una sección nueva (preguntas 32 a 36) y se actualizaron la 11 (escalado) y
  la 20 (Ley 21.719 y contrato).
- **Pregunta abierta del modelo de negocio:** en `MODELO-DE-NEGOCIO.md`, la
  pregunta sobre "acceso a un inventario" con el premium ahora apunta a estas
  propuestas.

**Corrección del PDF de preguntas.** La regeneración del 09-12 había perdido
dos de los tres consejos finales. Ahora el PDF se genera desde el texto de la
versión original (commit 69384d1), con todos los cambios aplicados de nuevo,
y la comparación del texto confirma que no se perdió nada más.

**Tickets de hoja de ruta creados en Jira**, todos en "Por hacer", para
después del 12-12:

| Ticket | Épica | Qué |
|---|---|---|
| KAN-227 | KAN-88 | Importar ofertas desde Excel (precio, mínimo y cupo) |
| KAN-228 | KAN-88 | API para proveedores con token propio y aviso de cada venta |
| KAN-229 | KAN-87 | App móvil del proveedor: ver ofertas, pausar, reanudar y ajustar cupo |
| KAN-230 | KAN-88 | Módulo de inventario con lector de códigos (plan Empresa) |

No se agregaron a la carta Gantt, que cubre la entrega de Fase 3.

## Por qué

Samuel planteó dos dudas sobre los proveedores:

- **El que no tiene inventario digital** también vende en su local. ¿Habría
  que digitalizarle el negocio?
- **El que tiene sistema** tendría que entregarnos un token de ese sistema,
  y no se sabe si querría.

Además temía el rechazo por esfuerzo y por seguridad. Se descartó hacer
scraping diario del sitio del proveedor porque no da trazabilidad del stock.
Tampoco se toman fotos de retailers, por sus derechos de autor.

## Archivos

- `Proyecto/docs/negocio/INCORPORACION-DE-PROVEEDORES.md`,
  `PLANES-DEL-PROVEEDOR.md`, `PRESENTACION-NEGOCIO.md`,
  `MODELO-DE-NEGOCIO.md` y `README.md`
- `Proyecto/docs/arquitectura/ESCALADO.md` y `README.md`
- `Fase 3/Cotizapp-Preguntas-Comision.pdf`
- `Proyecto/docs/epicas/EPICA-KAN-88-plataforma.md` y
  `EPICA-KAN-87-app-mobile.md`
