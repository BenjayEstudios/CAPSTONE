# Correcciones de la API pedidas por mobile: orden de `/ordenes`, nombre del proveedor y `/auth/me`

**Fecha:** 2026-12-08 · **Épica:** KAN-88 (pedidos de KAN-87) · **Ticket:** —

Pendientes que dejó la [prueba de mobile contra QA](2026-11-21-mobile-prueba-con-la-api-productiva.md),
anotados en `apps/mobile/API_CONTRACT.md` ("Notas para backend").

## Qué cambió

1. **`GET /ordenes` ordena por fecha.**
   - `DrizzleOrdenRepository.listar` ordena por `orden.creada_en desc` y, para
     desempatar, `orden.id desc`. Antes era solo `id desc`.
   - El listado del proveedor usa la misma consulta (con el join a
     `orden_envio`), así que también cambia.
   - `GET /proveedor/ventas` (`ventasDeProveedor`) es otra consulta y no se
     tocó: sigue por `id`.
2. **`proveedorNombre` es el nombre de fantasía.**
   - En los envíos de `GET /ordenes` y `GET /ordenes/:id` ahora es
     `COALESCE(organizacion.nombre_fantasia, organizacion.razon_social)`, igual
     que en el catálogo.
   - Antes era siempre la razón social.
   - Afecta todo lo que pasa por `completar()`: ecommerce, admin-site, mobile
     y el correo de compra.
3. **`GET /auth/me` trae la organización.**
   - Responde el mismo `usuario` que `POST /auth/login`
     (`UsuarioSesionConOrgDto`): los campos de siempre más
     `organizacion: { id, nombre, tipo }`.
   - Es aditivo. `obtenerSesionUsuario` reutiliza `aSesionConOrganizacion`
     del login.

## Por qué

- En "Mis pedidos" de la app, una orden del 6 de octubre quedaba debajo de
  una del 31 de agosto: el `id` no sigue la fecha en los datos de QA.
- El mismo proveedor aparecía con dos nombres distintos entre el catálogo y
  los pedidos.
- Sin `organizacion` en `/auth/me`, la app depende de lo que guardó en el
  teléfono al hacer login.

## Archivos

- `packages/infrastructure/src/repositories/orden.repository.ts`
- `packages/infrastructure/test/orden.repository.test.ts` (nuevo, integración
  contra la MySQL local)
- `packages/application/src/use-cases/obtener-sesion-usuario.use-case.ts`
- `packages/application/src/use-cases/login-admin.use-case.test.ts`
- `apps/backend/src/routes/auth/mfa.test.ts`
- `apps/mobile/API_CONTRACT.md` (secciones `GET /auth/me` y `GET /ordenes`;
  ✅ en las notas para backend)
- `apps/mobile/lib/features/auth/data/sesion_json.dart` (solo el comentario)
