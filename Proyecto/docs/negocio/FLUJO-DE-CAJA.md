# Flujo de caja con créditos

**Ticket:** KAN-205, épica KAN-202 · **Fecha:** 2026-12-12 · **Estado:**
**escenario ajustado adoptado el 12-12** (ver abajo); el resultado que
sigue es el escenario actual, que queda como alternativa · Extiende la
[proyección de ganancias](PROYECCION-DE-GANANCIAS.md)

El flujo de caja a **60 meses** del escenario base suma lo que se agregó
después de la proyección del 11-12:

- los costos nuevos: DigitalOcean, Brevo, IA, facturación electrónica,
  dominio y puesta en marcha;
- la liquidación anticipada como ingreso;
- el impuesto de primera categoría;
- el financiamiento: 3 créditos de consumo de los socios y un crédito a
  nombre de la empresa, **calculado** para que la caja nunca baje de
  $1.000.000.

Toda cifra sale de un supuesto con su motivo. Los que ya estaban (volumen,
ticket, comisión, planes, Webpay, sueldos, marketing y contabilidad) se
leen de `SUP` en `proyeccion_modelo.py` y no se cambiaron.

## Resultado (escenario base)

| Indicador | Valor |
|---|---|
| Inversión máxima sin financiamiento (peor saldo de caja) | **$19,5 M**, en el mes 13 |
| Aporte de los socios: 3 créditos de $3 M | $9 M; cuota de **$113.951** cada uno, $341.854 entre los 3 (meses 2 a 37) |
| **Crédito de la empresa calculado** | **$25,5 M**: paga $306.000 al mes en la gracia (meses 2 a 7) y luego una cuota de **$776.501** (meses 8 a 49) |
| Mes de equilibrio (resultado operacional ≥ 0) | **mes 14** |
| Caja positiva sin crédito (payback simple) | **mes 25**; descontado, mes 28 |
| Saldo mínimo con los créditos | **$1,28 M**, en el mes 18 (el colchón se respeta todos los meses) |
| VAN del proyecto, al 25 % anual | **$100,1 M** (con financiamiento, $105,0 M) |
| TIR del proyecto | **7,9 % mensual, 149 % anual** |
| Intereses pagados | empresa $8,9 M; socios $3,3 M |
| Saldo de caja al mes 60 | $232,2 M con los créditos; $242,5 M sin ellos |

**Lectura:** el negocio necesita hasta $19,5 M antes de pagarse solo. Con
los $9 M de los socios y $25,5 M de la empresa no le falta caja ningún mes.
El crédito suma más que el hueco porque las cuotas de los socios empiezan
en el mes 2 y las de la empresa en el 8, antes del equilibrio: parte del
crédito sirve para pagar los mismos créditos. El mes más justo es el 18.

**La TIR es alta** porque la inversión es chica frente a los flujos de los
años 3 a 5. El VAN no tiene valor residual. **Con financiamiento la TIR no
aplica**, porque el flujo de los socios parte positivo.

### Frente a la proyección anterior

| | Proyección (11-12) | Este flujo |
|---|---|---|
| Mes de equilibrio | 14 | 14 |
| Recupera la inversión | mes 25 | mes 25 |
| Inversión máxima | $18,6 M | $19,5 M |
| Resultado operacional acumulado al mes 36 | +$64,6 M | +$63,1 M |
| Horizonte | 36 meses | 60 meses |
| Créditos, impuesto, VAN y TIR | no | sí |

Los costos nuevos suman unos $0,9 M a la inversión. La liquidación
anticipada aporta poco al principio, porque los anticipos son chicos y caen
en el cargo fijo de $3.000. Por eso el equilibrio y la recuperación no se
mueven.

### Escenarios

| | Pesimista | Base | Optimista |
|---|---|---|---|
| Crédito de la empresa | **no alcanza ningún monto** | $25,5 M | $15,5 M |
| Equilibrio | mes 34 | mes 14 | mes 9 |
| Caja positiva sin crédito | no, en 60 meses | mes 25 | mes 15 |
| Inversión máxima | $39,7 M | $19,5 M | $18,9 M |
| VAN | −$22,8 M | $100,1 M | $586,1 M |

En el pesimista, el crédito vence antes de que el negocio genere caja:
ningún monto mantiene el colchón.

### Qué mueve el crédito de la empresa (base)

