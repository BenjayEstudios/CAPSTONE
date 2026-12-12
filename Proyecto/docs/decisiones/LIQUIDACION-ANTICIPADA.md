# Liquidación anticipada y nómina de pago

Decidido el 2026-12-12, en la revisión de Samuel para la presentación.
Cambios que lo implementan:
[2026-12-12-documentos-y-liquidaciones-anticipadas.md](../cambios/2026-12-12-documentos-y-liquidaciones-anticipadas.md)
y, el mismo día, la selección de entregas con aprobación del admin:
[2026-12-12-anticipo-con-seleccion.md](../cambios/2026-12-12-anticipo-con-seleccion.md).

## El pago normal: martes, con Excel para el banco

- La tarea programada `liquidaciones` corre los **martes** a las 06:00
  (America/Santiago, `0 6 * * 2`). Es el día acordado por contrato con los
  proveedores. El día y la hora se cambian en admin-site → Tareas
  programadas.
- Liquida lo entregado la semana anterior (lunes a domingo), igual que antes,
  y además:
  - registra la **corrida** (`liquidacion_corrida`);
  - arma el **Excel de nómina de pago** con una fila por proveedor;
  - lo envía por correo a `LIQUIDACIONES_CORREO_BANCO`.
- **"Generar liquidaciones"** del admin hace lo mismo, con origen `manual`.
- **Marcar como pagada sigue siendo a mano.** No hay integración con el
  banco: el Excel se carga en el portal de pagos masivos y, cuando el banco
  confirma, el admin marca cada liquidación.
- Formato del Excel: [NOMINA-DE-PAGO.md](../desarrollo/NOMINA-DE-PAGO.md).

**Por qué el Excel no se guarda:** se arma al descargarlo, con las
liquidaciones de la corrida y los datos bancarios vigentes. Así no hay
archivos que respaldar en el droplet. Si un proveedor corrige su cuenta
después de la corrida, la próxima descarga ya sale bien.

## El pago anticipado: lo pide el proveedor, lo aprueba el admin

Un proveedor que necesita la plata antes del martes la pide desde su panel
(pestaña Liquidaciones, **Pedir depósito anticipado**, en el ecommerce o en la
app). El flujo, desde el 12-12:

1. **Elige qué entregas adelantar.** Ve la lista de sus entregas elegibles
   (folio, cliente, fecha de entrega, bruto, comisión y neto), todas marcadas
   por defecto, y los totales en vivo: monto elegido, tramo, comisión de
   anticipo y neto a recibir. Los totales los calcula el backend
   (`GET /liquidaciones/anticipada?envios=…`); web y mobile no copian la regla.
2. **Solicita.** Se crea una **solicitud pendiente**. No se liquida nada
   todavía: las entregas elegidas quedan **reservadas** para esa solicitud.
3. **El admin la revisa** (admin-site → Liquidaciones → Solicitudes de
   anticipo; llega un correo a quienes tienen `liquidar_proveedor` total y el
   menú muestra el contador):
   - **Aprobar:** se liquida en ese momento con la lógica de siempre (abajo)
     y el proveedor recibe un correo.
   - **Rechazar con motivo:** las entregas se liberan y el proveedor recibe un
     correo con el motivo.
4. **El proveedor puede cancelar** una solicitud mientras está pendiente: las
   entregas se liberan.

Lo que no eligió, o lo que se liberó, sigue para la liquidación del martes,
**sin comisión de anticipo**.

### Qué entregas son elegibles

- Del proveedor, en estado **entregado**, **sin liquidar** y **sin reservar**
  por otra solicitud pendiente.
- **Lo no entregado no se puede adelantar:** todavía puede terminar anulado o
  reembolsado, y Cotizapp estaría pagando algo que quizás devuelva.
- Si una entrega pedida no es elegible, la API responde 409
  `ENVIO_NO_ELEGIBLE` con la lista y el motivo de cada una: `NO_ENCONTRADO`
  (no existe o es de otro proveedor; no se distingue para no revelar entregas
  ajenas), `NO_ENTREGADO`, `YA_LIQUIDADO` o `RESERVADO`.

### Comisión por tramos

Se calcula sobre el **neto de las entregas elegidas en la solicitud**: lo
que el proveedor recibiría por ellas el martes, ya descontada la comisión de
Cotizapp por venta. El resultado se redondea al peso.

