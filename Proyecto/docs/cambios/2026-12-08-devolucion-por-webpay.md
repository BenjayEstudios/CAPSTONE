# Devolución del dinero por Webpay al reembolsar

**Fecha:** 2026-12-08 · **Épica:** KAN-88 (y el admin-site, KAN-86) ·
**Tickets:** KAN-148, KAN-120

## Antes

- `crearReembolso` ya tenía el punto de extensión `devolverDinero`.
- PayPal lo usaba desde el 2026-11-21
  ([entrada](2026-11-21-calificaciones-recibidas-devolucion-paypal-y-datos-de-prueba.md)):
  la ruta de reembolsos lo arma con `PasarelaPago.devolver` cuando la
  pasarela activa lo implementa.
- `WebpayPlus` no implementaba `devolver`, así que con Webpay quedaba
  `devolucionPasarela = "no_integrada"`.
- El resultado de la devolución solo salía en la respuesta: no se guardaba,
  y el admin-site no lo mostraba.

## Qué cambió

### Webpay devuelve

- **`WebpayPlus.devolver`** llama a
  `POST /rswebpaytransaction/api/webpay/v1.2/transactions/{token}/refunds`
  con `{ amount }`. Usa la misma ruta base, versión 1.2, cabeceras
  `Tbk-Api-Key-Id` / `Tbk-Api-Key-Secret` y manejo de errores que `iniciar`
  y `confirmar`.
  - `REVERSED` (reversa) y `NULLIFIED` con `response_code` 0 (anulación) son
    una devolución exitosa.
  - Un error HTTP de Transbank (ej. `422` por monto inválido), una anulación
    con otro `response_code` o un tipo desconocido lanzan.
- **El puerto** `PasarelaPago.devolver` ahora devuelve
  `DevolucionPasarela { referencia, tipo }`:
  - Webpay: el `authorization_code` de la anulación (una reversa no trae) y
    el `type`;
  - PayPal: el id del refund y su estado;
  - `PasarelaSimulada`: aprueba sus propios tokens (`SIM-DEV-…`), para
    demos y e2e;
  - `PasarelaEnMemoria`: aprueba por defecto y deja configurar un fallo, para
    los tests.

### El resultado se guarda

- No hay tabla de reembolsos, así que se guarda igual que el reembolso: una
  fila de `auditoria_log` con `entidad = orden`, `accion = editar` y
  `datosDespues.operacion = "devolucion_pasarela"`.
- Esa fila lleva `notaCreditoId`, `monto`, `resultado` (`ok` o `error`),
  `pasarela`, `referenciaPasarela` (el token de la orden),
  `referenciaDevolucion`, `tipo` y `error`.
- Se escribe con el método nuevo
  `DocumentoTributarioRepository.registrarDevolucion`.
- `listarReembolsos` trae la última devolución de cada nota de crédito. En la
  API sale como `items[].devolucion`:
  `{ resultado: "ok" | "error" | "no_integrada", pasarela, referencia, tipo, error, creadoEn }`.
  `no_integrada` significa que no se intentó.
- `devolucionPasarela` sigue en la respuesta de `POST /ordenes/:id/reembolsos`
  para no romper a nadie.

### Consistencia

Se mantiene el orden que documenta el caso de uso:

1. Una transacción registra la nota de crédito, el estado de la orden y la
   auditoría del reembolso.
2. **Después** se llama a la pasarela.
3. Si la pasarela falla, el reembolso queda tal cual: la nota no se revierte
   y la orden no queda a medias. La devolución se guarda como `error` con el
   motivo, para hacerla a mano, y se escribe en el log.
4. Si guardar el resultado falla, la respuesta sale igual y se registra en el
   log.

### Admin-site

- Antes no mostraba `devolucionPasarela`.
- Ahora el historial de reembolsos tiene la columna **Devolución**:
  - "Devuelto por la pasarela (ref. …)";
  - "Falló: <motivo>. Devolver a mano";
  - "No integrada: devolver el dinero a mano".
- El aviso al registrar un reembolso también dice el resultado.
- La lógica vive en `textoDevolucion` (`reembolsos.util.ts`).

## Tests

Ninguno llama a Transbank.

- **`src/pagos/webpay-plus.test.ts`** (nuevo, fetch simulado):
  - ruta, método, cabeceras y cuerpo;
  - `NULLIFIED` y `REVERSED`;
  - `422`, anulación no aprobada y tipo desconocido;
  - escape del token.
- **`paypal.test.ts`:** la devolución ahora retorna la referencia del refund.
- **`test/pasarela-simulada.test.ts`:** la devolución de un token propio y de
  uno ajeno.
- **`test/devolucion-reembolso.repository.test.ts`** (nuevo, MySQL local):
  `registrarDevolucion` y la última devolución por nota en
  `listarReembolsos`.
- **`documentos-reembolsos.use-cases.test.ts`:**
  - `ok` con sus referencias, después de confirmar;
  - `error` sin tocar la nota ni el estado;
  - un fallo al guardar el resultado;
  - `no_integrada` sin pasarela.
- **`routes/reembolsos/devolucion.test.ts`** (nuevo): la ruta con la pasarela
  activa, `ok` y `error` (sigue respondiendo `201`).
- **Admin-site:** `textoDevolucion` en `reembolsos.service.spec.ts`.

## Pendiente

- Probar la devolución contra el ambiente de integración de Transbank, con
  una transacción real de prueba.
- No hay botón de "reintentar devolución": un `error` se resuelve a mano en
  la pasarela.

## Archivos

- `packages/domain/src/services/pasarela-pago.ts` (`DevolucionPasarela`) y
  `src/repositories/documento-tributario.repository.ts`
  (`DevolucionRegistrada`, `registrarDevolucion`)
- `packages/application/src/use-cases/reembolsos.use-cases.ts` y
  `documentos-reembolsos.use-cases.test.ts`
- `packages/infrastructure/src/pagos/{webpay-plus,webpay-plus.test,paypal,paypal.test,pasarela-simulada,pasarela-memoria}.ts`,
  `src/repositories/documento-tributario.repository.ts`,
  `test/pasarela-simulada.test.ts` y `test/devolucion-reembolso.repository.test.ts`
- `apps/backend/src/routes/reembolsos/{index,devolucion.test}.ts` y
  `apps/backend/README.md`
- `apps/admin-site/src/app/core/models/reembolsos.models.ts` y
  `src/app/features/reembolsos/{reembolsos.util.ts,reembolsos.component.ts,reembolsos.component.html,reembolsos.component.css,reembolsos.service.spec.ts}`
- `docs/arquitectura/ARQUITECTURA.md`, `CLAUDE.md` y la épica KAN-88
