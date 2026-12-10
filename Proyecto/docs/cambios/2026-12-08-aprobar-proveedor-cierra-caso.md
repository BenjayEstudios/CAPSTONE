# Aprobar un proveedor cierra su caso de moderación de alta

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** KAN-217

## Qué cambió

- `POST /proveedores/:id/aprobar` ahora, después de dejar la organización
  `activa`, busca el caso de moderación `alta_proveedor` **abierto** de esa
  organización y lo resuelve.
- El cierre usa el mismo caso de uso que `POST /moderacion/casos/:id/resolver`
  (`resolverCasoModeracion`):
  - estado `resuelto` y `resuelto_en`;
  - nota fija `NOTA_CIERRE_ALTA` ("Proveedor aprobado desde su ficha: caso
    cerrado automaticamente.");
  - fila de `auditoria_log` con `operacion: "resolver_caso"` a nombre del
    administrador que aprobó.
- La respuesta de la ruta no cambia.

## Por qué

El caso se abre al registrarse el proveedor (KAN-100/KAN-155). El
administrador lo aprueba desde la ficha del proveedor en el admin-site, que
no pasa por la cola de moderación, así que el caso quedaba abierto para
siempre.

## Decisiones

- **Mejor esfuerzo:** la aprobación ya quedó guardada cuando se cierra el
  caso. Si cerrar falla, se registra en el log y la respuesta sigue siendo la
  de la aprobación (igual que al abrir el caso en el registro).
- Solo se toca un caso `alta_proveedor` abierto de la misma organización. Si
  no hay, se aprueba igual (proveedores antiguos, o reactivar uno
  suspendido).
- **Rechazar y suspender no cambian:** el caso queda abierto para que el
  administrador lo cierre a mano desde la cola con su motivo.
- `aprobarProveedor` recibe `moderacionRepository` como dependencia
  **opcional**: sin ella se comporta como antes.

## Archivos

- `packages/application/src/use-cases/cambiar-estado-proveedor.use-case.ts`
- `packages/application/src/use-cases/proveedor.use-cases.test.ts` (6 tests
  nuevos)
- `apps/backend/src/routes/proveedores/approve.ts`
- `apps/backend/src/routes/proveedores/proveedores.test.ts` (test de ruta)
