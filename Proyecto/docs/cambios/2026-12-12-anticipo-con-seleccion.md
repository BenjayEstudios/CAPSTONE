# Depósito anticipado: el proveedor elige qué entregas adelantar y el admin aprueba

- **Fecha:** 2026-12-12, día de la presentación.
- **Épica:** KAN-88. Sigue a
  [2026-12-12-documentos-y-liquidaciones-anticipadas.md](2026-12-12-documentos-y-liquidaciones-anticipadas.md).
- **Ticket:** sin clave propia (cambio aprobado por Samuel en la revisión del
  12-12, en dos partes: selección de entregas y, después, aprobación del
  admin).
- **Migración:** `0011_anticipo_solicitudes.sql`.

## Qué cambió

Antes, **Pedir depósito anticipado** liquidaba al instante **todas** las
entregas pendientes del proveedor. Ahora:

1. **El proveedor elige.** La pestaña Liquidaciones (ecommerce y app) muestra
   sus entregas elegibles con casillas, todas marcadas por defecto, con
   "marcar/desmarcar todo" y totales en vivo: monto elegido, tramo, comisión
   de anticipo y neto a recibir. Los totales los calcula el backend
   (`GET /liquidaciones/anticipada?envios=…`, con espera de 250–350 ms y
   descarte de respuestas viejas); web y mobile no copian la regla de tramos.
2. **Solicita.** El POST crea una **solicitud pendiente** (tabla nueva
   `liquidacion_solicitud`) y **reserva** las entregas
   (`orden_envio.solicitud_anticipo_id`). No liquida nada. Llega un correo a
   los usuarios internos con `liquidar_proveedor` total.
3. **El admin resuelve** en admin-site → Liquidaciones → pestaña
   **Solicitudes de anticipo** (filtros por estado, proveedor y fecha en la
   URL; detalle con las entregas y los montos; badge en el menú):
   - **Aprobar:** recalcula sobre las mismas entregas y liquida con la misma
     lógica de antes (candado de la tarea, liquidación `anticipada`, corrida,
     Excel de nómina y correo al banco). Si el monto cambió, responde 409
     `ACUMULADO_CAMBIO` con el cálculo nuevo y el admin aprueba con ese monto
     o rechaza. La solicitud queda con los montos liquidados.
   - **Rechazar** con motivo obligatorio: libera las entregas.
   - En ambos casos el proveedor recibe un correo.
4. **El proveedor ve el estado** al entrar a su pestaña (pendiente con
   **Cancelar solicitud**, y el historial: Aprobada, Rechazada con motivo,
   Cancelada).

Lo no elegido, o lo liberado, sigue para la liquidación del martes sin
comisión de anticipo. Regla completa en
[LIQUIDACION-ANTICIPADA.md](../decisiones/LIQUIDACION-ANTICIPADA.md).

**Cambio de comportamiento de las liquidaciones (dicho explícitamente):** el
depósito anticipado ya no se liquida al pedirlo, sino al aprobarlo el admin;
y la tarea semanal (y "Generar liquidaciones") ya no toma las entregas
reservadas por una solicitud pendiente. El checkout y los pagos no cambian.

## Por qué así

- **Elegibles = entregado, sin liquidar y sin reservar.** Lo no entregado
  todavía puede anularse o reembolsarse.
- **Reserva en la fila de la entrega** (y no en una tabla aparte): la tarea
  semanal ya bloquea `orden_envio` con `FOR UPDATE`, así que al leer la
  reserva en la misma fila nunca hay carrera entre el martes y una solicitud.
- **Foto en JSON** (`liquidacion_solicitud.envios`): el admin y el proveedor
  ven qué se pidió aunque la solicitud se rechace y las entregas se liberen.
- **Una solicitud abierta a la vez** (pendiente o aprobada sin pagar), con la
  fila del proveedor bloqueada al crearla. La comisión es por solicitud; este
  límite evita partir montos para pagar un tramo menor.
- **Sin migrar el enum de `auditoria_log.accion`:** solicitar = `crear`,
  aprobar = `aprobar`, rechazar y cancelar = `editar` con el estado nuevo.
- **Plantillas nuevas en el catálogo** (`solicitud_anticipo_admin`,
  `anticipo_resuelto`), así el seed las carga y el admin las puede editar; sin
  fila, se envía el contenido por defecto con el diseño común.

## Cambios de API

