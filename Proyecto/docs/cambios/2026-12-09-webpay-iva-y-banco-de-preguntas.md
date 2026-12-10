# Tarifa de Webpay e IVA revisados, y banco de preguntas al día

**Fecha:** 2026-12-09 · **Épicas:** KAN-202, KAN-203 · **Tickets:** KAN-204,
KAN-205, KAN-210

## Qué cambió

**Los dos datos marcados con ⚠ en el modelo de negocio:**

- **IVA de la comisión: confirmado en fuente oficial.** La Circular 50 de
  2022 del SII (Ley 21.420) define que desde el 1-ene-2023 todo servicio
  remunerado, comisiones incluidas, lleva IVA. La única exención que tocó la
  reforma (art. 12 letra E N° 8) es para sociedades de profesionales y no
  aplica a Cotizapp. Queda como supuesto, a confirmar con un contador, que
  el IVA que cobra Webpay sea crédito fiscal recuperable: no se encontró una
  fuente oficial.
- **Tarifa de Webpay Plus: 2,29 % crédito y 1,49 % débito, + IVA.** Es la
  tarifa para comercios nuevos desde el 1-sep-2026, con mínimos de UF
  0,003515 y UF 0,002260 por transacción. El tarifario oficial
  (publico.transbank.cl/tarifas) responde 403 a consultas automáticas, así
  que la cifra sale de dos fuentes secundarias recientes que coinciden
  (digitalizame.cl, revisada el 04-11-2026, y vendercontarjeta.cl, el
  06-11-2026). Con la tarifa anterior (2,35 % y 1,75 %), el escenario base
  recupera la inversión en el mes 27 en vez del 26. Esa fila se agregó a la
  sensibilidad de la proyección.

**Banco de preguntas de la comisión**
(`Fase 3/Cotizapp-Preguntas-Comision.pdf`). Se regeneró desde su texto, con
10 respuestas al día:

| Pregunta | Cambio |
|---|---|
| 6, rentabilidad | Proyección de KAN-205 |
| 7, costos de operar | Tarifa de Webpay; QA está en DigitalOcean, no en Oracle |
| 12, web y móvil | El APK apunta a QA |
| 18, seguridad | helmet ya está |
| 19, roles | Administrador general |
| 20, Ley 19.628 | La falta de política de privacidad se dice sin marca |
| 21 y 22, BI | Metabase y su tablero |
| 27, calidad | 175 archivos y cerca de 1.200 pruebas |
| 30, feedback de Fase 2 | Lo implementado |

**Pregunta 14, stock con pago rechazado.** Se verificó en el código: el
stock se descuenta al confirmar la orden, antes de pagar
(`carro.repository.ts`), y **no se devuelve si el pago se rechaza**. La
respuesta lo dice tal cual, como mejora pendiente.

Devolverlo al primer rechazo no sirve: la orden queda en `pendiente_pago` a
propósito, para poder reintentar el pago. La corrección correcta es vencer
las órdenes impagas pasadas N horas, y necesita un estado de orden nuevo
(migración). Quedó como **KAN-226**, para después del 12-12.

Solo queda una marca `[!]`: las sesiones con usuarios piloto (pregunta 28).

**Documentos:** se actualizaron `COMO-GANA-DINERO.md` (referencias y orden
de ejemplo), `PRESENTACION-NEGOCIO.md` (respuestas 5 y 6, y lo revisado
antes del sábado), `PROYECCION-DE-GANANCIAS.md` y el motivo de la tarifa en
el Excel.

## Por qué

Las respuestas 5 y 6 del bloque de negocio y la proyección dependían de esos
dos datos. Además, el banco de preguntas tenía marcas `[!]` que ya tenían
respuesta, o que había que contestar con la verdad, como el stock.

## Archivos

- `Proyecto/docs/negocio/COMO-GANA-DINERO.md`, `PRESENTACION-NEGOCIO.md`,
  `PROYECCION-DE-GANANCIAS.md`, `PROYECCION-DE-GANANCIAS.xlsx` y
  `proyeccion_excel.py`
- `Fase 3/Cotizapp-Preguntas-Comision.pdf`
