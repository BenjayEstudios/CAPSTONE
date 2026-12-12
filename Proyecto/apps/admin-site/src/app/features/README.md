# features

Features del panel de administración, cada una en su propia carpeta con sus
rutas (`<feature>.routes.ts`), componentes, servicios y tipos, cargadas con
lazy loading desde `app.routes.ts`. Las ve el equipo interno de Cotizapp; qué
secciones aparecen y qué se puede hacer lo decide la matriz de permisos del
rol (`permisoGuard` y el menú del shell), no el nombre del rol.

| Carpeta | Qué hace | Ticket |
|---|---|---|
| `login` | Ingreso con segundo paso de 2FA, ojito en la clave y enlace "¿Olvidaste tu contraseña?". `pantalla-acceso.component` es el marco Laguna (hero + tarjeta) y `acceso.css` el contenido común de la tarjeta, compartidos con `recuperar-clave` | KAN-112 |
| `recuperar-clave` | Rutas **públicas** (sin guard): `/recuperar-clave` (pide el correo, `POST /auth/recuperar`, mensaje siempre igual) y `/restablecer-clave?token=` (contraseña nueva + repetir con ojito e indicador de requisitos, `POST /auth/restablecer`; éxito → `/login?motivo=clave-actualizada`; `ENLACE_INVALIDO` → "Pedir un enlace nuevo") | Cuenta y seguridad (2026-12-12) |
| `shell` | Layout: menú lateral por permisos, cabecera, cierre de sesión | KAN-167 |
| `dashboard` | KPIs, monto transado por semana, proveedores y salud del catálogo | KAN-113 |
| `moderacion` | Cola de casos de moderación | KAN-114 |
| `proveedores` | Revisión de documentos, aprobación y suspensión. Desde KAN-259, **Ver documento** abre el archivo por blob con el token (`GET /proveedores/:id/documentos/:documentoId/archivo`; un 404 dice "Este documento no tiene archivo (dato de ejemplo)") y "Para aprobar faltan: …" explica qué documento falta y por qué (sin subir, pendiente de revisión o rechazado) mientras **Aprobar proveedor** está deshabilitado | KAN-115, KAN-259 |
| `catalogo` | Listado maestro, ficha de producto e importación masiva | KAN-116, KAN-117 |
| `categorias` | Árbol de categorías de dos niveles | KAN-118 |
| `ordenes` | Órdenes de la plataforma y sus envíos | KAN-119 |
| `reembolsos` | Reembolso total o parcial con nota de crédito | KAN-120 |
| `usuarios` | Alta, edición y suspensión de usuarios. RUT con dígito verificador (solo al crear) y teléfono chileno, con el error bajo cada campo; se envían normalizados (`12345678-5`, `+56 9 1234 5678`) | KAN-121 |
| `roles` | Matriz rol × permiso | KAN-122 |
| `liquidaciones` | Cortes semanales a proveedores | KAN-123 |
| `auditoria` | Registro de auditoría con diff antes/después | KAN-124 |
| `plantillas-correo` | Asunto y cuerpo de los correos del sistema, variables, vista previa, activar y correo de prueba | KAN-234 |
| `tareas-programadas` | Horario de los jobs (cron + zona) con vista previa, activar/pausar, ejecutar ahora e historial de ejecuciones. Escribir exige `gestionar_tareas` en total; con parcial es solo lectura | KAN-235 |

Las piezas compartidas de los formularios de cuenta están en `shared/`:

- `ui/campo-clave.component` es el ojito para mostrar u ocultar la contraseña.
- `ui/requisitos-clave.component` es el indicador en vivo de la política de contraseña.
- `validacion/validadores.ts` tiene los validadores de RUT, teléfono y contraseña. Usa las reglas de `@cotizapp/reglas-cuenta`.

Para agregar una feature nueva: carpeta con su `<feature>.routes.ts`, ruta
lazy en `app.routes.ts` con el `permisoGuard` que corresponda, y entrada en el
menú del shell.
