# Liquidación anticipada y nómina de pago

Decidido el 2026-12-12, en la revisión de Samuel para la presentación.
Cambio que lo implementa:
[2026-12-12-documentos-y-liquidaciones-anticipadas.md](../cambios/2026-12-12-documentos-y-liquidaciones-anticipadas.md).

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

## El pago anticipado: lo pide el proveedor y paga una comisión

Un proveedor que necesita la plata antes del martes la pide desde su panel
(pestaña Liquidaciones, **Pedir depósito anticipado**). El panel le muestra:

- el acumulado pendiente;
- la comisión;
- el neto a recibir.

Al confirmar, Cotizapp:

- liquida **todas** sus entregas sin liquidar (de cualquier semana);
- descuenta la comisión;
- genera la nómina de esa sola liquidación;
- avisa por correo a la misma casilla.

### Comisión por tramos

Se calcula sobre el **neto acumulado pendiente**: lo que el proveedor
recibiría el martes, ya descontada la comisión de Cotizapp por venta. El
resultado se redondea al peso.

| Neto acumulado | Comisión |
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

### Reglas

- **Una solicitud abierta a la vez.** No se puede pedir otro anticipo
  mientras haya una liquidación `anticipada` en `pendiente`. Se puede pedir
  de nuevo cuando el admin la marca como pagada (409 `ANTICIPO_ABIERTO`).
- **El neto debe cubrir la comisión.** Si no la cubre, no se puede pedir
  (409 `MONTO_INSUFICIENTE`).
- **Confirmación con el monto visto.** El proveedor confirma enviando el
  neto que vio (`netoConfirmado`). Se recalcula dentro de la transacción, con
  las entregas bloqueadas; si entró otra entrega entremedio, se revierte todo
  (409 `ACUMULADO_CAMBIO`) y el proveedor ve el monto nuevo.
- **Mismo candado que la tarea semanal.** El anticipo corre como una
  ejecución manual de la tarea `liquidaciones` (queda en su historial). Si
  la tarea está corriendo, responde 409 `LIQUIDACION_EN_CURSO`, y nunca se
  liquida dos veces la misma entrega.
- **Misma lógica de liquidación.** Usa `liquidarProveedor`, la misma
  transacción de la tarea. Lo único distinto es que la liquidación queda con
  `tipo = anticipada` y `comision_anticipo`, y que
  `monto_neto = bruto − comisión − comisión de anticipo`.
- **Solo proveedores activos.** Una empresa en revisión o suspendida recibe
  403, como en el resto del panel.

## Contrato de la API

| Ruta | Quién | Qué hace |
|---|---|---|
| `GET /liquidaciones/anticipada` | Proveedor (`ver_ordenes_propias`) | Vista previa: `disponible`, `motivo`, `mensaje`, `acumulado` (`envios`, `montoBruto`, `comision`, `montoNeto`, `desde`, `hasta`), `comisionAnticipo`, `netoARecibir`, `tramo`, `tramos`, `solicitudAbierta` |
| `POST /liquidaciones/anticipada` | Proveedor | Body `{ "netoConfirmado": n }`. Responde 201 `{ liquidacion, corridaId }`. Errores 409: `SIN_PENDIENTES`, `ANTICIPO_ABIERTO`, `MONTO_INSUFICIENTE`, `ACUMULADO_CAMBIO`, `LIQUIDACION_EN_CURSO` |
| `GET /liquidaciones/corridas` | Admin (`liquidar_proveedor`) | Corridas, con su estado de correo |
| `GET /liquidaciones/corridas/:id/nomina` | Admin | El Excel (.xlsx) |
| `GET /liquidaciones?tipo=` | Admin | Filtro nuevo; cada liquidación trae `tipo`, `comisionAnticipo` y `corridaId` |

## Qué no se hizo

- **No se integra con el banco** (ni API ni SFTP): el Excel se carga a mano.
- **No hay aprobación previa del admin para el anticipo:** se ejecuta al
  confirmar y el admin lo ve en Liquidaciones (tipo Anticipada) y en el
  correo. Si hiciera falta revisión, el siguiente paso sería un estado
  "solicitada" antes de liquidar.
- **La comisión de anticipo no genera documento tributario propio.**
  Contablemente es un servicio de Cotizapp al proveedor y debería
  facturarse. Queda para cuando haya DTE real.
