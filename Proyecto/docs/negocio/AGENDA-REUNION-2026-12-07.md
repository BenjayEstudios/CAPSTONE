# Agenda — reunión de modelo de negocio (2026-12-07)

**Épica:** KAN-202 · **Duración:** 55 min

La pauta con las opciones que se pusieron sobre la mesa para cada tema, y los
datos con que se partió. Lo que se decidió y por qué está en el
[acta](ACTA-REUNION-2026-12-07.md). Se dejan aquí las opciones descartadas
para que se vea qué se evaluó.

## Datos de partida (para no discutir de memoria)

| Dato | Valor | Fuente |
|---|---|---|
| Comisión configurada por proveedor | 7,5 % a 9 % | `organizacion.comision_pct`, seed |
| Take rate efectivo (comisión / monto vendido) | 8,22 % | base local, 21 envíos (datos sintéticos) |
| Ticket promedio por orden (sin despacho) | $157.924 | base local, 11 órdenes (sintéticas) |
| Proveedores por orden | 1,91 | base local |
| Despacho promedio por orden | $8.531 | base local |
| Quién paga la comisión hoy | el proveedor, descontada en `liquidacion` | código |
| Servidor | droplet US$6/mes | infra |

*La base local tiene 11 órdenes; QA tiene 53. Son datos de prueba: sirven para
ordenar la conversación, no como evidencia de mercado.*


## Agenda

### 1. Contexto y regla del juego (3 min)

Leer el feedback del profesor. Regla: todo número que decidamos queda escrito
como **supuesto** con su motivo, o como **dato** con su fuente.

### 2. Segmentos de cliente (5 min)

**Comprador** (quién compra en Cotizapp):

- **A.** Almacenes, minimarkets y kioscos: muchas órdenes chicas y
  frecuentes, con mucha sensibilidad al precio.
- **B.** Restaurantes, cafeterías y emprendimientos gastronómicos: ticket más
  alto y perecibles recurrentes.
- **C.** Ambos, con foco de lanzamiento en uno de los dos.

**Proveedor:** distribuidoras pequeñas y medianas sin canal digital propio. ¿Se
dejan fuera las grandes al inicio?

**Geografía de lanzamiento:** ¿solo la Región Metropolitana o también otras
regiones? El seed ya es casi todo de la RM.

### 3. Fuentes de ingreso y cuánto (12 min)

Elegir cuáles entran en la **proyección base** y cuáles quedan como
"crecimiento futuro":

| # | Fuente | Opciones de precio | Ya existe en el sistema |
|---|---|---|---|
| 1 | Comisión por venta (al proveedor) | 5 % · **7,5–9 % (hoy)** · 10–12 %; ¿única o por categoría? | Sí |
| 2 | Plan premium para proveedores (analítica, predicción, alertas) | $14.990 · $29.990 · $49.990 al mes + IVA | Parcial: la analítica existe |
| 3 | Productos destacados o publicidad en el comparador | Tarifa fija semanal, o pago por clic | No |
| 4 | Cargo por servicio al comprador | $0 · monto fijo por orden · % | No |
| 5 | Margen sobre el despacho (ver punto 5) | 0 % · 5–10 % · monto fijo por envío | No |
| 6 | Financiamiento o línea de crédito al comprador | Fuera del alcance; solo como visión | El medio de pago `linea_credito` existe |

Preguntas que hay que cerrar:

- ¿La comisión es igual para todos o baja con el volumen? Por ejemplo, la
  comisión de lanzamiento y los primeros meses sin comisión para los
  proveedores pioneros.
- ¿Cuántos meses de gracia o de descuento se dan para atraer proveedores?

### 4. Quién paga qué (6 min)

| Concepto | Opción A | Opción B |
|---|---|---|
| Comisión de la pasarela (Webpay) sobre el total cobrado | **Cotizapp la absorbe** de su comisión, con un mensaje simple: "una sola comisión, todo incluido" | Se descuenta al proveedor aparte |
| IVA de la comisión | "8 % + IVA": la comisión es un servicio afecto y se factura al proveedor | "8 % IVA incluido" |
| Despacho | Lo cobra el proveedor según su tarifa, como hoy | Cotizapp cobra el despacho con Blue Express |
| Uso de la plataforma por el comprador | Gratis | Cargo por servicio (punto 3, fuente 4) |

### 5. Rol de Blue Express (5 min)

- **A.** Solo integración logística: el proveedor sin flota propia cotiza y
  crea el envío desde su panel y paga la tarifa de Blue Express tal cual.
  Suma valor, pero no ingresos.
