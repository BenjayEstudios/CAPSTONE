# Presentación: bloque de modelo de negocio

**Para:** la presentación final ante la comisión, sábado 12-12-2026 (KAN-210) ·
**En la presentación:** desde el 11-12 el negocio es la diapositiva 5, «Cómo
gana dinero» (1:00, con el gráfico de la proyección), y la propuesta de valor
va en la 4. Las cuatro diapositivas de abajo quedan como material para las
notas y las preguntas · **Base:**
[MODELO-DE-NEGOCIO.md](MODELO-DE-NEGOCIO.md),
[COMO-GANA-DINERO.md](COMO-GANA-DINERO.md),
[PREDICCION-PRECIOS-KIOSCO.md](PREDICCION-PRECIOS-KIOSCO.md)

Responde de frente al feedback que más pesó en Fase 2: "explicar claramente
cómo gana dinero".

## Diapositiva 1: Cómo gana dinero Cotizapp (≈ 60 s)

**Título:** Ganamos el 8 % de lo que vende cada proveedor; el comprador no paga.

**Figura:** el recorrido de una orden promedio, de izquierda a derecha.

```
Kiosco paga $166.455 ──► Webpay cobra ──► Cotizapp liquida cada semana
(productos + despacho)    $4.536          ├─ Proveedor recibe $151.421
                                          └─ Cotizapp: $12.634 + IVA → $8.822 neto
```

**Qué decir:**

- El comprador paga una sola vez por productos de varias distribuidoras.
- Cotizapp cobra, se queda con el 8 % + IVA del subtotal de cada proveedor y le
  liquida el resto cada semana.
- Ya funciona en el sistema: la comisión por proveedor, el reparto por orden y
  la liquidación están implementados.
- Webpay se lleva cerca del 30 % de nuestra comisión, y lo absorbemos para
  que el proveedor vea un solo cobro.

## Diapositiva 2: Por qué el proveedor acepta pagar (≈ 50 s)

**Título:** Un canal de venta digital que solo cobra cuando vende.

**Figura:** barras de comisión en una sola escala.

| Plataforma | Comisión al vendedor |
|---|---|
| Cotizapp | 8 % |
| Mercado Libre, Clásica | 8–17 % + cargo fijo por unidad |
| Faire, mayorista | 15 % |
| Uber Eats Chile | 25–29 % |

**Qué decir:**

- **Al proveedor le damos** clientes nuevos, cobro asegurado, saber cómo está
  su precio y 6 meses sin comisión para probar.
- **Al kiosco le damos** comparar, comprar a varios en un solo pago y no pagar
  por usarlo.
- Cobramos al lado que más gana, igual que Mercado Libre, pero bajo su
  comisión y sin cargo fijo por unidad, que en productos baratos de almacén
  pesa mucho.

## Diapositiva 3: Más allá de la comisión (≈ 60 s)

**Título:** La predicción hace que el kiosco compre más seguido, y eso es
comisión.

**Figura:** tres bloques.

- **Planes del proveedor** (decididos el 11-12): Básico sin mensualidad;
  Premium, $29.990 + IVA al mes, con analítica avanzada, IA sin tope y
  predicción; Empresa, $59.990 + IVA al mes, con API, inventario y varios
  usuarios.
- **Para el kiosco, gratis:** "¿compro ahora o espero?" y reposición
  sugerida.
- **Crecimiento:** publicación destacada, logística integrada (Blue Express
  vía Envíame) y crédito al comprador.

**Qué decir:**

- La predicción la paga el proveedor dentro del plan Premium.
- Al kiosco se la regalamos porque le da motivos para comprar dentro de
  Cotizapp y no saltarse la plataforma.
- **Dato de apoyo:** Mercado Libre gana el 44 % de sus ingresos fuera del
  marketplace, en pagos y crédito. Esa es nuestra ruta de crecimiento.
- **Decirlo explícitamente:** la predicción es un prototipo con métodos
  simples, porque nuestros datos son de prueba.

## Diapositiva 4: Cuándo ganamos dinero (≈ 50 s)

**Título (propuesta, KAN-205):** "Escenario base: cubrimos los costos del
mes en el mes 14 y recuperamos la inversión en el mes 25".

**Figura:** [proyeccion-de-ganancias.png](proyeccion-de-ganancias.png). Es
el resultado acumulado a 36 meses, con los tres escenarios, la inversión
máxima y el mes en que se recupera.

**Qué decir:**

- Los tres escenarios y sus supuestos principales: proveedores, kioscos,
  frecuencia y ticket.
- La inversión máxima y el mes en que se recupera.
- Los supuestos son explícitos y están en el repo.

**Cifras:** están en [PROYECCION-DE-GANANCIAS.md](PROYECCION-DE-GANANCIAS.md).

- **Escenario base:** inversión máxima de unos $18,6 M y resultado acumulado
  de +$65 M al mes 36.
- **Pesimista:** no recupera la inversión en 36 meses.
- **Optimista:** la recupera en el mes 15.

Cifras del 11-12, con los planes decididos ese día: se suma el plan Empresa
y los planes se cobran desde el mes 1.

