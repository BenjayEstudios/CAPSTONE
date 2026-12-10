# Imagen del producto en `GET /ofertas`

**Fecha:** 2026-12-10 · **Épica:** KAN-87 (mobile) / KAN-88 (API) · **Ticket:** KAN-229

La pantalla "Mis ofertas" de la app muestra un ícono en vez de la foto del
producto, porque `GET /ofertas` no traía la imagen
([entrada de la app](2026-12-10-ofertas-del-proveedor-en-la-app.md)). La app
ya lee `producto.imagenUrl`; faltaba que el backend lo mandara.

## Qué cambió

- **`producto.imagenUrl`** en las ofertas del proveedor (`OfertaProveedorDto`).
  - Es la imagen principal del producto o, si ninguna es principal, la de
    menor `orden`. Si no tiene imágenes, viene `null`.
  - Usa el mismo criterio que `imagenUrl` del catálogo: la función
    `imagenPrincipal` pasó a su propio archivo
    (`packages/infrastructure/src/repositories/imagen-principal.ts`) y la usan
    los dos repositorios.
  - El resto de la respuesta no cambia.
- **También llega en el detalle, al crear y en el `PATCH`.** La consulta del
  repositorio es compartida, y es a propósito: la app reemplaza la oferta de su
  lista con la que devuelve el `PATCH`. Si el campo viniera solo en el
  listado, la foto desaparecería al pausar o editar una oferta.
- **La API de integración (`/integracion/v1`, KAN-228) no cambia**: arma su
  propia forma con `aOfertaIntegracion`, campo a campo.
- En `OfertaProveedorDto` el campo es opcional (`imagenUrl?: string | null`),
  como `ean`, porque es aditivo; el repositorio lo llena siempre.

## Archivos

- `packages/domain/src/dtos/oferta.dto.ts`.
- `packages/infrastructure/src/repositories/{imagen-principal,oferta.repository,catalogo.repository}.ts`.
- Tests:
  - `packages/infrastructure/test/oferta-imagen.repository.test.ts`, contra el
    seed;
  - `apps/backend/src/routes/ofertas/imagen.test.ts`.
- `apps/mobile/API_CONTRACT.md`, sección `GET /ofertas`.
