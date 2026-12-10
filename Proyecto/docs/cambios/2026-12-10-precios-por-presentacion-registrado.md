# Precios por presentación y por volumen registrados como avance posterior

**Fecha:** 2026-12-10 · **Épica:** KAN-88 · **Ticket:** KAN-231

> **⚠ No se implementa ahora.** KAN-231 es un avance **posterior a la
> presentación del 12-12** y **no se inicia** hasta que el equipo cierre la
> [decisión abierta 20](../decisiones/DECISIONES-ABIERTAS.md#20-precios-por-presentación-y-por-volumen-kan-231).
> El modelo vigente sigue siendo KAN-212: un precio por caja por oferta.

## Qué cambió

Este cambio solo registra el tema: no toca el código, la base ni las
pantallas.

- **Jira:** KAN-231, "[Post-presentación · NO iniciar] Precios por
  presentación (unidad, caja) y por volumen", en la épica KAN-88, con
  prioridad Low y las etiquetas `post-presentacion` y `no-iniciar`. Lo creó
  la sesión orquestadora; aquí se verificó por la API de Jira.
- **Decisión abierta 20** en `decisiones/DECISIONES-ABIERTAS.md`, con un
  aviso de no implementar al inicio. Trae tres opciones: solo
  presentaciones, solo escalas por volumen, o ambas. También explica cómo se
  migrarían las ofertas actuales y qué partes del sistema afecta.
- **Épica KAN-88** y tabla de `epicas/README.md`: KAN-231 queda en lo
  pendiente para después de la presentación, marcado "NO iniciar: requiere
  decisión".
- **Banco de preguntas:**
  - pregunta 37 nueva en `Fase 3/Cotizapp-Preguntas-Comision.pdf`, en la
    sección "Proveedores: incorporación y planes";
  - la misma, como pregunta 18, en `negocio/PRESENTACION-NEGOCIO.md`.

## Por qué

Los mayoristas venden por unidad y por caja con precios propios, y a veces
con escalas por volumen. La caja no cuesta exactamente N veces la unidad: con
esa diferencia arman sus ofertas. Hoy Cotizapp no lo permite:

- `prepararNuevaOferta` (`packages/application/src/use-cases/ofertas.use-cases.ts`)
  responde `409 OFERTA_DUPLICADA` a una segunda oferta del mismo producto, y
  el índice `oferta_producto_proveedor_uq` (`oferta.schema.ts`) lo impide en
  la base;
- el precio por unidad solo se calcula: `precioPorUnidad()` en
  `packages/domain/src/dtos/oferta.dto.ts` divide el precio de la caja por las
  unidades por caja y redondea.

Se registra ahora para que la comisión tenga respuesta si lo pregunta y para
no perder el tema. Queda para después porque cambia el carro, el checkout,
las órdenes y las liquidaciones, que no deben tocarse antes de la demo.

## Archivos

- `Fase 3/Cotizapp-Preguntas-Comision.pdf` (pregunta 37; 5 páginas, como
  antes)
- `Proyecto/docs/negocio/PRESENTACION-NEGOCIO.md` (pregunta 18)
- `Proyecto/docs/decisiones/DECISIONES-ABIERTAS.md` (decisión 20)
- `Proyecto/docs/epicas/EPICA-KAN-88-plataforma.md` y `README.md`
- `Proyecto/docs/cambios/README.md`