| Neto elegido | Comisión |
|---|---|
| Menos de $300.000 | $3.000 fijo |
| $300.000 a $1.999.999 | 1,5 %, con tope de $10.000 |
| $2.000.000 o más | 1 %, sin tope |

Casos borde, cubiertos por tests en domain:

| Neto | Comisión |
|---|---|
| 299.999 | 3.000 |
| 300.000 | 4.500 |
| 666.667 | 10.000 (el 1,5 % da 10.000,005; desde aquí rige el tope) |
| 1.999.999 | 10.000 |
| 2.000.000 | 20.000 |

**Un solo lugar:** `TRAMOS_COMISION_ANTICIPO` y `comisionAnticipo()` en
`packages/domain/src/entities/liquidacion.entity.ts`. El backend calcula
con eso, y la web y mobile muestran lo que devuelve el backend. Para cambiar
los tramos se edita esa constante (y sus tests); no hay que migrar nada.

**Ojo con el salto en $2.000.000:** con 1.999.999 la comisión es $10.000 y
con 2.000.000 es $20.000. Es la regla pedida y queda así. Si el negocio
prefiere una curva continua, basta con subir el tope del segundo tramo.

### La comisión es por solicitud

El tramo se aplica a la **suma** de lo elegido en cada solicitud. Partir un
monto en varias solicitudes chicas podría pagar menos (por ejemplo, dos
solicitudes de $1.000.000 pagan $10.000 cada una por el tope, contra $20.000
de una de $2.000.000), pero lo limita la regla de **una solicitud abierta a la
vez**: mientras haya una pendiente o una aprobada sin pagar, no se puede pedir
otra. Para partir, el proveedor tendría que esperar a que Cotizapp pague la
primera, y ahí ya pierde el sentido del anticipo. Si el negocio lo quisiera
cerrar del todo, el siguiente paso sería calcular el tramo sobre lo adelantado
en la semana.

### Reglas

- **Una solicitud abierta a la vez.** No se puede pedir mientras haya una
  solicitud `pendiente` (409 `SOLICITUD_PENDIENTE`) ni una liquidación
  `anticipada` aprobada sin pagar (409 `ANTICIPO_ABIERTO`; se puede pedir de
  nuevo cuando el admin la marca como pagada). Dos pestañas a la vez no crean
  dos: la creación bloquea la fila del proveedor.
- **El neto debe cubrir la comisión** (409 `MONTO_INSUFICIENTE`).
- **Confirmación con el monto visto, dos veces.**
  - El proveedor confirma el neto que vio (`netoConfirmado`). Se recalcula
    con las entregas bloqueadas; si cambió, nada queda (409
    `ACUMULADO_CAMBIO`) y ve el monto nuevo.
  - El admin aprueba confirmando el neto que ve. Al aprobar se vuelve a
    calcular sobre las mismas entregas; si cambió (por ejemplo, una
    corrección del envío), responde 409 `ACUMULADO_CAMBIO` con el cálculo
    nuevo en `detalle` y el admin aprueba con ese monto o rechaza.
- **Las reservadas no se liquidan el martes.** La tarea semanal y "Generar
  liquidaciones" ignoran las entregas con `solicitud_anticipo_id`. Si la
  solicitud sigue pendiente el martes, esas entregas esperan la resolución:
  aprobada, se pagan como anticipo; rechazada o cancelada, entran a la
  liquidación semanal siguiente.
- **Mismo candado que la tarea semanal, al aprobar.** La aprobación corre
  como una ejecución manual de la tarea `liquidaciones` (queda en su
  historial). Si la tarea está corriendo, responde 409
  `LIQUIDACION_EN_CURSO`, y nunca se liquida dos veces la misma entrega.
- **Misma lógica de liquidación.** Se crea la liquidación con
  `tipo = anticipada` y `comision_anticipo`, y
  `monto_neto = bruto − comisión − comisión de anticipo`; después su corrida,
  el Excel de nómina y el correo a `LIQUIDACIONES_CORREO_BANCO`.
- **Auditoría:** solicitar (`crear`), aprobar (`aprobar`), rechazar y
  cancelar (`editar`, con el estado nuevo) quedan en `auditoria_log` con
  `entidad = 'liquidacion_solicitud'`.
