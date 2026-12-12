# KAN-86 — Página administradora

**Estado:** ✅ Listo (los 15 tickets finalizados en Jira) · **Responsable:**
Sebastián Ramírez · **App:** `apps/admin-site` · **Estado revisado contra el
código:** 2026-12-08 (KAN-211)

Panel interno del equipo Cotizapp: estado de la plataforma, moderación,
aprobación de proveedores, catálogo maestro, órdenes, reembolsos, usuarios y
roles, liquidaciones y auditoría.

## Lo que hay hoy

- Angular 18 (puerto 4300), una carpeta por módulo en
  `src/app/features/` (tabla en su
  [README](../../apps/admin-site/src/app/features/README.md)), con rutas
  lazy y `permisoGuard` en `app.routes.ts`. El menú del shell muestra cada
  módulo según la matriz de permisos del rol, no el nombre del rol.
- Login con segundo factor TOTP para cuentas internas
  ([2FA](../cambios/2026-11-18-2fa-totp-para-internos.md)).
- En producción en su propio subdominio
  (<https://admin.cotizapp.duckdns.org>,
  [entrada](../cambios/2026-11-18-admin-site-en-produccion.md), KAN-168 en
  KAN-88), con el
  [rediseño Laguna](../cambios/2026-11-21-integracion-rediseno-laguna-admin-site.md).
- 22 archivos de test, 156 tests en verde (Karma + Jasmine, 2026-12-08).
- Revisión del 12-12, antes de la presentación:
  - pendientes en el menú;
  - despublicar productos (una, varias, las sin imagen o una categoría
    completa) y Frutas y verduras fuera del catálogo;
  - Usuarios: Editar, Suspender y filtros verificados y arreglados;
  - filtros nuevos en los módulos;
  - Órdenes y Reembolsos rediseñados;
  - análisis descriptivo con la tecnología emergente en el Dashboard.

  Detalle en
  [despublicar y pendientes](../cambios/2026-12-12-despublicar-pendientes-y-filtros-del-admin.md),
  [órdenes y reembolsos](../cambios/2026-12-12-ordenes-y-reembolsos-admin.md)
  y [BI descriptivo](../cambios/2026-12-12-bi-descriptivo-y-tecnologia-emergente.md).
  Son 254 tests de admin-site en verde.

## Tickets

Cada fila dice dónde está en el código y el commit que lo introdujo (todos
de Sebastián, 23 y 24 de octubre de 2026), más los cambios posteriores.

| Ticket | Historia | Estado | Dónde |
|---|---|---|---|
| KAN-166 | Estructura base de la app | ✅ | `core/` (cliente API, `SessionState`, guards e interceptor con specs); commit `d5cf41f` |
| KAN-167 | Shell y navegación del panel | ✅ | `features/shell`, `core/navigation/modulos.config.ts` (menú por permiso); `d5cf41f` |
| KAN-112 | Acceso al panel de administración | ✅ | `features/login` (ingreso con segundo paso), `core/auth`; `d5cf41f`, `b2002b3`; TOTP desde el [2026-11-18](../cambios/2026-11-18-2fa-totp-para-internos.md) |
| KAN-113 | Dashboard estado de la plataforma | ✅ | `features/dashboard`; `b2002b3`. Desde el 2026-12-08 elige el dashboard por permisos, con uno de catálogo para el editor ([KAN-223](../cambios/2026-12-08-rol-admin-general-y-dashboard-del-editor.md)) y el embudo de conversión real ([KAN-220](../cambios/2026-12-08-conversion-real-en-kpis.md)) |
| KAN-114 | Cola de moderación | ✅ | `features/moderacion`; `b2002b3` |
| KAN-115 | Aprobación y suspensión de proveedores | ✅ | `features/proveedores` (revisión de documentos, aprobar y suspender); `de400fc` |
| KAN-116 | Catálogo maestro: listado | ✅ | `features/catalogo` (listado e importación masiva); `fbbee83` |
| KAN-117 | Crear y editar ficha de producto | ✅ | `features/catalogo` (ficha con galería de imágenes); `0bde4e2` |
| KAN-118 | Gestión de categorías | ✅ | `features/categorias` (árbol de dos niveles); `fbbee83` |
| KAN-119 | Órdenes de la plataforma | ✅ | `features/ordenes`; `b2002b3` |
| KAN-120 | Reembolsos | ✅ | `features/reembolsos`: búsqueda por folio, reembolso total o parcial con nota de crédito, historial y PDF (API `POST/GET /ordenes/:id/reembolsos`, `GET /reembolsos/buscar`); `b2002b3`; [caso de moderación por reembolso](../cambios/2026-11-21-correos-de-compra-y-caso-de-reembolso.md). Desde el 2026-12-08 muestra la devolución por la pasarela ([entrada](../cambios/2026-12-08-devolucion-por-webpay.md)) |
| KAN-121 | Gestión de usuarios | ✅ | `features/usuarios`; `b2002b3` |
| KAN-122 | Roles y permisos (matriz) | ✅ | `features/roles` (matriz rol × permiso editable); `952b06f` |
| KAN-123 | Liquidaciones a proveedores | ✅ | `features/liquidaciones`; `b2002b3` |
| KAN-124 | Registro de auditoría | ✅ | `features/auditoria` (diff antes/después); `952b06f` |

La API de cada pantalla está en `apps/backend/src/routes/` (mismos nombres de
módulo) y quedó en los commits `2a44311` y `d726f39` (KAN-88).

## Pendiente

**Tickets nuevos del 11-12 (Sebastián).** La épica se reabrió el 11-12 con
tickets para avanzar antes de la presentación, a partir de una revisión de los
endpoints de administración que no tenían pantalla.
Las ramas parten de `main` después del merge del PR #36 y entran por PR a
`main`. Para que algo se vea en la demo del 12-12 tiene que estar mergeado y
desplegado.

| Ticket | Historia | Prioridad | Riesgo para la demo |
|---|---|---|---|
| KAN-252 | Pantalla de Documentos tributarios para ver y buscar (`GET /documentos-tributarios` global). El resto de los documentos por proveedor es KAN-232 y no se inicia | Alta | Bajo |
| KAN-253 | Órdenes: buscar por folio o cliente (`q` aditivo en el backend) y botón "Reembolsar" | Alta | Bajo |
| KAN-254 | Dashboard: ticket promedio, clientes que compraron y proveedores con ventas | Alta | Bajo |
| KAN-255 | Exportar a CSV desde los listados | Media | Bajo |
| KAN-256 | Ficha del proveedor con sus calificaciones (`GET /proveedores/:id/calificaciones`) | Media | Bajo |
| KAN-257 | Proveedores: documentos vencidos o por vencer en el listado | Media | Bajo |
| KAN-258 | Órdenes: seguimiento del courier y cambio de estado de cada envío | Baja | Medio |

Además tiene KAN-226, KAN-242, KAN-243 y KAN-244, en
[EPICA-KAN-88](EPICA-KAN-88-plataforma.md#asignados-al-equipo-el-11-12).

Otros pendientes:

- `features/en-construccion` ya se borró (revisión del 11-12).
- No hubo entradas en [../cambios/](../cambios/README.md) por ticket de esta
  épica en octubre; la trazabilidad está en los commits de la tabla.

## Dependencias

Login (KAN-144) y usuarios/roles (KAN-151) de la API. Los roles internos del
seed son `admin_general`, `editor_catalogo` y `soporte`.

## Referencias

Mockup `Fase 2/3.Evidencias Proyecto/2. Documentos de Diseño/Mockups/Administrador.dc.html`.
