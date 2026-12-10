# Proyección de ganancias

**Ticket:** KAN-205, épica KAN-202 · **Estado:** **propuesta, por validar
con el equipo** · Parte de [cómo gana dinero](COMO-GANA-DINERO.md)

Toda cifra de este documento sale de un **supuesto propuesto**, salvo las que
dicen "decidido el 07-12". El equipo no alcanzó a guardar sus supuestos en el
artifact "Supuestos de la proyección", así que se usan los valores que el
artifact trae por defecto. **No presentarlos como decididos.** Si el equipo
cambia un valor, se cambia en `SUP` de `proyeccion_modelo.py` y se regeneran
el CSV y el gráfico.

## Resultado

![Resultado acumulado en 36 meses](proyeccion-de-ganancias.png)

| | Pesimista | **Base** | Optimista |
|---|---|---|---|
| Primer mes con resultado positivo | mes 33 | **mes 15** | mes 9 |
| Se recupera lo invertido (acumulado ≥ 0) | después del mes 36 | **mes 26** | mes 16 |
| Inversión máxima (peor acumulado) | $38,0 M | **$19,8 M** | $20,1 M |
| Ventas al mes (GMV) en el mes 12 | $10,8 M | **$47,4 M** | $162,0 M |
| Ingresos netos al mes en el mes 36 | $3,1 M | **$12,9 M** | $54,2 M |
| Resultado acumulado al mes 36 | −$37,4 M | **+$59,2 M** | +$434,8 M |

**Lectura para la presentación:** en el escenario base, Cotizapp cubre sus
costos mensuales en el mes 15. Necesita unos $20 M de inversión, la mayor
parte sueldos, y los recupera en el mes 26. En el pesimista no alcanza a
recuperarlos en 36 meses: por eso la captación de proveedores es el foco de
los primeros meses.

**Por qué el optimista pide más inversión que el base:** supone más
marketing ($500 mil al mes) y un servidor más grande desde el mes 13.
Además, sus muchos proveedores nuevos pasan sus primeros 6 meses sin pagar
comisión.

Montos netos de IVA y antes de impuesto a la renta.

**Para revisarla y cambiar supuestos:**
[PROYECCION-DE-GANANCIAS.xlsx](PROYECCION-DE-GANANCIAS.xlsx). Tiene tres
hojas:

- **Supuestos:** celdas azules editables y dos interruptores.
- **Mes a mes:** 36 meses × 3 escenarios, todo con fórmulas.
- **Resumen:** estas cifras y el gráfico del acumulado.

Se recalcula solo al cambiar un valor. El detalle mes a mes también está en
[PROYECCION-DE-GANANCIAS.csv](PROYECCION-DE-GANANCIAS.csv), sin fórmulas.

## Supuestos

