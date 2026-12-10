# Documentos tributarios por proveedor registrados como avance posterior

**Fecha:** 2026-12-10 · **Épica:** KAN-88 · **Ticket:** KAN-232

> **⚠ No se implementa ahora.** KAN-232 es un avance **posterior a la
> presentación del 12-12** y **no se inicia** hasta que el equipo cierre la
> [decisión abierta 21](../decisiones/DECISIONES-ABIERTAS.md#21-documentos-tributarios-por-proveedor-kan-232)
> y la valide un contador. El modelo vigente sigue siendo el simulado de
> KAN-153: un documento por el total con el RUT de la plataforma.

## Qué cambió

Este cambio solo registra el tema: no toca el código, la base ni las
pantallas.

- **Jira:** KAN-232, "[Post-presentación · NO iniciar] Documentos
  tributarios: cada proveedor factura, Cotizapp factura la comisión y
  gestiona todo en el admin", en la épica KAN-88, con prioridad Low y las
  etiquetas `post-presentacion` y `no-iniciar`. Lo creó la sesión
  orquestadora; aquí se verificó por la API de Jira.
- **Decisión abierta 21** en `decisiones/DECISIONES-ABIERTAS.md`:
  - un aviso de no implementar al inicio;
  - los tres modelos: intermediario (recomendado), comisionista y
    revendedor;
  - cómo llegaría la factura del proveedor;
  - lo que debe gestionar el admin;
  - el impacto.
- **Épica KAN-88** y tabla de `epicas/README.md`: KAN-232 queda en lo
  pendiente para después de la presentación, marcado "⚠ NO iniciar: requiere
  decisión y contador".
- **Banco de preguntas:**
  - pregunta 38 nueva en `Fase 3/Cotizapp-Preguntas-Comision.pdf`;
  - la misma, como pregunta 19, en `negocio/PRESENTACION-NEGOCIO.md`;
  - para que el PDF siga en 5 páginas, el pie quedó en una línea.

## Por qué

Hoy, al pagarse una orden, `emitirDocumentosOrden`
(`apps/backend/src/routes/pagos/index.ts`, línea 54) llama a
`documentosFaltantes`
(`packages/application/src/use-cases/documentos-tributarios.use-cases.ts`,
líneas 62 a 92). Emite, simulados y sin SII:

- una boleta (39) o factura (33) por el total, con el RUT de la plataforma
  (`SII_EMISOR_RUT`; por defecto `76000000-0`, línea 19);
- una guía (52) por envío, con el RUT del proveedor.

Eso equivale a que Cotizapp le vende al comprador. Pero el modelo de negocio
(`negocio/COMO-GANA-DINERO.md`) es de intermediario: 8 % + IVA de comisión
facturada al proveedor y liquidación semanal. Tributariamente no calzan.

Se registra ahora para tener respuesta ante la comisión y para no perder el
tema. Queda para después porque toca la emisión, los reembolsos y las
liquidaciones, y requiere un contador.

## Archivos

- `Fase 3/Cotizapp-Preguntas-Comision.pdf` (pregunta 38; 5 páginas)
- `Proyecto/docs/negocio/PRESENTACION-NEGOCIO.md` (pregunta 19)
- `Proyecto/docs/decisiones/DECISIONES-ABIERTAS.md` (decisión 21)
- `Proyecto/docs/epicas/EPICA-KAN-88-plataforma.md` y `README.md`
- `Proyecto/docs/cambios/README.md`
