# features

Features del panel de administración, cada una en su propia carpeta con sus
rutas (`<feature>.routes.ts`), componentes, servicios y tipos, cargadas con
lazy loading desde `app.routes.ts`. Las ve el equipo interno de Cotizapp; qué
secciones aparecen y qué se puede hacer lo decide la matriz de permisos del
rol (`permisoGuard` y el menú del shell), no el nombre del rol.

| Carpeta | Qué hace | Ticket |
|---|---|---|
| `login` | Ingreso con segundo paso de 2FA | KAN-112 |
| `shell` | Layout: menú lateral por permisos, cabecera, cierre de sesión. Desde 2026-12-12, badge con los pendientes de cada módulo (`GET /admin/pendientes` vía `core/navigation/pendientes.service.ts`, al entrar, al navegar y cada 60 s) | KAN-167 |
| `dashboard` | Análisis descriptivo "¿qué ha sucedido?" (7/30/90 días o mes, contra el período anterior, con frases interpretativas y gráficos accesibles), tarjeta de tecnología emergente (lectura de listas con IA), y debajo el detalle del mes: KPIs, monto por semana, tráfico, conversión, proveedores y salud del catálogo | KAN-113, KAN-236 |
| `moderacion` | Cola de casos de moderación; filtros tipo, estado, asignado y búsqueda en el detalle o por número (`?q=`) | KAN-114 |
| `proveedores` | Revisión de documentos, aprobación y suspensión. Desde KAN-259, **Ver documento** abre el archivo por blob con el token (`GET /proveedores/:id/documentos/:documentoId/archivo`; un 404 dice "Este documento no tiene archivo (dato de ejemplo)") y "Para aprobar faltan: …" explica qué documento falta y por qué (sin subir, pendiente de revisión o rechazado) mientras **Aprobar proveedor** está deshabilitado | KAN-115, KAN-259 |
| `catalogo` | Listado maestro, ficha de producto e importación masiva. Desde 2026-12-12: Despublicar/Publicar por fila, selección múltiple, "Despublicar los que no tienen imagen" y "la categoría completa" (con motivo, `POST /productos/publicacion`) y filtro "Sin imagen" | KAN-116, KAN-117 |
| `categorias` | Árbol de categorías de dos niveles; búsqueda y filtro por estado en el cliente y "Ver productos" | KAN-118 |
| `ordenes` | Órdenes de la plataforma con filtros en la URL (búsqueda por folio/cliente/RUT, estado, medio de pago, comuna, fechas y "Con problema"; GET /admin/ordenes) y detalle por secciones: cliente, entrega, pago, montos, documentos tributarios y envíos por proveedor. `app-chip-estado` (chip-estado.component.ts) + `TONO_ESTADO` dan el mismo color a cada estado en todo el panel | KAN-119 |
| `reembolsos` | Listado de reembolsos emitidos (notas de crédito, GET /reembolsos) con resumen, filtros en la URL (devolución, tipo, fechas, búsqueda) y panel de la orden (?folio=) con saldo, emisión total o parcial con nota de crédito e historial | KAN-120 |
| `usuarios` | Alta, edición y suspensión de usuarios (con confirmación y aviso de lo hecho; el formulario se lleva a la vista al editar) | KAN-121 |
| `roles` | Matriz rol × permiso | KAN-122 |
| `liquidaciones` | Cortes semanales a proveedores | KAN-123 |
| `auditoria` | Registro de auditoría con diff antes/después; filtros entidad (nombre legible), ID del registro, acción, usuario y fechas | KAN-124 |
| `plantillas-correo` | Asunto y cuerpo de los correos del sistema, variables, vista previa, activar y correo de prueba; búsqueda y filtro por estado en la lista | KAN-234 |
| `tareas-programadas` | Horario de los jobs (cron + zona) con vista previa, activar/pausar, ejecutar ahora e historial de ejecuciones (filtrable por tarea y resultado). Escribir exige `gestionar_tareas` en total; con parcial es solo lectura | KAN-235 |

Para agregar una feature nueva: carpeta con su `<feature>.routes.ts`, ruta
lazy en `app.routes.ts` con el `permisoGuard` que corresponda, y entrada en el
menú del shell.
