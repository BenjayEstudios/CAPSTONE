# Documentos del proveedor más claros, nómina de pago en Excel y depósito anticipado

- **Fecha:** 2026-12-12, día de la presentación.
- **Épica:** KAN-88. Sigue a KAN-259 (proveedor en revisión), KAN-235 (tareas
  programadas) y KAN-152 (liquidaciones).
- **Ticket:** sin clave propia todavía.
- **Origen:** revisión de Samuel con capturas:
  - `hd-07`: documentos del proveedor;
  - `hd-10`: error tras el rechazo y el botón "Aprobar proveedor";
  - `hd-12` y `hd-13`: liquidaciones.

## Qué cambió

### 1. Inicio de actividades reemplaza a la carpeta tributaria

- Los documentos exigidos ahora son **Inicio de actividades** (SII),
  **Resolución sanitaria** y **Certificado de vigencia**.
- El catálogo vive en domain (`CATALOGO_DOCUMENTOS_PROVEEDOR`), con el nombre
  de cada documento, qué es, dónde se obtiene y si vence.
  `GET /proveedor/documentos` devuelve esos textos, así que web y mobile no
  los copian.
- **Migración de datos:** las filas `carpeta_tributaria` pasan a
  `inicio_actividades` y conservan su revisión. El motivo y la alternativa
  (volver a pedirlos) están en
  [DECISIONES-CERRADAS](../decisiones/DECISIONES-CERRADAS.md#inicio-de-actividades-reemplaza-a-la-carpeta-tributaria-2026-12-12).
  **No se aplicó en QA.**
- Se actualizaron el seed, el ecommerce (pestaña Documentos, banner,
  "Vende en Cotizapp") y el admin.
- El job `vigencia-documentos` no cambió: no depende del tipo de documento.
- El error `REQUISITOS_INCOMPLETOS` ahora nombra los documentos que faltan
  ("Inicio de actividades, Certificado de vigencia") en vez de sus claves.

### 2. Bug: "No pudimos cargar tu panel" tras rechazar (hd-10)

**Cómo se reprodujo en local:**

1. Se registró un proveedor, subió sus tres documentos y el admin rechazó
   uno. La empresa siguió `en_revision`: eso estaba bien.
2. Luego el admin pulsó **Rechazar** en "Acciones sobre el proveedor". Ese
   botón deja la organización `suspendida`.

**Causa:**

- `/auth/me` responde 200 con `organizacion.estado = "suspendida"`.
- El ecommerce solo restringía el panel con `en_revision`. Con la empresa
  suspendida mostraba el panel completo.
- `requirePermiso` responde 403 `PROVEEDOR_SUSPENDIDO` a todo, así que el
  dashboard caía en "No pudimos cargar tu panel".

**Arreglo (ecommerce):**

- Con la empresa suspendida, el panel muestra solo el aviso "Cuenta
  suspendida", con qué hacer y un botón para revisar el estado.
- No muestra pestañas ni carga el dashboard ni otras pantallas. El guard
  devuelve cualquier ruta hija a `/proveedor`.
- Los specs del panel y del guard reproducen el caso.

**Además, en el admin:** el botón quedó como "Rechazar solicitud", en una
zona aparte, con la advertencia de que suspende la empresa. Para pedir
correcciones basta con rechazar el documento.

### 3. Aprobación y rechazo por documento

**En el admin (ficha del proveedor):**

- Checklist de los tres documentos. Cada uno muestra su estado, su
  vencimiento y el botón para verlo o descargarlo.
- Aprobar o Rechazar se hace en la misma tarjeta; el rechazo pide motivo.
- Las versiones anteriores quedan plegadas.

**En el panel del proveedor:**

- Ve el estado de **cada** documento:
  - aprobado ✓;
  - rechazado, con el motivo y el botón **Volver a subir**;
  - en revisión;
  - sin subir.
- Mientras haya documentos pendientes, la pestaña se refresca cada 30 s y al
  volver a ella.
- El banner de "Cuenta en revisión" se rediseñó con el progreso "X de 3
  aprobados".

**Correo:** cada aprobación o rechazo envía al proveedor (email de contacto)
la plantilla nueva `revision_documento_proveedor`. Usa el diseño compartido,
con el bloque del motivo y el botón **Ver mis documentos**. Si el correo
falla, la revisión igual queda.

### 4. Botón "Aprobar proveedor"

- Es un bloque propio, habilitado solo con los tres documentos aprobados.
- Si falta algo, lo explica con nombre y estado. Ejemplo: "Para aprobar
  falta: Inicio de actividades (rechazado), Certificado de vigencia
  (pendiente de revisión)".
- "Rechazar solicitud" y "Suspender" quedaron separados, como acciones
  secundarias.

### 5. Liquidaciones: Excel de nómina programado

**Qué hace la tarea `liquidaciones`** (martes 06:00 por defecto, editable en
Tareas programadas), y también "Generar liquidaciones" del admin:

- genera las liquidaciones de la semana, como siempre;
- registra la corrida en la tabla nueva `liquidacion_corrida`;
- arma el Excel de nómina: una fila por proveedor con RUT, razón social,
  código y nombre del banco, tipo y número de cuenta, monto neto, glosa e id
  de la liquidación;
- lo envía adjunto a la variable nueva `LIQUIDACIONES_CORREO_BANCO` (hasta 5
  casillas; vacía = no envía).

**Datos bancarios:** el perfil del proveedor ya tenía banco y número de
cuenta. Se agregó el **tipo de cuenta** (`organizacion.tipo_cuenta_bancaria`)
y el banco pasó a elegirse de una lista con su código.

**Proveedores sin datos completos:** van a una hoja aparte, "Sin datos
bancarios", y el correo lo avisa.

**En el admin:** Liquidaciones tiene la sección "Nóminas de pago", con el
Excel de cada corrida para descargar.

"Marcar como pagada" sigue siendo a mano. El formato está en
[NOMINA-DE-PAGO.md](../desarrollo/NOMINA-DE-PAGO.md).

### 6. Depósito anticipado

**Qué ve el proveedor:** en su pestaña Liquidaciones, el botón **Pedir
depósito anticipado** muestra:

- el acumulado pendiente;
- la comisión y su tramo;
- el neto a recibir.

Después pide confirmación.

**Qué pasa al confirmar:**

- Se liquidan ya todas sus entregas sin liquidar, con la misma transacción
  de la tarea (`liquidarProveedor`) y bajo su mismo candado.
- Se guarda la comisión de anticipo en la liquidación (`tipo = anticipada`).
- Se genera su Excel y se avisa por correo.

**Límites:**

- Una solicitud abierta (sin pagar) a la vez.
- La comisión va por tramos y está definida en un solo lugar
  (`TRAMOS_COMISION_ANTICIPO` en domain):

  | Neto acumulado | Comisión |
  |---|---|
  | Menos de $300.000 | $3.000 |
  | $300.000 a $1.999.999 | 1,5 % con tope de $10.000 |
  | $2.000.000 o más | 1 % |

**En el admin:** Liquidaciones muestra el tipo (Semanal o Anticipada) y la
comisión de anticipo.

La regla completa está en
[LIQUIDACION-ANTICIPADA.md](../decisiones/LIQUIDACION-ANTICIPADA.md).

## Por qué así

- **Candado del anticipo:** usa el de la tarea `liquidaciones`
  (`candadoDeTarea` en application), así una entrega nunca se liquida dos
  veces. El anticipo queda en el historial de la tarea como ejecución
  manual.
- **Confirmación con monto:** el proveedor confirma enviando el neto que vio.
  Si cambió entremedio, la transacción se revierte con 409
  `ACUMULADO_CAMBIO`.
- **El Excel no se guarda:** se arma al descargar, sin archivos que respaldar
  en el droplet. Los adjuntos se agregaron al puerto de correo
  (`CorreoSaliente.adjuntos`) y pasan intactos por plantillas y
  redirección.
- **Contrato con mobile:** se entregó al agente mobile en el scratchpad
  (`contratos/documentos-liquidaciones.md`) y quedó escrito en
  LIQUIDACION-ANTICIPADA.md.

## Cambios de API

| Ruta | Cambio |
|---|---|
| `GET /proveedor/documentos` | Agrega `descripcion`, `dondeObtener` y `revision` por ítem, y `resumen` |
| `POST /proveedor/documentos?tipo=` | `inicio_actividades`; `carpeta_tributaria` responde 400 |
| `PATCH /proveedores/:id/documentos/:documentoId/revision` | Ahora envía el correo al proveedor |
| `GET /proveedores/:id` | Agrega `tipoCuentaBancaria` |
| `GET` y `PATCH /proveedor/perfil` | Agregan `tipoCuentaBancaria` |
| `GET /liquidaciones`, `/liquidaciones/mias` y `/:id` | Agregan `tipo`, `comisionAnticipo` y `corridaId`; filtro `?tipo=` |
| `POST /liquidaciones/generar` | Agrega `corrida`, `correo` y `errorCorrida` |
| `GET /liquidaciones/corridas` (nueva) | Lista las corridas |
| `GET /liquidaciones/corridas/:id/nomina` (nueva) | Descarga el Excel |
| `GET` y `POST /liquidaciones/anticipada` (nuevas) | Vista previa y confirmación del depósito anticipado |

CORS expone `Content-Disposition`, para que el admin lea el nombre del Excel.

## Migración

`0009_docs_y_liquidaciones_anticipadas.sql`, local. En la integración se
regenera una sola `0009` con los cambios de todos los agentes, y hay que
conservar el SQL escrito a mano.

**Lo que genera Drizzle:**

- crea la tabla `liquidacion_corrida`;
- `organizacion` gana `tipo_cuenta_bancaria`;
- `liquidacion` gana `tipo`, `comision_anticipo` y `corrida_id`, con su FK y
  el índice `(proveedor_id, tipo, estado)`.

**Escrito a mano:**

- los tres pasos del enum de `proveedor_documento.tipo`;
- la nueva descripción de la tarea `liquidaciones`.

Se actualizaron `DataBase/init/`, `dbDiagram.sql` y
[MODELO-DE-DATOS.md](../arquitectura/MODELO-DE-DATOS.md#documentos-del-proveedor-y-nómina-de-pago-2026-12-12).

## Para Infraestructura

- **En QA:** definir `LIQUIDACIONES_CORREO_BANCO` en el `.env` del droplet.
  El paso por el compose de producción ya está.
- **Script de secretos:** `infra/deploy/cargar-secretos.sh` no conoce esta
  variable; agregarla a su lista si se carga por ahí.
- **Migración en QA:** aplicarla con el OK de Samuel.

## Archivos

**Domain** (`packages/domain/src/`):

- `entities/`: `proveedor-documento`, `banco` (nuevo), `liquidacion` (+ test),
  `organizacion`, `tarea-programada`, `index`;
- `dtos/`: `proveedor`, `liquidacion`, `plantilla-correo` (+ test);
- `repositories/`: `liquidacion`, `proveedor`;
- `services/`: `servicio-correo`, `generador-nomina-pago` (nuevo);
- `index.ts`.

**Application** (`packages/application/src/use-cases/`):

- `documentos-proveedor`, `revisar-documento-proveedor`,
  `cambiar-estado-proveedor`, `obtener-proveedor`, `perfil-proveedor`;
- `liquidaciones`, `nomina-pago` (nuevo), `tareas-programadas`;
- `correos`, `correo-bloques`, `plantillas-correo`, `index`;
- tests nuevos y actualizados.

**Infrastructure** (`packages/infrastructure/`):

- schemas: `proveedor-documento`, `organizacion`, `liquidacion` y
  `liquidacion-corrida` (nuevo), con el `index`;
- repositorios: `liquidacion` y `proveedor`;
- correo: `correo-consola` y `correo-smtp` (+ tests);
- seed;
- migración `0009` con su snapshot y journal;
- `test/liquidacion-corrida.repository.test.ts`.

**Backend** (`apps/backend/`):

- `src/config/env.ts`, `src/server/app.ts`, `src/types/fastify.d.ts`;
- `src/lib/nomina-pago.ts` (nuevo) y `src/lib/tareas-programadas.ts`;
- `src/jobs/correr-tarea.ts`;
- rutas: `liquidaciones/index.ts` (+ test nuevo) y
  `proveedores/review-document.ts`;
- tests actualizados, `.env.example` y `README.md`.

**Base de datos:** `DataBase/dbDiagram.sql` y `DataBase/init/`.

**Infra:** `docker-compose.prod.yml` y `.env.example`.

**Web:** ecommerce (panel del proveedor: marco, guards, Documentos,
Liquidaciones, Perfil, `vender`) y admin-site (Proveedores, Liquidaciones).
La lista exacta está en el informe del agente.

**Docs:**

- esta entrada;
- `decisiones/LIQUIDACION-ANTICIPADA.md` (nuevo), `DECISIONES-CERRADAS.md`;
- `desarrollo/NOMINA-DE-PAGO.md` (nuevo), `TAREAS-PROGRAMADAS.md`,
  `CUENTAS-DE-PRUEBA.md`;
- `arquitectura/MODELO-DE-DATOS.md`;
- los índices y `CLAUDE.md`.