| Ruta | Cambio | Ejemplo |
|---|---|---|
| `GET /liquidaciones/anticipada` | Acepta `?envios=1,2,3`. Agrega `elegibles` (envío, folio, cliente, fecha de entrega, bruto, comisión, neto), `seleccion`, `solicitudPendiente`, `solicitudes` y el motivo `SOLICITUD_PENDIENTE`. 409 `ENVIO_NO_ELEGIBLE` con `detalle.envios[{envioId, motivo}]` (`NO_ENCONTRADO`, `NO_ENTREGADO`, `YA_LIQUIDADO`, `RESERVADO`) | `GET /liquidaciones/anticipada?envios=11,15` → `{ "acumulado": { "envios": 2, "montoNeto": 131254, … }, "comisionAnticipo": 3000, "netoARecibir": 128254, "seleccion": [11, 15], "elegibles": [ … 4 ], … }` |
| `POST /liquidaciones/anticipada` | Body `{ envios?, netoConfirmado }` (sin `envios` = todas). Responde **201 `{ solicitud }`** (antes `{ liquidacion, corridaId }`). Ya no responde `LIQUIDACION_EN_CURSO`; suma `SOLICITUD_PENDIENTE` y `ENVIO_NO_ELEGIBLE` | `{ "envios": [11, 15], "netoConfirmado": 128254 }` → `201 { "solicitud": { "id": 6, "estado": "pendiente", "montoNeto": 128254, … } }` |
| `POST /liquidaciones/anticipada/solicitudes/:id/cancelar` (nueva) | El proveedor cancela su pendiente | `200 { "solicitud": { "estado": "cancelada", … } }` |
| `GET /liquidaciones/solicitudes` (nueva) | Admin: `?estado=&proveedorId=&desde=&hasta=&pagina=&tamano=` | `?estado=pendiente` → `{ items, pagina, tamano, total, totalPaginas }` |
| `GET /liquidaciones/solicitudes/:id` (nueva) | Admin: detalle | — |
| `POST /liquidaciones/solicitudes/:id/aprobar` (nueva) | Admin (total): `{ netoConfirmado }` → `200 { solicitud, liquidacion, corridaId }`; 409 `ACUMULADO_CAMBIO` con `detalle` | `{ "netoConfirmado": 127254 }` → `{ "liquidacion": { "id": 21, "tipo": "anticipada", "montoNeto": 127254 }, "corridaId": 3, … }` |
| `POST /liquidaciones/solicitudes/:id/rechazar` (nueva) | Admin (total): `{ motivo }` de 5 a 300 caracteres | `200 { "solicitud": { "estado": "rechazada", "motivoRechazo": "…" } }` |
| `GET /admin/pendientes` | Clave nueva `anticipos` | `{ "liquidaciones": 3, "anticipos": 1, … }` |

El contrato de la app está en `apps/mobile/API_CONTRACT.md`. La app tolera el
backend anterior (sin `elegibles` ni `solicitud`): vuelve al flujo de antes.

## Migración `0011_anticipo_solicitudes.sql`

Generada con `db:generate`, sin SQL a mano:

- tabla `liquidacion_solicitud` (PK `id`; FKs a `organizacion`, `usuario`
  ×2 y `liquidacion`; índices `(proveedor_id, estado)` y
  `(estado, solicitada_en)`);
- `orden_envio.solicitud_anticipo_id` (FK e índice).

Se regeneró `DataBase/init/` (`generar-schema-init.sh --probar`: 12
migraciones aplicadas, 0 pendientes) y se actualizaron `dbDiagram.sql` y
[MODELO-DE-DATOS.md](../arquitectura/MODELO-DE-DATOS.md#solicitudes-de-depósito-anticipado-2026-12-12).
**No se aplicó en QA ni en Aiven.**

## También en este cambio

`apps/backend/src/jobs/datos-de-prueba.ts` (dos errores previos):

- filtraba las comunas con `regionCodigo === "RM"`, pero la API devuelve
  `"13"`: ahora acepta los dos;
- registraba un proveedor con `rut(76543210)`, que choca con el RUT de Los
  Andes del seed (`76543210-3`): ahora usa `76543221` y `76432118`.

Se comprobó que `pnpm job:datos-de-prueba` corre completo contra una base
local recién sembrada.

## Archivos

- **Domain:** `entities/liquidacion.entity.ts` (`EnvioElegibleAnticipo`,
  `MOTIVOS_ENVIO_NO_ELEGIBLE`, `SolicitudAnticipo`, estados),
  `entities/orden-envio.entity.ts`, `dtos/liquidacion.dto.ts` (+ test nuevo),
  `dtos/plantilla-correo.dto.ts` (+ test), `repositories/liquidacion.repository.ts`,
  `repositories/pendientes.repository.ts`.
- **Application:** `use-cases/anticipos.use-cases.ts` (nuevo, + test nuevo),
  `liquidaciones.use-cases.ts` (sale el anticipo), `correos.ts`,
  `correo-bloques.ts`, `pendientes.use-case.ts`, `index.ts`, y tests de
  liquidaciones, plantillas y pendientes.
- **Infrastructure:** schema `liquidacion-solicitud.schema.ts` (nuevo),
  `orden-envio.schema.ts`, `index.ts`; repositorios `liquidacion` y
  `pendientes`; migración `0011` con su snapshot y journal; tests
  `liquidacion-corrida` y `pendientes`.
- **Backend:** `routes/liquidaciones/index.ts` y su test, `routes/pendientes`
  (+ test), test de plantillas, `jobs/datos-de-prueba.ts`, `README.md`.
- **Base de datos:** `DataBase/dbDiagram.sql`, `DataBase/init/`.
- **Ecommerce:** `core/proveedor/panel-proveedor.service.ts`,
  `features/proveedor/liquidaciones.component.{ts,html,css}` y su spec,
  `README.md`.
- **Admin-site:** `features/liquidaciones/` (pestañas, `solicitudes-anticipo`
  nuevo con su spec, servicio, util, rutas), `core/models/liquidaciones.models.ts`,
  `core/navigation/modulos.config.ts`, `features/shell/` (badge), READMEs.
- **Mobile:** `features/liquidaciones/{domain,data,presentation}`, fakes,
  tests (`test/features/liquidaciones/` nuevo), `API_CONTRACT.md`, READMEs.
- **Docs:** esta entrada, `decisiones/LIQUIDACION-ANTICIPADA.md` y su índice,
  `arquitectura/MODELO-DE-DATOS.md`, `desarrollo/NOMINA-DE-PAGO.md`,
  `CLAUDE.md`.