Son **supuestos propuestos**. Si el equipo no los valida antes del sábado,
presentarlos como "escenario de trabajo", nunca como decididos. Lo que más
mueve el resultado son los sueldos: sin ellos, la inversión baja a $3,7 M.

## Banco de preguntas de la comisión

| # | Pregunta probable | Respuesta corta |
|---|---|---|
| 1 | ¿Qué pasa si el kiosco y el proveedor se arreglan por fuera? | Es el riesgo principal de un marketplace B2B y lo tenemos identificado. **Al kiosco:** descuentos por comprar dentro, un solo pago para varios proveedores, historial y reposición sugerida. **Al proveedor:** cobro asegurado, calificaciones y analítica que solo existen si la venta pasa por Cotizapp. Estudiamos además cobrar menos sobre los clientes que el propio proveedor invita, como hace Faire. |
| 2 | Si el proveedor ya tiene sus clientes, ¿por qué pagaría? | Paga solo por lo que vende, y lo que gana son clientes nuevos que hoy no lo encuentran. Los primeros 6 meses no paga nada. |
| 3 | ¿Por qué no le cobran al comprador? | Es el lado difícil de atraer y es muy sensible al precio. Si le cobramos, no llega, y sin compradores el proveedor no tiene por qué estar. |
| 4 | ¿Cómo compiten con Mercado Libre? | Mercado Libre Negocios es generalista. Nosotros nos especializamos en alimentos: carro multiproveedor con un solo pago, precio por caja comparado por unidad, y una comisión de 8 % sin cargo fijo por unidad. |
| 5 | ¿Cuánto les cuesta Webpay y quién lo paga? | Lo absorbe Cotizapp: 2,29 % + IVA del total con crédito y 1,49 % con débito (tarifa para comercios nuevos desde septiembre de 2026), o sea, alrededor del 30 % de la comisión. Por eso nuestro margen neto es de 5,6 % del subtotal. |
| 6 | ¿El 8 % incluye IVA? ¿Cómo se factura? | No: es 8 % + IVA. La comisión es un servicio afecto y Cotizapp le emite factura al proveedor por ella, no por el total de la venta. Desde 2023 toda comisión está gravada con IVA (SII, Circular 50 de 2022). |
| 7 | ¿La predicción es inteligencia artificial? | Es analítica predictiva con métodos simples y explicables: medias móviles, estacionalidad e intervalos entre compras, sobre el historial de precios y órdenes. No usamos ML porque nuestros datos son de prueba, y lo decimos. Con 3 meses de datos reales la validaríamos midiendo el error (MAPE). |
| 8 | ¿Por qué no integraron Blue Express de verdad? | Su API es privada, requiere contrato y no tiene ambiente de pruebas. Además no lleva refrigerados ni pallets. Dejamos la integración preparada sobre Envíame, un agregador que sí tiene API abierta e incluye a Blue Express, lista para conectar con credenciales. |
| 9 | ¿Por qué precio por caja? | El mayorista vende por caja. Mostramos además el precio por unidad para comparar formatos distintos. Corregimos el error que nos marcaron: antes una caja se cobraba como una unidad. |
| 10 | ¿Por qué alerta y no excluir al proveedor caro? | Excluirlo reduce la oferta justo cuando el marketplace la necesita. Le avisamos cuando queda sobre el mayor entre $1.000 y 5 % del más barato. El umbral combina fijo y relativo, porque $1.000 en un producto de $2.490 es un 40 %. |
| 11 | ¿Cuándo son rentables? | En el escenario base, el mes cubre sus costos desde el mes 14 y la inversión, unos $19 M sobre todo en sueldos, se recupera en el mes 25. En el pesimista no se recupera en 36 meses; por eso lo crítico es captar proveedores al principio. Son supuestos explícitos y están en el repo (KAN-205). |
| 12 | Si el proveedor también vende en su local, ¿cómo saben su stock? | No necesitamos todo su inventario, solo el **cupo** que nos asigna: cada venta online lo descuenta y lo del local sale del resto. **Ya funciona:** el cupo es opcional por oferta, el proveedor lo ajusta o pausa la oferta con un toque desde la app (KAN-229), y quien quiere lleva un inventario simple en el panel que iguala el cupo al stock real (KAN-230). Falta lo del contrato: un plazo para confirmar pedidos. Ver [INCORPORACION-DE-PROVEEDORES.md](INCORPORACION-DE-PROVEEDORES.md). |
| 13 | ¿Y si ya tiene un sistema de inventario? | Él se conecta a nosotros, no al revés. **Ya existen** dos niveles: un Excel exportado de su sistema para crear o actualizar ofertas, con simulación antes de aplicar (KAN-227), y una API con un token que emitimos nosotros, con aviso firmado de cada venta por webhook (KAN-228). Nunca le pedimos las claves de su sistema y del token guardamos solo el hash. Falta el archivo programado; conectores directos, solo para los ERP que usen varios proveedores. Probado con datos de prueba, sin proveedores reales todavía. |
| 14 | ¿Por qué un proveedor poco digital se cambiaría? | No tiene que cambiar nada para empezar: elige productos del catálogo maestro, la primera carga la hacemos nosotros, empieza con 10 productos y en la app tiene pocas acciones (ver sus ofertas, pausar, reanudar, cambiar precio o cupo). Para quien quiera, **ya hay** un módulo de inventario con lector de códigos USB o Bluetooth en el panel web: va en el plan Empresa, sin cobro todavía, y la cámara del celular como lector está pendiente. |
| 15 | ¿Qué pasa con la seguridad de sus datos? | Son suyos y lo dirá el contrato (por redactar): solo se usan para operar el marketplace, no se muestran a otros proveedores, en el BI van agregados y anónimos, y si se va puede exportarlos y borrarlos. Lo técnico ya se cumple en la integración: el token solo ve sus ofertas, se puede revocar y queda en la auditoría, y el aviso de venta no lleva datos personales del comprador. |
| 16 | ¿Cómo escala si crece? | Hoy es un droplet. Por etapas: agrandarlo, base administrada con réplicas, imágenes en Spaces y varias copias del backend con balanceador. El backend no guarda sesión en memoria, así que no hay que rehacerlo. Ver [ESCALADO.md](../arquitectura/ESCALADO.md). |
| 17 | ¿Qué pasa al terminar los 6 meses? | El proveedor empieza a pagar la comisión. Los planes se eligen desde el día 1 y son tres (decididos el 11-12): Básico, sin mensualidad; Premium, $29.990 + IVA al mes; y Empresa, $59.990 + IVA al mes ([PLANES-DEL-PROVEEDOR.md](PLANES-DEL-PROVEEDOR.md)). Las funciones de cada plan ya existen casi todas, pero el sistema de planes no: no hay cobro ni bloqueo por plan (KAN-243). |
| 18 | ¿Y si el proveedor vende por unidad y por caja a precios distintos? | Hoy publica el precio por caja, que es como vende el mayorista, y el sistema calcula el precio por unidad para comparar. El siguiente paso, ya registrado (**KAN-231**, después de la presentación), es permitir varias presentaciones con precio propio y descuentos por volumen, porque los mayoristas usan esa diferencia para hacer ofertas. Ver la [decisión abierta](../decisiones/DECISIONES-ABIERTAS.md#20-precios-por-presentación-y-por-volumen-kan-231). |
| 19 | ¿Cómo manejan las boletas y facturas si un comprador compra a varios proveedores? | Hoy los documentos tributarios están simulados, sin conexión con el SII. El diseño es de intermediario: cada proveedor factura su venta al RUT del comprador, Cotizapp factura su comisión al proveedor, el comprador ve un comprobante consolidado con todas sus facturas y Cotizapp las gestiona desde el admin. Se validará con un contador antes de operar (**KAN-232**, después de la presentación). Ver la [decisión abierta](../decisiones/DECISIONES-ABIERTAS.md#21-documentos-tributarios-por-proveedor-kan-232). |

## Ensayo

- **Duración:** la diapositiva 5 dura 1:00 en el guion de 20:00. Lo que no
  cabe se dice si la comisión pregunta (respuestas de abajo).
- **Quién presenta:** sin definir (ver [acta](ACTA-REUNION-2026-12-07.md)).
  La nota es individual, así que conviene que quien presente domine las
  respuestas 1, 4, 5 y 7.
- **Revisado el 2026-12-11 (tarde):** los planes quedaron decididos: Básico,
  Premium ($29.990) y Empresa ($59.990), cobrados desde el día 1. La
  proyección suma el Empresa, y el base pasa a mes 14, mes 25 y $18,6 M. Se
  actualizaron la diapositiva 3, la 4, las respuestas 11 y 17 y la 14.
- **Revisado el 2026-12-11:** la presentación pasó a 14 diapositivas y la
  proyección se presenta como «escenario de trabajo» mientras sus supuestos
  no estén validados, aclarando que la comisión se calcula sobre el
  subtotal ($157.924) y no sobre el total con despacho ($166.455). En el
  banco de `Fase 3/Cotizapp-Preguntas-Comision.pdf` cambiaron la 12 (el APK
  principal apunta a QA y el de datos simulados es respaldo), la 27 (desglose
  de las 1.354 pruebas) y se agregó la 27 b, «¿Son creíbles tantas
  pruebas?». Son técnicas, así que no se copian a esta tabla.
- **Revisado el 2026-12-10:** las respuestas 12 a 15 y 17 pasan de hoja de
  ruta a lo implementado en KAN-227 a KAN-230 (mismo ajuste que las
  preguntas 32 a 36 de `Fase 3/Cotizapp-Preguntas-Comision.pdf`).
  La 18 (precios por presentación, KAN-231) es la 37 del banco y la 19
  (documentos tributarios, KAN-232) es la 38.
- **Revisado el 2026-12-09:**
  - **IVA de la comisión:** confirmado en la Circular 50 del SII.
  - **Tarifa de Webpay:** dos fuentes secundarias recientes coinciden. Si
    alguien puede, que la mire a mano en publico.transbank.cl/tarifas, que
    no acepta consultas automáticas. Con la tarifa anterior (2,35 % y
    1,75 %), la inversión se recupera en el mes 27 en vez del 26.