| Supuesto | Pesimista | Base | Optimista | Motivo o fuente |
|---|---|---|---|---|
| Proveedores activos, mes 1 / 12 / 36 | 3 / 10 / 25 | 5 / 20 / 60 | 8 / 35 / 120 | QA tiene 8 proveedores de prueba. No hay cifra pública de distribuidoras de alimentos en la RM. |
| Compradores activos, mes 1 / 12 / 36 | 10 / 60 / 250 | 20 / 150 / 600 | 40 / 300 / 1.500 | Base al mes 36 = 0,4 % de los 146.000 almacenes de barrio (Sercotec). |
| Órdenes por comprador al mes | 1,5 | 2 | 3 | Un almacén repone cada semana o cada quince días, y no todo pasa por Cotizapp. |
| Ticket promedio sin despacho | $120.000 | $157.924 | $180.000 | Base = promedio de las órdenes sintéticas de la base local. |
| Despacho promedio | $8.531 | $8.531 | $8.531 | Base local. Lo cobra el proveedor, pero Webpay cobra sobre el total. |
| Comisión | 8 % | 8 % | 8 % | **Decidido el 07-12** (+ IVA). |
| Meses sin comisión | 6 | 6 | 6 | **Decidido el 07-12**. Corren para cada proveedor nuevo, no solo al lanzar. |
| Proveedores con plan premium | 10 % | 20 % | 30 % | Supuesto, sin referencia pública de conversión. |
| Precio del plan premium | $29.990 | $29.990 | $29.990 | **Decidido el 07-12** (+ IVA al mes). Gratis los primeros 6 meses, como se entendió en la reunión. |
| Pagos con crédito / débito | 60 / 40 % | 50 / 50 % | 40 / 60 % | Supuesto. |
| Tarifa Webpay crédito / débito | 2,29 / 1,49 % | igual | igual | Tarifa para comercios nuevos desde el 1-sep-2026, según dos fuentes secundarias que coinciden (ver [referencias](COMO-GANA-DINERO.md#referencias)). La absorbe Cotizapp. |
| Servidor | US$6 al mes; US$24 desde el mes 13 | igual | US$48 desde el mes 13 | Droplet actual de DigitalOcean; se sube de plan con el volumen. Dólar a $1.035 (SII, 1-dic-2026). |
| Dominio .cl | $9.990 al año | igual | igual | NIC Chile. |
| Marketing | $300.000 al mes | $300.000 | $500.000 | **Pregunta abierta.** |
| Sueldos del equipo | $1.500.000 al mes | igual | igual | **Pregunta abierta.** 3 personas a medio tiempo, $500.000 cada una. |
| Contabilidad y herramientas | $80.000 al mes | igual | igual | Supuesto: contador pyme y servicios menores. |

**Volumen:** entre los valores de los meses 1, 12 y 36 se interpola en
línea recta.

## Qué mueve el resultado (escenario base)

| Si cambia… | Equilibrio mensual | Recupera la inversión | Inversión máxima |
|---|---|---|---|
| Nada (propuesta) | mes 15 | mes 26 | $19,8 M |
| **Sin sueldos** | mes 8 | mes 14 | $4,3 M |
| Premium cobrado desde el mes 1 | mes 14 | mes 25 | $19,1 M |
| Ticket de $120.000 | mes 17 | mes 30 | $21,8 M |
| Ticket de $200.000 | mes 13 | mes 23 | $18,6 M |
| 1,5 órdenes por comprador al mes | mes 17 | mes 30 | $21,8 M |
| 3 órdenes por comprador al mes | mes 12 | mes 21 | $18,2 M |
| Tarifa Webpay anterior (2,35 / 1,75 %) | mes 15 | mes 27 | $20,5 M |

**Lo que más pesa son los sueldos.** Sin ellos, la inversión baja a la
quinta parte. Es la primera pregunta que hay que cerrar.

## Cómo se calcula

Cada mes:

- **Órdenes** = compradores × órdenes por comprador.
- **GMV** = órdenes × ticket.
- **Ingreso por comisión** = GMV × 8 %, solo sobre los proveedores que ya
  pasaron sus 6 meses gratis.
- **Ingreso premium** = proveedores × % premium × $29.990, con la misma regla
  de los 6 meses.
- **Costo de Webpay** = órdenes × (ticket + despacho) × tarifa mezclada de
  crédito y débito.
- **Costos fijos** = servidor + dominio + marketing + sueldos + contabilidad.
- **Resultado del mes** = ingresos − Webpay − costos fijos.
- **Acumulado** = suma de los resultados hasta ese mes.

**IVA:**

- **El de la comisión y el del plan:** es débito fiscal y no se cuenta como
  ingreso. Que la comisión lleva IVA está confirmado en la Circular 50 del
  SII.
- **El de Webpay:** se trata como crédito fiscal recuperable ⚠. Falta que lo
  confirme un contador.

El cálculo es el mismo en tres lugares:

- [`proyeccion_modelo.py`](proyeccion_modelo.py), que genera el CSV y el
  resumen;
- el Excel, que se genera con
  [`proyeccion_excel.py`](proyeccion_excel.py) a partir de los mismos
  supuestos;
- el artifact "Supuestos de la proyección", que lo muestra interactivo.

[`proyeccion_grafico.py`](proyeccion_grafico.py) dibuja el gráfico.

**Verificación:** las 1.317 fórmulas del Excel se evaluaron fuera de Excel y
dan lo mismo que el modelo. También se probó cambiar supuestos (sueldos,
interruptores, ticket, frecuencia), y el Excel reaccionó igual que el modelo
en los tres escenarios.

**Si el equipo cambia supuestos en el Excel,** hay que llevarlos a `SUP` en
`proyeccion_modelo.py` para regenerar el CSV y el gráfico de la
presentación.

## Qué falta validar

1. **Sueldos.** ¿Se cuentan? ¿Cuánto?
2. **Marketing mensual** para captar proveedores y kioscos.
3. **Volumen.** Proveedores y compradores en los meses 1, 12 y 36, y la
   frecuencia de compra.
4. **Plan premium.** ¿Gratis los primeros 6 meses (lo que se entendió el
   07-12) o se cobra desde el mes 1?
5. **Datos sin fuente oficial.**
   - La tarifa de Webpay: el tarifario de Transbank solo se puede ver a
     mano.
   - Que el IVA de Webpay sea crédito fiscal: hay que preguntarle a un
     contador.

**Fuera de la proyección base (decidido el 07-12):** margen sobre el
despacho ($0), publicidad, membresía del comprador, crédito al comprador y
predicción como fuente aparte (va dentro del premium).
