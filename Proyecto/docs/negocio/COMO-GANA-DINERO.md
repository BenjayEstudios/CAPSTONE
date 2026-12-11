# Cómo gana dinero Cotizapp

**Ticket:** KAN-204, épica KAN-202 · **Decidido en:**
[reunión del 2026-12-07](ACTA-REUNION-2026-12-07.md) · Parte del
[modelo de negocio](MODELO-DE-NEGOCIO.md)

## Resumen

Cotizapp cobra al comprador el total de la orden con Webpay, se queda con un
**8 % + IVA del subtotal de cada proveedor** y le liquida el resto cada
semana. Los proveedores que quieren más pagan además un plan: **Premium,
$29.990 + IVA al mes**, o **Empresa, $59.990 + IVA al mes** (decididos el
11-12, ver [PLANES-DEL-PROVEEDOR.md](PLANES-DEL-PROVEEDOR.md)). El comprador
no paga nada por usar la plataforma.

## Fuentes de ingreso

| Fuente | Mecánica | Quién paga | Cuánto | Cuándo se cobra | Estado |
|---|---|---|---|---|---|
| **Comisión por venta** | Se calcula sobre el subtotal de cada proveedor en cada orden (`orden_envio.comision_monto`) y se descuenta al liquidarle (`liquidacion`). Cotizapp emite una factura afecta por la comisión. | Proveedor | **8 % + IVA** del subtotal. No se cobra sobre el despacho. | En la liquidación semanal | **Base** |
| **Plan Premium** | Suscripción mensual: analítica avanzada, carga con IA sin tope y la predicción cuando exista. | Proveedor (opcional) | **$29.990 + IVA al mes** | Mensual, desde el día 1, descontada de la liquidación. Sin ventas en el período, queda como deuda para la siguiente. | **Base** |
| **Plan Empresa** | Todo el Premium, más la API con token y los webhooks, el inventario con lector, varios usuarios y soporte prioritario. | Proveedor (opcional) | **$59.990 + IVA al mes** | Igual que el Premium | **Base** (decidido el 11-12) |
| Predicción de precios | No es una fuente aparte: va **dentro del plan Premium**. El kiosco recibe sus alertas gratis. | Proveedor | Incluida en el Premium | — | Base (vía Premium) |
| Margen sobre el despacho | Integración logística vía Envíame (ver [LOGISTICA-BLUE-EXPRESS.md](LOGISTICA-BLUE-EXPRESS.md)). | — | **$0** en la proyección base | — | Futuro |
| Publicación destacada y publicidad | Más visibilidad en el comparador, con un % mayor o pago por clic, como Mercado Ads. | Proveedor | Por definir | — | Futuro |
| Membresía del comprador | Cashback y envío gratis, idea del equipo al estilo de Meli+. | Comprador | Por definir | — | Futuro |
| Crédito al comprador | Pago a 30 días con la línea de crédito, que ya existe como medio de pago. | Comprador | Por definir | — | Visión |

**Lanzamiento:** los primeros **6 meses no se cobra comisión**, para que los
proveedores se familiaricen con el sistema y se vuelva parte de su operación.

**Decidido el 11-12:** la gracia es solo de la comisión; los planes pagados se cobran desde el día 1. El Básico no tiene mensualidad e incluye la carga con IA hasta 3 lecturas al mes.

## Una orden promedio, paso a paso

