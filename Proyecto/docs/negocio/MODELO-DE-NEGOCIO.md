# Modelo de negocio de Cotizapp

**Tickets:** KAN-219 (Canvas y propuesta de valor) y KAN-204 (cómo gana dinero),
épica KAN-202 · **Decidido en:** [reunión del 2026-12-07](ACTA-REUNION-2026-12-07.md)

Responde al feedback de la evaluación de Fase 2: "explicar claramente cómo gana
dinero". El detalle de los ingresos está en
[COMO-GANA-DINERO.md](COMO-GANA-DINERO.md), y el papel de Blue Express en
[LOGISTICA-BLUE-EXPRESS.md](LOGISTICA-BLUE-EXPRESS.md).

## En una frase

Cotizapp es un **marketplace B2B de dos lados**. Las distribuidoras de
alimentos publican sus precios por caja, y los almacenes, minimarkets y kioscos
comparan y compran a varias en un solo pago. **Gana dinero cobrándole al
proveedor un 8 % + IVA de lo que vende**, más dos planes opcionales (Premium y Empresa). El
comprador no paga por usar la plataforma.

*Marketplace de dos lados:* plataforma que conecta a dos grupos de clientes
distintos (acá, proveedores y compradores). Cada lado vale más cuanto más
grande es el otro.

## Business Model Canvas

