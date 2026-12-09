# Conversión real y KPIs de la plataforma en el dashboard del administrador

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** KAN-220

## Qué cambió

### La conversión se registra al pagarse la orden

Antes, el embudo vista → clic → conversión contaba los `click_oferta` con
`convirtio = 1`, pero el ecommerce **siempre** mandaba `convirtio: false` (al
hacer clic todavía no hay compra) y nadie lo actualizaba. En producción las
conversiones eran 0; en el seed y en QA eran valores sintéticos. Además la
ingesta (`POST /eventos`, `/eventos/lote`) es pública, así que cualquiera podía
mandar `convirtio: true`.

Ahora:

1. **La ingesta ignora el `convirtio` del cliente**: todo `click_oferta` entra
   con `convirtio = 0` (`eventos-analiticos.use-cases.ts`). El campo se sigue
   aceptando en el body por compatibilidad.
2. **El backend lo marca al aprobarse el pago.**
   `DrizzleOrdenRepository.registrarResultadoPago`, después de confirmar la
   transacción del pago aprobado, llama a `marcarConversionesDeOrden`
   (`packages/infrastructure/src/repositories/conversiones.ts`). Por cada
   oferta comprada en la orden marca `convirtio = 1` en **el último clic** de
   esa oferta que hizo **el comprador**:
   - con su `usuario_id` (el ecommerce manda el token en `/eventos/lote` si hay
     sesión), o
   - anónimo, en una sesión (`sesion_id`) en la que el comprador después tuvo
     eventos con sesión iniciada (hizo clic sin entrar y luego inició sesión);
   - entre **7 días antes de crear la orden** y el momento del pago.

   Si ese último clic ya estaba marcado por una orden anterior, no se marca
   otro. Es idempotente y un fallo al marcar no revierte el pago. Vale para
   cualquier pasarela (Webpay, PayPal, simulada), porque todas confirman por
   `registrarResultadoPago`.
3. `kpisPlataforma` y `embudoPorProducto` siguen contando `convirtio = 1`, que
   ahora son compras reales. `KpisPlataforma` suma `tasaClick` (clics/vistas) y
   `tasaVistaConversion` (conversiones/vistas); `tasaConversion` sigue siendo
   conversiones/clics.

### KPIs y búsquedas sin resultado con ruta y en el dashboard

`kpisPlataforma` y `terminosSinResultados` (KAN-143) estaban programados sin
ruta. Ahora:

- **API:** `GET /dashboard/kpis?mes=YYYY-MM` (permiso `ver_todas_ordenes`), caso
  de uso `kpisDashboard`: `ventas` (órdenes pagadas, GMV, ticket promedio,
  comisiones…), `embudo` (vistas, clics, conversiones y sus tasas, más
  `tasaVistaOrden` = órdenes pagadas / vistas para contrastar) y `busquedas`
  (total, sin resultado, tasa y los 10 términos más buscados sin resultado).
  `terminosSinResultados` también lo usa `GET /dashboard/catalogo` (KAN-223).
- **admin-site:** el dashboard del administrador tiene un panel "Embudo de
  conversión" (vistas, clics, compras tras un clic y la conversión vista →
  compra destacada, con las órdenes pagadas del mes al lado) y el panel
  "Búsquedas sin resultado". Se cargan aparte del resumen: si fallan, el resto
  del dashboard sigue.

## Por qué así

- **Lo marca el backend, no el navegador.** Solo el backend sabe que el pago
  se aprobó, y un dato que manda cualquiera por un endpoint público no sirve
  como KPI. Tampoco hizo falta tocar el carro ni el checkout del ecommerce.
- **Último clic y una marca por oferta.** Tres clics y una compra son una
  conversión; si no, la tasa sube sola con clics repetidos.
- **Ventana de 7 días.** Cubre comparar y volver a comprar después, sin
  atribuirle a un clic una compra de semanas más tarde. También acota las
  particiones mensuales de `evento_analitico` que se leen (verificado con
  `EXPLAIN` en `test/conversiones.test.ts`).
- **Se muestran también las órdenes pagadas.** Una compra sin clic registrado
  (desde la app, otra pestaña o un navegador que bloquea el evento) no se
  inventa como conversión; ver las dos cifras juntas permite validar el
  embudo.

Decisión registrada en
[DECISIONES-CERRADAS.md](../decisiones/DECISIONES-CERRADAS.md#la-conversión-la-marca-el-backend-al-pagarse-la-orden-kan-220).

## Archivos

- `packages/infrastructure/src/repositories/conversiones.ts` (nuevo), `orden.repository.ts` (llamada al aprobar), `analitica.repository.ts` (tasas del embudo)
- `packages/infrastructure/test/conversiones.test.ts` (nuevo), `analitica.repository.test.ts`
- `packages/application/src/use-cases/eventos-analiticos.use-cases.ts`, `dashboard.use-cases.ts` (`kpisDashboard`) y sus tests
- `packages/domain/src/entities/analitica.entity.ts`, `dtos/evento-analitico.dto.ts` (comentario)
- `apps/backend/src/routes/dashboard/kpis.ts` (nuevo), `index.ts`, `dashboard.test.ts`
- `apps/admin-site/src/app/features/dashboard/` (panel de embudo, servicio, `dashboard.component.spec.ts`), `core/models/dashboard.models.ts`
- `apps/ecommerce/src/app/core/analitica/analitica.service.ts` (comentario)
- `apps/backend/README.md`, `docs/arquitectura/MODELO-DE-DATOS.md`, `docs/decisiones/DECISIONES-CERRADAS.md`

## Pendiente

- El seed (`db:seed`) y los datos de QA (`datos-qa/generar.ts`) insertan los
  eventos directo en la tabla con `convirtio` sintético, así que en la demo
  local y en QA las conversiones del seed siguen siendo inventadas; las
  compras nuevas que se paguen sí quedan marcadas de verdad. El job
  `job:datos-de-prueba` manda `convirtio` por la API, que ahora se ignora.
- Las conversiones se fechan por el clic y las órdenes por su creación: en el
  borde de un mes una compra puede caer en el mes siguiente al de su clic.
