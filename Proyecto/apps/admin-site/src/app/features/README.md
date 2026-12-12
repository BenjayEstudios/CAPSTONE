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
| `shell` | Layout: menú lateral por permisos, cabecera, cierre de sesión. Desde 2026-12-12, badge con los pendientes de cada módulo (`GET /admin/pendientes` vía `core/navigation/pendientes.service.ts`, al entrar, al navegar y cada 60 s) | KAN-167 |
| `dashboard` | Análisis descriptivo "¿qué ha sucedido?" (7/30/90 días o mes, contra el período anterior, con frases interpretativas y gráficos accesibles), tarjeta de tecnología emergente (lectura de listas con IA), y debajo el detalle del mes: KPIs, monto por semana, tráfico, conversión, proveedores y salud del catálogo | KAN-113, KAN-236 |
| `moderacion` | Cola de casos de moderación; filtros tipo, estado, asignado y búsqueda en el detalle o por número (`?q=`) | KAN-114 |
| `proveedores` | Revisión de documentos, aprobación y suspensión. La ficha (reordenada el 2026-12-12) tiene cuatro bloques: **datos de la empresa** con la cuenta de depósito (banco, tipo de cuenta y número); **Documentos requeridos**, un checklist de tres tarjetas (Inicio de actividades, Resolución sanitaria, Certificado de vigencia; el tipo `inicio_actividades` reemplazó a `carpeta_tributaria`) con estado (Aprobado ✓, Rechazado con su motivo, Pendiente de revisión, Sin subir), vencimiento, **Ver / descargar** (blob con el token, `GET /proveedores/:id/documentos/:documentoId/archivo`; un 404 dice "Este documento no tiene archivo (dato de ejemplo)"), Aprobar y Rechazar en la tarjeta (motivo obligatorio, máx. 240) y las versiones anteriores plegadas; tras revisar recarga y avisa "Le avisamos al proveedor por correo"; **Aprobar proveedor**, habilitado solo con los tres aprobados y, si no, "Para aprobar falta: …" con el motivo de cada uno; y **Otras acciones** (Rechazar solicitud, solo en revisión y deja la empresa suspendida; Suspender), aparte como zona de cuidado. Los tipos y nombres de documentos y los tipos de cuenta se leen de `packages/domain` en `core/models/proveedores.models.ts` con los alias `@cotizapp/documentos-proveedor` y `@cotizapp/bancos` de `tsconfig.json` (integración del 12-12; antes eran copias locales) | KAN-115, KAN-259 |
| `catalogo` | Listado maestro, ficha de producto e importación masiva. Desde 2026-12-12: Despublicar/Publicar por fila, selección múltiple, "Despublicar los que no tienen imagen" y "la categoría completa" (con motivo, `POST /productos/publicacion`) y filtro "Sin imagen" | KAN-116, KAN-117 |
| `categorias` | Árbol de categorías de dos niveles; búsqueda y filtro por estado en el cliente y "Ver productos" | KAN-118 |
| `ordenes` | Órdenes de la plataforma con filtros en la URL (búsqueda por folio/cliente/RUT, estado, medio de pago, comuna, fechas y "Con problema"; GET /admin/ordenes) y detalle por secciones: cliente, entrega, pago, montos, documentos tributarios y envíos por proveedor. `app-chip-estado` (chip-estado.component.ts) + `TONO_ESTADO` dan el mismo color a cada estado en todo el panel | KAN-119 |
| `reembolsos` | Listado de reembolsos emitidos (notas de crédito, GET /reembolsos) con resumen, filtros en la URL (devolución, tipo, fechas, búsqueda) y panel de la orden (?folio=) con saldo, emisión total o parcial con nota de crédito e historial | KAN-120 |
| `usuarios` | Alta, edición y suspensión de usuarios (con confirmación y aviso de lo hecho; el formulario se lleva a la vista al editar). RUT con dígito verificador (solo al crear) y teléfono chileno, con el error bajo cada campo; se envían normalizados (`12345678-5`, `+56 9 1234 5678`) | KAN-121 |
| `roles` | Matriz rol × permiso | KAN-122 |
| `liquidaciones` | Cortes semanales y depósitos anticipados a proveedores. Desde el 2026-12-12 la tabla y el detalle muestran el **tipo** (Semanal o Anticipada, filtro `?tipo=`) y la **comisión de anticipo** (neto = bruto − comisión − comisión anticipo). Debajo, **Nóminas de pago** (`GET /liquidaciones/corridas`): N°, tipo, origen (Tarea programada, Manual, Proveedor), periodo, cantidad, total neto, estado del correo con el Excel y **Descargar Excel** (`GET /liquidaciones/corridas/:id/nomina`, blob con el nombre de `Content-Disposition` o `nomina-pago-<id>.xlsx`). Tras **Generar liquidaciones**, si la respuesta trae `corrida`, ofrece bajar su Excel. Pestaña **Solicitudes de anticipo** (`/liquidaciones/solicitudes`, contrato v2 del 2026-12-12): lista con filtros en la URL, detalle con envíos y totales, **Aprobar** (con `netoConfirmado`; maneja `ACUMULADO_CAMBIO` y `LIQUIDACION_EN_CURSO`) y **Rechazar** con motivo de 5 a 300 caracteres, solo con `liquidar_proveedor` total | KAN-123 |
| `auditoria` | Registro de auditoría con diff antes/después; filtros entidad (nombre legible), ID del registro, acción, usuario y fechas | KAN-124 |
| `plantillas-correo` | Asunto y cuerpo de los correos del sistema, variables, vista previa, activar y correo de prueba; búsqueda y filtro por estado en la lista | KAN-234 |
| `tareas-programadas` | Horario de los jobs (cron + zona) con vista previa, activar/pausar, ejecutar ahora e historial de ejecuciones (filtrable por tarea y resultado). Escribir exige `gestionar_tareas` en total; con parcial es solo lectura | KAN-235 |

Las piezas compartidas de los formularios de cuenta están en `shared/`:

- `ui/campo-clave.component` es el ojito para mostrar u ocultar la contraseña.
- `ui/requisitos-clave.component` es el indicador en vivo de la política de contraseña.
- `validacion/validadores.ts` tiene los validadores de RUT, teléfono y contraseña. Usa las reglas de `@cotizapp/reglas-cuenta`.

Para agregar una feature nueva: carpeta con su `<feature>.routes.ts`, ruta
lazy en `app.routes.ts` con el `permisoGuard` que corresponda, y entrada en el
menú del shell.