| Si cambia… | Crédito | Mes crítico |
|---|---|---|
| Nada | $25,5 M | 18 |
| 12 meses de gracia | $22,0 M | 17 |
| 12 meses de gracia y 60 de plazo | $21,0 M | 17 |
| Se desembolsa en el mes 4 | $22,0 M | 17 |
| Tasa del 1,5 % mensual | $27,0 M | 18 |
| Sin créditos de socios | $31,0 M | 17 |
| Colchón de $2 M | $27,0 M | 18 |
| Sin sueldos | $0: no hace falta | — |

**Para negociar con el banco:** pedir más gracia o desembolsar más tarde
baja el monto en unos $3,5 M.

## Cómo se dimensionó el crédito de la empresa

1. **Caja con los socios.** Al flujo del proyecto se suman los $9 M de los
   socios, menos el 0,8 % de impuesto de timbres, y se restan sus cuotas.
   Esa es la caja sin crédito de empresa.
2. **Flujo de $1 prestado.** Por cada peso que presta el banco, la caja
   recibe $0,992 en el mes 1 y paga 1,2 % al mes en la gracia. Después paga
   la cuota francesa por peso (0,0305 en 42 cuotas). Su acumulado es
   positivo mientras el crédito no se haya devuelto.
3. **Lo que pide cada mes.** Como el crédito es proporcional al monto, la
   caja de cada mes con un crédito L es:

   caja sin crédito + L × acumulado de $1.

   Si esa caja queda bajo el colchón, el monto que hace falta ese mes es
   (colchón − caja) / acumulado de $1. El crédito es el **máximo** de esos
   montos: $25.027.283, en el mes 18.
4. **Redondeo y búsqueda.** El modelo sube el monto a $25,5 M (múltiplo de
   $500.000). Después recorre el flujo completo de $500.000 en $500.000,
   desde $0, con el ahorro de impuesto por los intereses. Los dos métodos
   coinciden:

   | Crédito | Saldo mínimo | ¿Alcanza? |
   |---|---|---|
   | $24,5 M | $0,68 M | no |
   | $25,0 M | $0,98 M | no |
   | **$25,5 M** | **$1,28 M** | **sí** |

El Excel hace el paso 3 con fórmulas (columna AH de «Flujo mensual»): al
cambiar una tasa, la gracia o el colchón, el monto se recalcula solo. Para
probar otro monto se escribe en «Monto del crédito empresa a usar»
(Supuestos).

## Supuestos nuevos

| Supuesto | Valor | Motivo o fuente |
|---|---|---|
| Volumen al mes 60 | 80 proveedores y 825 compradores (pesimista 32 y 350; optimista 160 y 2.100) | Del mes 36 al 60 se crece a la mitad del ritmo de los meses 12 a 36 |
| Liquidación anticipada | 10 % de los proveedores, 2 veces al mes (pesimista 5 % y 1; optimista 15 % y 2) | Conservador. Cada anticipo adelanta una semana de ventas. Tramos decididos: $3.000 hasta $299.999; 1,5 % con tope $10.000 hasta $1.999.999; 1 % desde $2.000.000. Neto de IVA |
| DigitalOcean | US$32 al mes (meses 1-12), US$71 (13-36), US$150 (37-60) | [INFRA-OBJETIVO.md](../arquitectura/INFRA-OBJETIVO.md): primero MySQL administrado, Spaces y un droplet de 2 GB con Redis en contenedor; luego la infraestructura objetivo; al final, el techo del rango |
| Dominio .cl y Cloudflare | $9.950 al año; Cloudflare Free $0 | NIC Chile |
| Brevo | Gratis hasta 6.000 correos al mes; US$25 al mes desde ahí (mes 33 en el base) | Free da 300 al día. Se cuentan 20 días hábiles, 4 correos por orden y 3 por usuario al mes. **Precio del plan pagado por confirmar** |
| IA de Anthropic | US$0,10 por lectura. 50 % de los Básico usan 2 lecturas al mes; Premium y Empresa, 8 | [IA-LISTA-DE-PRECIOS.md](../desarrollo/IA-LISTA-DE-PRECIOS.md), lista de 30 productos. Menos de $25.000 al mes incluso en el mes 60 |
| Facturación electrónica | $40.000 al mes desde el mes 7 | **Supuesto visible**: meses 1-6 con el facturador gratuito del SII; desde el 7, cuando parte la comisión, un proveedor de DTE por API (≈ 1 UF). Cotizar |
| Puesta en marcha | $500.000 en el mes 1 | Marca en INAPI (≈ 3 UTM), Google Play (US$25), gastos legales. Empresa en un Día, gratis |
| Webpay | Sin cambios: 2,29 % crédito y 1,49 % débito, sin cargo fijo | Ya estaba en la proyección |
| Impuesto de primera categoría | 25 %, con pérdidas de arrastre | Devengado mes a mes; en la realidad son PPM y la declaración de abril. **Confirmar el régimen con un contador** |
| Créditos de los socios | 3 × $3.000.000, 1,8 % mensual, 36 cuotas, francés, desembolso en el mes 1 | Crédito de consumo (≈ 24 % anual). Las cuotas las paga el proyecto; sus intereses no son gasto de la empresa |
| Crédito de la empresa | 1,2 % mensual, 48 meses con 6 de gracia (solo intereses), francés, mes 1 | Tipo PYME con garantía Fogape. Los intereses son gasto financiero y bajan el impuesto |
| Impuesto de timbres | 0,8 % del monto, en ambos créditos | Créditos de más de un año |
| Colchón y redondeo | $1.000.000; múltiplos de $500.000 | Pedidos para el ejercicio |
| Tasa de descuento | 25 % anual (1,88 % mensual) | Costo de oportunidad de un emprendimiento, sobre el costo del crédito de consumo |