| Bloque | Cotizapp |
|---|---|
| **1. Segmentos de cliente** | **Quien paga:** distribuidoras pequeñas y medianas de alimentos de la Región Metropolitana que no tienen canal digital propio. **Quien se atrae:** almacenes de barrio, minimarkets y kioscos de la RM. En Chile hay más de 146.000 almacenes de barrio (Sercotec, citado por [Emol](https://www.emol.com/noticias/Tendencias/2026/10/29/1215577/encuentro-socios-alvi-2026.html), nov-2026). **Más adelante:** restaurantes (57.946 empresas con ventas en 2024, [CNC](https://cnc.cl/wp-content/uploads/2026/03/Evolucion-del-sector-Restaurantes-y-Alojamiento-en-Chile.pdf)). |
| **2. Propuesta de valor** | Al **comprador:** comparar y comprar a varios proveedores en un solo carro y un solo pago, y ahorrar tiempo y dinero. Al **proveedor:** un canal de venta digital sin costo fijo, clientes nuevos y cobro asegurado. Detalle en la sección siguiente. |
| **3. Canales** | **Venta directa a distribuidoras:** visitas, ferias del rubro, gremios. **Invitación:** cada proveedor trae a sus propios clientes. **Plataforma:** ecommerce web y app móvil (Android). **Difusión:** redes sociales y WhatsApp para llegar a los almacenes. |
| **4. Relación con clientes** | **Proveedores:** incorporación asistida, con aprobación y revisión de documentos desde el sitio de administración, y 6 meses sin comisión. **Compradores:** autoservicio, con alertas, calificaciones y soporte (rol `soporte`). |
| **5. Fuentes de ingreso** | **Proyección base:** comisión de 8 % + IVA sobre el subtotal de cada proveedor, y planes Premium ($29.990 + IVA al mes) y Empresa ($59.990 + IVA al mes), decididos el 11-12. **Crecimiento futuro:** publicación destacada y publicidad, margen sobre el despacho, membresía del comprador y crédito al comprador. Ver [COMO-GANA-DINERO.md](COMO-GANA-DINERO.md). |
| **6. Recursos clave** | La plataforma (backend, ecommerce, app móvil y administración). El **historial de precios y órdenes**, base de la analítica y de la predicción. El catálogo maestro normalizado. La red de proveedores y compradores. El equipo. |
| **7. Actividades clave** | Captar proveedores y activar compradores. Mantener el catálogo maestro, de modo que un mismo producto tenga un solo nombre aunque lo vendan varios proveedores. Procesar pagos y liquidar semanalmente a cada proveedor. Moderar proveedores. Desarrollar y operar la plataforma. |
| **8. Socios clave** | **Transbank** (Webpay Plus, pasarela de pago). **DigitalOcean** (servidor). **Envíame**, agregador de couriers que incluye a Blue Express (integración logística preparada). **NIC Chile** (dominio). Gremios de almaceneros (canal de llegada a los compradores). |
| **9. Estructura de costos** | **Variable:** la comisión de Webpay, que se calcula sobre el total cobrado y es el mayor costo por orden. **Fijos:** servidor, dominio, marketing, sueldos y contabilidad. Cifras en la proyección (KAN-205). |

## Propuesta de valor por lado

### Al comprador (almacén, minimarket, kiosco)

- **Compara antes de comprar.** Ve el precio, el plazo de entrega y la
  calificación de varias distribuidoras para el mismo producto. El precio va
  por caja y por unidad, para comparar formatos distintos.
- **Una compra, un pago.** Arma un carro con productos de varios proveedores y
  paga una sola vez con Webpay. Hoy tendría que llamar o escribir a cada
  distribuidora por separado.
- **Se ahorra el trámite.** Tiene respuesta asegurada, seguimiento del pedido
  e historial de compras en un solo lugar.
- **Compra en el momento correcto.** Recibe alertas de precio ("¿compro ahora
  o espero?") y reposición sugerida, gratis (ver KAN-206).
- **No paga por usarlo.** Solo paga los productos y el despacho que fija cada
  proveedor.

### Al proveedor (distribuidora)

- **Gana un canal de venta digital** sin construir ni mantener uno propio.
- **Llega a clientes que no lo conocían.** Aparece en el comparador frente a
  almacenes que hoy no lo encuentran.
- **Paga solo si vende.** No hay mensualidad obligatoria: la comisión es de
  8 % + IVA, y los primeros 6 meses no se cobra.
- **Tiene el cobro asegurado.** Cotizapp cobra al comprador y le liquida cada
  semana, así que el proveedor no tiene que perseguir pagos.
- **Sabe cómo está su precio.** Ve "cómo se compara tu precio" y recibe una
  alerta si queda sobre el umbral de la regla de los $1.000.
- **Con el plan Premium**, suma analítica avanzada, la carga de listas con
  IA sin tope y la predicción cuando exista. **Con el Empresa**, además la
  API, el inventario y varios usuarios
  ([PLANES-DEL-PROVEEDOR.md](PLANES-DEL-PROVEEDOR.md)).

## Qué recibe cada actor

Los planes del proveedor están **decididos desde el 11-12**
([PLANES-DEL-PROVEEDOR.md](PLANES-DEL-PROVEEDOR.md)). Lo que recibe el
comprador sigue siendo una propuesta armada sobre lo que el sistema ya hace.

| Función | Comprador (gratis) | Proveedor Básico (solo comisión) | Premium (+ $29.990 + IVA al mes) | Empresa (+ $59.990 + IVA al mes) |
|---|---|---|---|---|
| Catálogo, búsqueda y comparador | ✓ | ✓ (ve su posición) | ✓ | ✓ |
| Carro multiproveedor y pago único | ✓ | — | — | — |
| Historial, seguimiento y calificación de pedidos | ✓ | ✓ (sus pedidos) | ✓ | ✓ |
| Alertas de precio y reposición sugerida | ✓ | — | — | — |
| Publicar ofertas con precio por caja, stock, despacho y plazo | — | ✓ | ✓ | ✓ |
| Recibir órdenes y liquidación semanal | — | ✓ | ✓ | ✓ |
| Panel de ventas y "cómo se compara tu precio" | — | ✓ | ✓ | ✓ |
| Alerta de la regla de los $1.000 o 5 % | — | ✓ | ✓ | ✓ |
| Alertas de stock bajo y documentos por vencer | — | ✓ | ✓ | ✓ |
| Importar ofertas por Excel y calificaciones recibidas | — | ✓ | ✓ | ✓ |
| Carga de la lista de precios con IA | — | ✓ (3 al mes) | ✓ (sin tope) | ✓ (sin tope) |
| Analítica avanzada: vistas, clics, conversión, búsquedas sin resultado y demanda por comuna | — | — | ✓ | ✓ |
| Predicción de precio y de demanda (cuando exista) | — | — | ✓ | ✓ |
| API con token y webhooks de venta | — | — | — | ✓ |
| Inventario con lector de códigos | — | — | — | ✓ |
| Varios usuarios y soporte prioritario | — | — | — | ✓ |

**Criterio:** todo lo que hace que el marketplace funcione bien queda en el
plan Básico. Eso incluye la alerta de los $1.000, que pidió el profesor y
mejora los precios para todos. El Premium vende **información para decidir
mejor**, y el Empresa, **integración y tiempo**.

**Decidido el 11-12:**

- Los planes pagados se cobran desde el día 1; la gracia de 6 meses es solo
  de la comisión.
- El "acceso a un inventario" que se mencionó el 07-12 es el módulo de
  inventario del plan Empresa
  ([INCORPORACION-DE-PROVEEDORES.md](INCORPORACION-DE-PROVEEDORES.md)).

## Por qué este modelo y no otro

- **Cobra el lado que gana más.** El proveedor obtiene ventas nuevas. Al
  comprador, que es el lado difícil de atraer, no se le cobra.
- **Se parece a Mercado Libre, a menor costo.** El núcleo es el mismo:
  comisión sobre la venta y cobro centralizado. Mercado Libre Chile cobra
  8–17 % en publicación Clásica, más un cargo fijo por unidad en productos
  baratos. Comparación completa en el artifact "Mercado Libre y Cotizapp" y en
  [COMO-GANA-DINERO.md](COMO-GANA-DINERO.md#referencias).
- **Ya está construido.** La comisión por proveedor (`comision_pct`), el
  reparto de cada orden (`orden_envio.comision_monto`) y la liquidación semanal
  (`liquidacion`) existen en el sistema. Este documento explica un modelo que
  la plataforma ya ejecuta, no uno por construir.
