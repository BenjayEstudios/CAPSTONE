# Planes del proveedor

**Decidido por Samuel el 2026-12-11.** Ya no es una propuesta: son tres
niveles, sobre la comisión y la gracia decididas el 07-12. El sistema de
planes todavía no está implementado (KAN-243); ver
[qué falta](#qué-falta-para-implementarlo).

## Los tres planes

| Plan | Precio | Qué incluye |
|---|---|---|
| **Básico** | Sin mensualidad: solo la comisión de 8 % + IVA sobre lo vendido | Publicar ofertas (precio por caja, cupo, despacho y plazo); recibir pedidos y la liquidación semanal; panel de ventas con el detalle de cada orden; "cómo se compara tu precio" y la alerta de los $1.000 o 5 %; alertas de stock y de documentos; importar ofertas por Excel; calificaciones recibidas; **carga de la lista de precios con IA, hasta 3 lecturas al mes** |
| **Premium** | **$29.990 + IVA al mes** | Todo el Básico, más la analítica avanzada (vistas, clics, conversión, demanda por comuna y búsquedas sin resultado), la carga con IA **sin tope** (uso razonable) y la predicción de precio y demanda cuando exista (KAN-216) |
| **Empresa** | **$59.990 + IVA al mes** | Todo el Premium, más la API con token y los webhooks de venta, el módulo de inventario con lector de códigos, varios usuarios (y sucursales cuando existan) y soporte prioritario |

- **Gracia:** los primeros 6 meses de cada proveedor **sin comisión**. Los
  planes pagados se cobran desde el día 1; la gracia no los cubre.
- **Criterio:** lo que hace funcionar el marketplace va en el Básico. Los
  planes pagados venden información, integración y tiempo, nunca el acceso
  a vender.

## Por qué así

- **La IA en el Básico, con tope.** La carga de la lista con IA es la
  puerta de entrada para el proveedor que no tiene sistema: con una foto de
  su lista publica sus ofertas. Cada lectura cuesta unos US$0,04 (lista de
  6 productos; ver [IA-LISTA-DE-PRECIOS.md](../desarrollo/IA-LISTA-DE-PRECIOS.md)).
  Con 3 lecturas al mes, un proveedor del Básico cuesta como máximo unos
  US$0,30 al mes en IA, incluso con listas de 30 productos. Quien actualiza
  más seguido ya tiene un motivo para el Premium.
- **El Premium vende información.** Sirve al proveedor que quiere decidir
  mejor qué precio poner y dónde tiene demanda.
- **El Empresa vende integración y tiempo.** Sirve al que tiene sistema
  propio o varias personas operando. El precio duplica el del Premium
  porque suma la integración y el soporte, que tienen costo de operación.
- **Los planes se cobran desde el día 1** para no regalar seis meses de
  funciones pagadas. La gracia de la comisión ya baja la barrera de
  entrada, y el Básico no cuesta nada.

## Qué está implementado

Las funciones de cada plan existen casi todas, pero hoy las ve **cualquier
proveedor**: no hay nada que distinga un plan de otro.

| Función | Plan | Estado |
|---|---|---|
| Publicar ofertas, pedidos y liquidación semanal | Básico | Implementado (la transferencia del dinero es simulada) |
| Panel de ventas, "cómo se compara tu precio" y alerta de los $1.000 o 5 % | Básico | Implementado |
| Alertas de stock y de documentos | Básico | Implementado |
| Importar ofertas por Excel (KAN-227) | Básico | Implementado |
| Calificaciones recibidas | Básico | Implementado |
| Carga de la lista con IA (KAN-236) | Básico con tope; Premium sin tope | Implementada, con un límite de 10 lecturas por usuario cada 10 minutos. **El tope mensual no existe.** En QA falta la clave de Anthropic |
| Vistas, clics, conversión y demanda por comuna | Premium | Implementado ("Demanda y cobertura", KAN-107); hoy lo ven todos |
| Búsquedas sin resultado para el proveedor | Premium | Parcial: existe en el admin; exponerla al proveedor es KAN-241 |
| Predicción de precio y demanda | Premium | No implementada (KAN-216, en pausa) |
| API con token y webhooks de venta (KAN-228) | Empresa | Implementado |
| Inventario con lector de códigos (KAN-230) | Empresa | Implementado, en vista previa |
| Varios usuarios por empresa | Empresa | Parcial: el administrador puede crear usuarios en una organización; el proveedor no los gestiona |
| Sucursales | Empresa | No implementado |
| Soporte prioritario | Empresa | No aplica al software: es un compromiso de operación |

## Qué falta para implementarlo

Es KAN-243 (Sebastián):

1. **El plan en la organización:** una migración con el plan, la fecha
   desde la que rige y la fecha de alta, que cuenta los 6 meses de gracia.
   Cada cambio de plan queda en `auditoria_log`.
2. **`requirePlan`:** un `preHandler` como `requirePermiso` en las rutas de
   Premium y Empresa. En la web y la app, un aviso de "función Premium" en
   vez de un error.
3. **Tope de la IA en el Básico:** un contador mensual de lecturas por
   organización, que también **necesita migración**. Al llegar a 3, la ruta
   responde con un aviso que invita al Premium. Aplicar las filas ya leídas
   no cuenta como lectura.
4. **Cobro de la mensualidad:** junto con la liquidación semanal (se
   descuenta de lo que se le paga), con su boleta. Si en el período no hubo
   ventas, queda como deuda para la siguiente.
5. **Fin de la gracia:** una tarea programada (el planificador de KAN-235
   ya existe) que avise al proveedor antes del mes 6 y que, al cumplirse,
   aplique la comisión.

## Efecto en la proyección

La proyección (KAN-205) suma el plan Empresa con una adopción prudente
(3 %, 5 % y 8 % de los proveedores según el escenario) y cobra los planes
desde el mes 1. En el escenario base, el equilibrio mensual pasa del mes 15
al 14, la recuperación de la inversión del mes 26 al 25, y la inversión
máxima de $19,8 M a $18,6 M. Detalle en
[PROYECCION-DE-GANANCIAS.md](PROYECCION-DE-GANANCIAS.md).

## Qué queda abierto

- Si 3 lecturas al mes son suficientes para el Básico: se revisa con el uso
  real durante la gracia.
- Qué es "uso razonable" de la IA en el Premium: un tope alto, por ejemplo
  100 lecturas al mes, solo para evitar abusos.
- Cómo se avisa, antes del mes 6, qué empieza a cobrarse.