- **B.** Integración más un margen: Cotizapp negocia una tarifa por volumen y
  cobra un margen sobre el despacho.
- **C.** Solo para no perecibles y envíos a regiones. Los refrigerados siguen
  con la flota del proveedor.

- **D. Integración preparada:** un adaptador de courier en el backend con
  implementación simulada, armada sobre la API del agregador Envíame, que
  tiene ambiente de pruebas, modo marketplace y a Blue Express como carrier
  "BLX". Se conecta a Blue cuando haya contrato.

Lo que se averiguó el 2026-12-07 (detalle y fuentes en `MODELO-DE-NEGOCIO.md`):

- **API privada.** Blue Express no tiene portal público ni sandbox. Las
  credenciales las entrega Blue con contrato de empresa
  ([blue.cl/businesses](https://www.blue.cl/en/businesses/), [plugin
  WooCommerce](https://wordpress.org/plugins/bluex-for-woocommerce/)).
- **Sin refrigerados.** Sus términos dicen que "no tiene un programa especial
  para perecibles ni refrigerados", y el servicio express llega hasta 120 kg
  ([blue.cl](https://www.blue.cl/?p=7026)).
- **Es de Copec** desde 2022 ([DF](https://df.cl/empresas/industria/copec-concreta-la-compra-de-blue-express-y-revela-el-monto-que-pago-por)).
- **Envíame** sí tiene una API pública documentada, con ambiente stage,
  cotización, etiquetas, tracking y webhooks ([docs.enviame.io](https://docs.enviame.io/en/docs/v2)).

### 6. "Predicción de precios por kiosco" (8 min)

¿Qué significa para nosotros? Opciones:

- **A. Para el comprador (kiosco):** "¿compro ahora o espero?". Se predice el
  precio de los productos que compra seguido y se le manda una alerta de
  compra. ¿Gratis, para retener al comprador, o en un plan "Kiosco Pro"?
- **B. Para el proveedor:** cuál es el precio competitivo y cuánta demanda
  habrá por comuna y por tipo de comprador ("los kioscos de Maipú compran X a
  $Y"). Va en el plan premium (fuente 2).
- **C. Reposición sugerida para el kiosco:** cuándo se le acaba un producto y
  cuánto va a gastar. Se monetiza de forma indirecta: más órdenes y más
  comisión.

Restricción: en la decisión abierta 14 se descartó el ML predictivo porque los
datos son sintéticos. Hay que decidir si se presenta como **prototipo con un
modelo simple** (promedio móvil más estacionalidad sobre
`oferta_precio_historial` y las órdenes), declarando que se validaría con datos
reales.

### 7. Regla de los $1.000 (4 min)

El profesor dijo: "revisar si un producto está $1.000 más caro que el más
barato".

- **A. Alerta al proveedor**, recomendada: aviso en el panel y en mobile ("tu
  precio está $X sobre el más barato"). No reduce la oferta y se apoya en "cómo
  se compara tu precio", que ya existe.
- **B. Criterio de descarte:** la oferta deja de mostrarse en el comparador.
- **C. Alerta más ranking:** la oferta se sigue mostrando, pero más abajo.

Subdecisión: ¿umbral fijo de $1.000, umbral relativo (por ejemplo, 5 %) o el
mayor de los dos? ¿Se compara el precio por unidad comparable (kg, L o unidad)
o por formato? Esto depende del punto 8.

### 8. Qué es el "precio por mayor" (5 min)

Hoy `oferta` tiene un solo `precio_unitario` y `unidades_por_caja`, y el
backend cobra `precio × cantidad de cajas`, pero el seed carga el precio por
formato (decisión abierta 12).

- **A. Precio por caja (formato mayorista):** `precio_unitario` pasa a ser el
  precio de la caja, y la app muestra además el precio por unidad calculado
  (precio / unidades por caja).
- **B. Tramos por volumen:** por ejemplo, 1–9 cajas a $X y 10 o más a $Y.
  Requiere una tabla nueva.
- **C. A ahora y B como mejora futura**, mencionada en la presentación.

### 9. Cierre: responsables y próximos pasos (5 min)

| Entregable | Ticket | Responsable | Fecha |
|---|---|---|---|
| Modelo de negocio y Canvas | KAN-204 | ⬜ | ⬜ |
| Proyección de ganancias | KAN-205 | ⬜ | ⬜ |
| Predicción de precios por kiosco | KAN-206 | ⬜ | ⬜ |
| Diapositivas de negocio y ensayo | KAN-203 | ⬜ | ⬜ |
| ¿Quién presenta el bloque de negocio el sábado? | — | ⬜ | 12-12 |