Montos netos de IVA. Se omite el capital de trabajo: Cotizapp cobra con
Webpay antes de liquidar al proveedor, así que ese desfase juega a favor de
la caja.

## Riesgos fuera de los números

Están en la [matriz de riesgos](MATRIZ-DE-RIESGOS.md): el crédito a una
empresa sin historia (R5), los créditos personales de los socios (R6) y el
contrato de reserva de productos, que no entra en el flujo porque no está
definido.

## Escenario ajustado (adoptado por Samuel el 12-12)

Samuel sintió que el gasto era alto y el equilibrio tardío. El ajustado
cambia **solo gastos, tiempos y el monto de los créditos de socios**, no los
ingresos:

- sin sueldo el primer año y medio sueldo hasta el mes 24;
- marketing por tramos;
- contabilidad por boleta el primer año;
- infraestructura de nivel QA hasta ~30 proveedores;
- facturación electrónica desde el mes 13;
- créditos de socios de $2 M cada uno.

| Escenario base | Actual | Ajustado |
|---|---|---|
| Inversión máxima sin financiamiento | $19,5 M | **$2,8 M** |
| Crédito de la empresa | $25,5 M | **no hace falta** |
| Equilibrio · caja positiva sin crédito | mes 14 · mes 25 | **mes 7 · mes 11** |
| Saldo mínimo con créditos | $1,28 M (mes 18) | $1,94 M (mes 7) |
| VAN al 25 % · TIR anual | $100,1 M · 149 % | $120,7 M · 730 % |

Es el que usa la presentación (lámina 6) y el que queda por defecto en el
modelo y en el Excel («gastos» = 2 en la fila 5 de Supuestos; 1 = actual).
Palancas, motivo de cada una y gastos por partida en
[GASTOS-Y-ESCENARIO-AJUSTADO.md](GASTOS-Y-ESCENARIO-AJUSTADO.md).

## Archivos

- [`FLUJO-DE-CAJA.xlsx`](FLUJO-DE-CAJA.xlsx), con cuatro hojas:
  - **Resumen:** KPIs, comparación y gráfico.
  - **Supuestos:** celdas azules, cada una con un nombre definido; la
    celda «Escenario activo» elige el escenario y «gastos», el escenario
    de gastos (1 = actual, 2 = ajustado).
  - **Flujo mensual:** 60 meses.
  - **Créditos:** las tablas de amortización y el flujo de $1.

  Copia para la presentación en `Fase 3/Cotizapp-Flujo-de-Caja.xlsx`.
- [`flujo_caja_modelo.py`](flujo_caja_modelo.py): el modelo, la fórmula y
  la búsqueda del crédito. `--json` entrega los datos del artifact.
- [`flujo_caja_excel.py`](flujo_caja_excel.py) genera el Excel; el
  artifact «Flujo de caja de Cotizapp» es el dashboard.

**Verificación.** LibreOffice recalculó el Excel sin caché: las fórmulas
dan lo mismo que el modelo en ambos escenarios, sin errores.