- **Correos** (plantillas editables en admin-site, con el diseño común):
  `solicitud_anticipo_admin` a los usuarios internos activos con
  `liquidar_proveedor` total, y `anticipo_resuelto` al email de contacto del
  proveedor al aprobar o rechazar. Si un correo falla, la acción igual queda.
- **Solo proveedores activos.** Una empresa en revisión o suspendida recibe
  403, como en el resto del panel.

## Contrato de la API

| Ruta | Quién | Qué hace |
|---|---|---|
| `GET /liquidaciones/anticipada[?envios=12,15]` | Proveedor (`ver_ordenes_propias`) | Vista previa de esa selección (sin `envios`, todas): `disponible`, `motivo` (`SOLICITUD_PENDIENTE`, `ANTICIPO_ABIERTO`, `SIN_PENDIENTES`, `MONTO_INSUFICIENTE`), `mensaje`, `acumulado` (`envios`, `montoBruto`, `comision`, `montoNeto`, `desde`, `hasta`), `comisionAnticipo`, `netoARecibir`, `tramo`, `tramos`, `solicitudAbierta`, `solicitudPendiente`, `solicitudes` (las últimas 5), `elegibles` (siempre todas) y `seleccion`. 409 `ENVIO_NO_ELEGIBLE`; 400 con `envios` mal formado |
| `POST /liquidaciones/anticipada` | Proveedor | Body `{ "envios": [12, 15], "netoConfirmado": n }` (`envios` opcional = todas las elegibles). Responde 201 `{ solicitud }`. 409: `ENVIO_NO_ELEGIBLE`, `SOLICITUD_PENDIENTE`, `ANTICIPO_ABIERTO`, `SIN_PENDIENTES`, `MONTO_INSUFICIENTE`, `ACUMULADO_CAMBIO` |
| `POST /liquidaciones/anticipada/solicitudes/:id/cancelar` | Proveedor | 200 `{ solicitud }`. 404 `SOLICITUD_NO_ENCONTRADA` (ajena o inexistente), 409 `SOLICITUD_NO_PENDIENTE` |
| `GET /liquidaciones/solicitudes?estado=&proveedorId=&desde=&hasta=&pagina=&tamano=` | Admin (`liquidar_proveedor`) | Lista paginada, más nuevas primero (`desde`/`hasta`: fecha de la solicitud, hora de Chile) |
| `GET /liquidaciones/solicitudes/:id` | Admin | El detalle, con las entregas |
| `POST /liquidaciones/solicitudes/:id/aprobar` | Admin (`liquidar_proveedor` total) | Body `{ "netoConfirmado": n }`. 200 `{ solicitud, liquidacion, corridaId }`. 409: `SOLICITUD_NO_PENDIENTE`, `ACUMULADO_CAMBIO` (con `detalle`), `ENVIO_NO_ELEGIBLE`, `MONTO_INSUFICIENTE`, `LIQUIDACION_EN_CURSO` |
| `POST /liquidaciones/solicitudes/:id/rechazar` | Admin (total) | Body `{ "motivo": "…" }` (5 a 300 caracteres). 200 `{ solicitud }`. 409 `SOLICITUD_NO_PENDIENTE` |
| `GET /admin/pendientes` | Admin | Clave nueva `anticipos`: solicitudes pendientes |
| `GET /liquidaciones/corridas` · `/corridas/:id/nomina` · `GET /liquidaciones?tipo=` | Admin | Sin cambios (ver arriba) |

Una solicitud (`SolicitudAnticipo`) trae `id`, `proveedorId`,
`proveedorNombre`, `estado` (`pendiente`, `aprobada`, `rechazada`,
`cancelada`), `cantidadEnvios`, `montoBruto`, `comision`, `comisionAnticipo`,
`montoNeto` (neto a recibir), `tramo`, `envios` (la foto de lo elegido),
`solicitadaEn`, `solicitadaPor`, `resueltaEn`, `resueltaPor`, `motivoRechazo`
y `liquidacionId`.

## Qué no se hizo

- **No se integra con el banco** (ni API ni SFTP): el Excel se carga a mano.
- **La comisión de anticipo no genera documento tributario propio.**
  Contablemente es un servicio de Cotizapp al proveedor y debería
  facturarse. Queda para cuando haya DTE real.
- **No hay vencimiento automático de solicitudes pendientes.** Si el admin no
  la resuelve, las entregas siguen reservadas; el contador del menú y el
  correo están para que no se olvide.