Datos de la base local: ticket de $157.924 y despacho de $8.531 (datos
sintéticos de QA). La tarifa de Webpay es 2,29 % con crédito, la de comercios
nuevos desde septiembre de 2026 (ver [referencias](#referencias)).

| Paso | Monto |
|---|---|
| El comprador paga productos + despacho | **$166.455** |
| Webpay cobra 2,29 % del total + IVA | −$3.812 − $724 de IVA |
| Comisión de Cotizapp: 8 % de $157.924 | $12.634 |
| IVA de la comisión, facturado al proveedor | $2.400 |
| **El proveedor recibe** $166.455 − $12.634 − $2.400 | **$151.421** |
| Cotizapp paga al SII el IVA de la comisión menos el IVA de Webpay ($2.400 − $724) | −$1.676 |
| **Ingreso neto de Cotizapp por la orden** | **$8.822** (5,6 % del subtotal) |

**Lectura:** Webpay se lleva cerca del **30 % de la comisión**. Es el costo
variable que más pesa, y la razón por la que una orden chica deja poco margen.
Por eso a futuro se propone un cargo mínimo por orden (ver
[más abajo](#riesgos-y-cómo-se-cubren)).

*Take rate:* la parte de lo que se vende en la plataforma que se queda la
plataforma. Para Cotizapp es 8 % bruto y unos 5,6 % netos de Webpay.

## Por qué el proveedor acepta pagar la comisión

1. **Paga solo si vende.** No hay costo fijo de entrada, y los primeros 6
   meses son gratis.
2. **Es más barato que las alternativas digitales.** El 8 % queda bajo todas
   las referencias:

   | Plataforma | Comisión al vendedor |
   |---|---|
   | Mercado Libre Chile, Clásica | 8–17 %, más $700 o $1.000 por unidad en productos de hasta $19.990 |
   | Faire, mayorista | 15 % |
   | Uber Eats Chile | 25–29 % |
   | Delivery en Chile (2020) | 14–18 % |

3. **Gana clientes que no tenía.** Aparece frente a almacenes que hoy no lo
   conocen, sin pagar un vendedor en terreno.
4. **Cobra seguro y a tiempo.** Cotizapp cobra al comprador y le liquida cada
   semana, sin cobranza de su parte.
5. **Sabe cómo está su precio.** "Cómo se compara tu precio" y la alerta de los
   $1.000 le dicen cuándo está perdiendo ventas por precio.

## Referencias

Consultadas el 2026-12-07. ⚠ = fuente secundaria o con fecha antigua; hay que
confirmarla antes de citarla en la presentación.

| Referencia | Cifra | Fuente |
|---|---|---|
| Mercado Libre Chile, cargo por venta | Clásica 8–17 %, Premium 11–21 %. Cargo fijo de $700 por unidad hasta $9.990 y de $1.000 hasta $19.990. | [Página oficial de costos, copia del 30-03-2026](https://web.archive.org/web/20260330234110/https://www.mercadolibre.cl/ayuda/Costos-de-vender-un-producto_870) |
| MercadoLibre Inc. 2025 | Ingresos de US$28.893 M: 56 % comercio, 44 % fintech. Margen neto de 6,9 %. GMV de US$65.037 M. | [10-K 2025, SEC](https://www.sec.gov/Archives/edgar/data/1099590/000109959026000006/meli-20251231.htm) |
| Faire (mayorista) | 15 % sobre pedidos del marketplace; 0 % sobre clientes que trae la marca | [faire.com/how-faire-works](https://www.faire.com/how-faire-works) |
| Amazon, Grocery (EE.UU.) | 8 % hasta US$15, 15 % sobre eso | [Amazon Seller Central](https://sellercentral.amazon.com/gp/help/external/200735910) |
| Uber Eats Chile | 25–29 % según el plan | [merchants.ubereats.com/cl](https://merchants.ubereats.com/cl/es/pricing/) |
| Rappi, PedidosYa y Uber en Chile | ≈ 14–18 % + IVA ⚠ (2020) | [Diario Financiero](https://www.df.cl/reportajes/el-costo-del-delivery-aleja-al-pequeno-almacen) |
| Webpay Plus | 2,29 % crédito y 1,49 % débito, + IVA, para comercios nuevos desde el 1-sep-2026; mínimo de UF 0,003515 (crédito) y UF 0,002260 (débito) por transacción ⚠. La tarifa anterior era 2,35 % y 1,75 %. | Dos fuentes secundarias que coinciden: [digitalizame.cl](https://digitalizame.cl/comisiones-pasarelas-de-pago-chile/) (revisada el 04-11-2026) y [vendercontarjeta.cl](https://vendercontarjeta.cl/transbank/) (revisada el 06-11-2026). El tarifario oficial (publico.transbank.cl/tarifas) rechaza consultas automáticas: verificarlo a mano. |
| Flow (alternativa) | 2,89 % + IVA, abono al 3.er día hábil | [flow.cl/tarifas](https://web.flow.cl/tarifas/) |
| IVA en servicios | Desde el 1-ene-2023, el hecho gravado "servicio" es toda prestación por la que se recibe "un interés, prima, comisión o cualquiera otra forma de remuneración": la comisión de Cotizapp lleva IVA de 19 %. La única exención que tocó la reforma (art. 12 letra E N° 8) es para sociedades de profesionales y no aplica. | [SII, Circular 50/2022](https://www.sii.cl/normativa_legislacion/circulares/2022/circu50.pdf) (Ley 21.420) y [preguntas frecuentes](https://www.sii.cl/preguntas_frecuentes/impuestos_mensuales/001_130_1229.htm) |
| Obligaciones de los marketplaces | Deben exigir a sus vendedores el inicio de actividades y verificar su cumplimiento tributario (Ley 21.713) | [SII, Circular 38/2025](https://www.sii.cl/normativa_legislacion/circulares/2025/circu38.pdf) |

**IVA (revisado el 2026-12-09):**

- **Confirmado en la Circular 50 del SII:** la comisión lleva IVA.
- **Supuesto, falta que lo confirme un contador:** que el IVA que cobra
  Webpay sea crédito fiscal recuperable. No se encontró una fuente oficial
  que lo diga.

## Riesgos y cómo se cubren

| Riesgo | Cómo se cubre |
|---|---|
| **Fuga de clientes.** El comprador contacta al proveedor "por debajo" para evitar la comisión. | **Al comprador:** descuentos por comprar dentro del sistema (idea del equipo), un solo pago y un solo historial, y reposición sugerida. **Propuesta:** comisión menor o cero sobre los clientes que invita el propio proveedor, como hace Faire, para que no gane nada sacándolos. |
| **Webpay se lleva cerca del 30 % de la comisión** | **Propuesta:** cargo mínimo para órdenes chicas, cobrado por orden y no por unidad. Comparar con Flow o Mercado Pago cuando haya volumen. |
| **Competidor grande.** Mercado Libre Negocios, unidad B2B lanzada en Chile en sept-2025 con factura y precios por cantidad ([Chilevisión](https://www.chilevision.cl/noticias/tendencias/mercado-libre-abre-nueva-unidad-de-negocios-beneficiara-y-potenciara-el-comercio-mayorista/amp/)). | **Especialización:** rubro alimenticio, carro multiproveedor con un solo pago, precio por caja comparado por unidad y comisión menor, sin cargo fijo por unidad. |
| **Mercado sin medir.** No hay cifra pública del número de distribuidoras de alimentos en la RM. | La proyección usa escenarios pesimista, base y optimista con supuestos explícitos (KAN-205). |
