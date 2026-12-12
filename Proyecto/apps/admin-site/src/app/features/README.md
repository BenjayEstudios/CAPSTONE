# features

Features del panel de administración, cada una en su propia carpeta con sus
rutas (`<feature>.routes.ts`), componentes, servicios y tipos, cargadas con
lazy loading desde `app.routes.ts`. Las ve el equipo interno de Cotizapp; qué
secciones aparecen y qué se puede hacer lo decide la matriz de permisos del
rol (`permisoGuard` y el menú del shell), no el nombre del rol.

| Carpeta | Qué hace | Ticket |
|---|---|---|
| `login` | Ingreso con segundo paso de 2FA | KAN-112 |
| `shell` | Layout: menú lateral por permisos, cabecera, cierre de sesión | KAN-167 |
| `dashboard` | KPIs, monto transado por semana, proveedores y salud del catálogo | KAN-113 |
| `moderacion` | Cola de casos de moderación | KAN-114 |
| `proveedores` | Revisión de documentos, aprobación y suspensión. La ficha (reordenada el 2026-12-12) tiene cuatro bloques: **datos de la empresa** con la cuenta de depósito (banco, tipo de cuenta y número); **Documentos requeridos**, un checklist de tres tarjetas (Inicio de actividades, Resolución sanitaria, Certificado de vigencia; el tipo `inicio_actividades` reemplazó a `carpeta_tributaria`) con estado (Aprobado ✓, Rechazado con su motivo, Pendiente de revisión, Sin subir), vencimiento, **Ver / descargar** (blob con el token, `GET /proveedores/:id/documentos/:documentoId/archivo`; un 404 dice "Este documento no tiene archivo (dato de ejemplo)"), Aprobar y Rechazar en la tarjeta (motivo obligatorio, máx. 240) y las versiones anteriores plegadas; tras revisar recarga y avisa "Le avisamos al proveedor por correo"; **Aprobar proveedor**, habilitado solo con los tres aprobados y, si no, "Para aprobar falta: …" con el motivo de cada uno; y **Otras acciones** (Rechazar solicitud, solo en revisión y deja la empresa suspendida; Suspender), aparte como zona de cuidado. Los nombres de documentos y tipos de cuenta son copias locales de `@cotizapp/domain` en `core/models/proveedores.models.ts` (el admin-site no importa el paquete: el build de nginx no lo compila) | KAN-115, KAN-259 |
| `catalogo` | Listado maestro, ficha de producto e importación masiva | KAN-116, KAN-117 |
| `categorias` | Árbol de categorías de dos niveles | KAN-118 |
| `ordenes` | Órdenes de la plataforma y sus envíos | KAN-119 |
| `reembolsos` | Reembolso total o parcial con nota de crédito | KAN-120 |
| `usuarios` | Alta, edición y suspensión de usuarios | KAN-121 |
| `roles` | Matriz rol × permiso | KAN-122 |
| `liquidaciones` | Cortes semanales y depósitos anticipados a proveedores. Desde el 2026-12-12 la tabla y el detalle muestran el **tipo** (Semanal o Anticipada, filtro `?tipo=`) y la **comisión de anticipo** (neto = bruto − comisión − comisión anticipo). Debajo, **Nóminas de pago** (`GET /liquidaciones/corridas`): N°, tipo, origen (Tarea programada, Manual, Proveedor), periodo, cantidad, total neto, estado del correo con el Excel y **Descargar Excel** (`GET /liquidaciones/corridas/:id/nomina`, blob con el nombre de `Content-Disposition` o `nomina-pago-<id>.xlsx`). Tras **Generar liquidaciones**, si la respuesta trae `corrida`, ofrece bajar su Excel | KAN-123 |
| `auditoria` | Registro de auditoría con diff antes/después | KAN-124 |
| `plantillas-correo` | Asunto y cuerpo de los correos del sistema, variables, vista previa, activar y correo de prueba | KAN-234 |
| `tareas-programadas` | Horario de los jobs (cron + zona) con vista previa, activar/pausar, ejecutar ahora e historial de ejecuciones. Escribir exige `gestionar_tareas` en total; con parcial es solo lectura | KAN-235 |

Para agregar una feature nueva: carpeta con su `<feature>.routes.ts`, ruta
lazy en `app.routes.ts` con el `permisoGuard` que corresponda, y entrada en el
menú del shell.
