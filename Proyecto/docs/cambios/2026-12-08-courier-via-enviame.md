# Courier preparado vía Envíame, con adaptador simulado

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** KAN-215 ·
**Decisión:** [LOGISTICA-BLUE-EXPRESS.md](../negocio/LOGISTICA-BLUE-EXPRESS.md)
(reunión del 2026-12-07; diapositiva 7: "courier preparado vía Envíame")

## Qué cambió

Se agregó un courier al backend con el mismo patrón que la pasarela de pago.
No hay conexión real con Blue Express: la integración queda **lista para
conectar** cuando haya contrato con Envíame.

### Puerto y adaptadores

- **`ServicioCourier`** (`packages/domain/src/services/servicio-courier.ts`):
  - `cotizar(origen, destino, bultos, pesoKg)` → `{ courier, servicio, tarifa, plazoHoras }`;
  - `crearEnvio(...)` → `{ courier, codigoSeguimiento, idExterno, etiquetaUrl }`;
  - `seguimiento(idExterno)` → `{ estado, detalle, actualizadoEn }`.

  Origen y destino son comunas con su código CUT (`comuna.codigo`), que es
  lo que Envíame pide como `place_code`.
- **`CourierSimulado`** (`infrastructure/src/courier`), el de la demo. Es
  determinista y sin estado, así que sobrevive a reinicios:
  - tarifa por tramo:

    | Tramo | Tarifa | Plazo |
    |---|---|---|
    | Misma comuna | $2.990 | 24 h |
    | Misma región | $3.990 | 48 h |
    | Otra región | $6.990 | 72 h |
    | Región extrema | $9.990 | 120 h |

    más $1.000 por bulto adicional y $150 por kg sobre 20;
  - código `SIM-<minuto de creación>-<huella de la referencia>`;
  - el seguimiento avanza con el tiempo del propio código: creado, retirado,
    en tránsito, en reparto y entregado a las 48 h.
- **`Enviame`**, el esqueleto. Las llamadas HTTP están escritas según
  docs.enviame.io (revisado hoy), pero **no se probaron contra la red**:
  - `cotizar` → `GET /api/v1/prices` con `from_place_code`, `to_place_code`,
    `weight` y `carrier=BLX`. La doc no publica la forma de la respuesta, así
    que se lee de forma defensiva;
  - `crearEnvio` → `POST /api/s2/v2/companies/{id_seller}/deliveries` con
    `shipping_order`, `shipping_destination` y `carrier`;
  - `seguimiento` → `GET /api/s2/v2/deliveries/{id}/tracking`, y
    `status.code` se mapea a los estados propios;
  - cabeceras `x-api-key` y `api-key`.

  El mapeo está documentado en el encabezado de `enviame.ts`.
- **Selección por env** (`apps/backend/src/lib/courier.ts`, `config/env.ts`,
  `server/app.ts`):
  - `COURIER_DRIVER=simulado|enviame`, default `simulado`;
  - `ENVIAME_API_KEY`: sin ella, `enviame` queda **apagado** y se usa el
    simulado, con un aviso en el log;
  - `ENVIAME_EMPRESA_ID` (obligatorio para crear envíos), `ENVIAME_ENTORNO`
    (`stage|produccion`), `ENVIAME_CARRIER` (`BLX`) y
    `COURIER_CREAR_AL_DESPACHAR` (`true`).

### Rutas

No se tocó el carro, el checkout ni las ofertas.

- **`GET /despachos/cotizar?comunaDestino&proveedorId&bultos&pesoKg`**, para
  cualquier sesión:
  - cotización **referencial** desde la bodega del proveedor (su dirección, o
    su primer punto de retiro activo);
  - sin `pesoKg` se suponen 10 kg por caja (`PESO_POR_BULTO_KG`), porque los
    productos no tienen peso.
- **`PATCH /ordenes/envios/:id/estado` a `despachado`** (modalidad despacho):
  - crea el envío en el courier con la referencia `CM-xxxx-E<envío>` y
    responde, además, `envioCourier` con el código de seguimiento;
  - es idempotente: no se crea dos veces;
  - si el courier falla, el estado igual cambia y `envioCourier` es `null`,
    con el error en el log;
  - las demás transiciones responden igual que antes.
- **`GET /ordenes/envios/:id/seguimiento`**, para el comprador dueño, el
  proveedor del envío o un admin: el código y el estado en el courier.

### Sin migración

El envío creado se guarda en `auditoria_log`:

- `entidad = orden_envio`, `accion = editar`;
- `datosDespues.operacion = "crear_envio_courier"`, con el courier, el código,
  el `idExterno` y la etiqueta.

Lo lee `DrizzleDespachoRepository`. Si se quiere una columna propia, va en
una migración aparte.

## Por qué así

- Blue Express no tiene API pública ni ambiente de pruebas, y no lleva
  refrigerados. Envíame lo agrega (carrier `BLX`) y tiene API y *stage*.
- El adaptador simulado permite mostrar el flujo completo en la demo sin
  contrato. Cambiar a Envíame es configurar variables, sin tocar código.
- El despacho sigue siendo del proveedor, con su flota, su tarifa y su
  plazo: la cotización es referencial.

## Tests

Todos sin red.

- **`infrastructure/src/courier/courier-simulado.test.ts`:** tramos,
  recargos, determinismo y avance del seguimiento.
- **`infrastructure/src/courier/enviame.test.ts`** (fetch simulado): rutas,
  cabeceras, cuerpo del envío, lectura de tarifas, error `401`, falta de
  `ENVIAME_EMPRESA_ID` y mapeo del estado.
- **`infrastructure/test/despacho.repository.test.ts`** (MySQL local): comuna
  con su código CUT, bodega del proveedor, datos del envío y el registro en
  `auditoria_log`.
- **`application/src/use-cases/despachos.use-cases.test.ts`:** cotización y
  sus errores, creación idempotente, el `PATCH` con courier (y con el courier
  caído o apagado) y los permisos del seguimiento.
- **`apps/backend/src/routes/despachos/despachos.test.ts`** y
  **`config/env.test.ts`:** las rutas con el courier simulado y la selección
  por env.

## Pendiente

- Credenciales de Envíame (*stage*) y probar las llamadas. Hay que confirmar
  la forma de la respuesta de `/prices`, el `label` y si BLX funciona en
  *stage* sin contrato con Blue.
- Elegir por proveedor si usa courier o flota propia. Hoy es global
  (`COURIER_CREAR_AL_DESPACHAR`) y necesita una columna.
- Peso real por producto; hoy se suponen 10 kg por caja.
- La app y el ecommerce todavía no muestran el seguimiento.

## Archivos

- `packages/domain/src/services/servicio-courier.ts`,
  `src/repositories/despacho.repository.ts` y `src/dtos/despacho.dto.ts`, con
  sus `index.ts`
- `packages/application/src/use-cases/despachos.use-cases.ts` y su test
- `packages/infrastructure/src/courier/` (`courier-simulado`, `enviame` y sus
  tests), `src/repositories/despacho.repository.ts` y
  `test/despacho.repository.test.ts`
- `apps/backend/src/lib/courier.ts`, `src/config/env.ts` y su test,
  `src/server/app.ts`, `src/types/fastify.d.ts`,
  `src/routes/despachos/{cotizar,index,despachos.test}.ts`,
  `src/routes/ordenes/index.ts`, `src/routes/index.ts`, `.env.example` y
  `README.md`
- `apps/mobile/API_CONTRACT.md`, `docs/arquitectura/ARQUITECTURA.md` y las
  épicas KAN-88 y KAN-86 (KAN-120)
