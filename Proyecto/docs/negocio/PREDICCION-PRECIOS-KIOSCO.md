# Predicción de precios por kiosco

**Ticket:** KAN-206, épica KAN-202 · **Prototipo:** KAN-216 (KAN-88) ·
**Decidido en:** [reunión del 2026-12-07](ACTA-REUNION-2026-12-07.md)

Responde al feedback de Fase 2: "mostrar la predicción de precios por kiosco
y cómo ganaríamos con eso".

## Qué decidió el equipo

- **Qué se predice:** las tres variantes propuestas, dos para el proveedor y
  una para el kiosco.
- **Quién paga:** el **proveedor, dentro del plan premium** ($29.990 + IVA al
  mes). El kiosco recibe sus alertas **gratis**, porque le dan motivos para
  seguir comprando dentro de Cotizapp y ayudan contra la fuga de clientes.

## Qué se predice

| # | Predicción | Para quién | Pregunta que responde | Ejemplo de lo que ve |
|---|---|---|---|---|
| 1 | **Precio competitivo** por producto y comuna | Proveedor premium | ¿A qué precio vendo más sin regalar margen? | "Aceite 1 L, caja de 12: el mercado está entre $28.900 y $31.500. Con $29.400 quedarías entre los 2 más baratos. El precio viene subiendo 2 % al mes." |
| 2 | **Demanda por comuna** | Proveedor premium | ¿Dónde y cuándo voy a vender? | "Maipú: se esperan 40 órdenes de abarrotes las próximas 4 semanas (+15 %). En Pudahuel buscaron 'harina 25 kg' 12 veces sin resultado." |
| 3a | **¿Compro ahora o espero?** | Kiosco (gratis) | ¿Le conviene adelantar la compra? | "El azúcar que compras suele subir en diciembre: el precio más bajo hoy es $1.190 por kilo." |
| 3b | **Reposición sugerida** | Kiosco (gratis) | ¿Qué me falta y cuándo? | "Compraste aceite hace 12 días y sueles comprar cada 14. ¿Lo agregamos al carro?" |

Los ejemplos ilustran cómo se mostraría; **no son resultados del modelo**.

## Con qué datos

Todo sale de tablas que ya existen en la base. No hace falta capturar nada
nuevo.

| Dato | Tabla | Para qué predicción |
|---|---|---|
| Cambios de precio y stock de cada oferta, con fecha | `oferta_precio_historial`, que solo admite inserciones | 1 y 3a: tendencia del precio |
| Precios vigentes de todas las ofertas de un producto | `oferta` (índice `ix_oferta_comparador`) | 1: rango de mercado y posición |
| Vistas, clics, conversión y búsquedas, con comuna y fecha | `evento_analitico` | 1: precio contra conversión. 2: interés por comuna y búsquedas sin resultado |
| Órdenes con fecha y comuna de entrega | `orden` → `direccion.comuna_id`, `orden_envio`, `orden_linea` | 2: demanda por comuna. 3b: cada cuánto compra cada kiosco cada producto |
| Temporada | Mes y semana de la fecha (`creada_en`, `cambiado_en`) | Todas: factor estacional |

## Cómo se predice

Con **modelos simples y explicables**, no con machine learning:

| Predicción | Método |
|---|---|
| 1. Precio competitivo | Mínimo, mediana y percentiles de las ofertas activas del producto. Tendencia = pendiente de la media móvil de 4 semanas del historial de precios. |
| 2. Demanda por comuna | Media móvil ponderada de órdenes y búsquedas por comuna y semana, multiplicada por un **índice estacional** del mes. |
| 3a. ¿Compro ahora? | Si el precio proyectado a 4 semanas supera al de hoy en más de un umbral (por ejemplo, 3 %), se envía la alerta "compra ahora". |
| 3b. Reposición | Intervalo promedio entre compras del mismo producto por el mismo comprador. Se avisa cuando pasa el 85 % de ese intervalo. |

*Índice estacional:* cuánto se desvía un mes de lo normal. Por ejemplo, 1,10
significa que en ese mes se vende 10 % más que el promedio.

**Por qué no machine learning.** En la decisión abierta 14 se descartó el ML
predictivo porque **los datos de órdenes y eventos son sintéticos**: un modelo
entrenado con ellos solo aprendería las reglas del generador de datos. Por
eso:

- Se usan métodos que cualquier persona puede verificar a mano.
- Se presentan como **prototipo**.
- La validación se plantea así: con 3 meses de datos reales, se compara lo
  predicho con lo ocurrido usando el **MAPE** (error porcentual absoluto
  medio, o sea, cuánto se equivocó en promedio en %). Si el MAPE es bajo, se
  evalúa pasar a un modelo de series de tiempo o de ML.

## Cómo se muestra

- **Proveedor premium:** en el panel de la web y en la app móvil.
  - Una tarjeta de "precio sugerido" junto a cada oferta, al lado de "cómo se
    compara tu precio", que ya existe.
  - Un mapa o lista de comunas con la demanda esperada para las próximas 4
    semanas.
  - Una lista de "lo que buscan y no encuentran".
- **Proveedor básico:** ve la tarjeta bloqueada con la invitación al plan
  premium. Es el gancho de venta.
- **Kiosco:**
  - Alertas en la app y en la web.
  - Un bloque "te podría faltar" al abrir el carro.

## Cuánto suma a la proyección

La predicción no se cobra aparte, así que suma por dos vías. Las cifras son
del escenario base al mes 36 y son **supuestos de sensibilidad**, no
resultados.

| Vía | Supuesto | Efecto al mes |
|---|---|---|
| **Más proveedores en el plan premium** | La predicción sube la adopción de 20 % a 30 % de los proveedores (de 12 a 18 de 60) | +$180 mil |
| **Más órdenes por la reposición sugerida** | Cada kiosco hace 2,25 órdenes al mes en vez de 2 (+12,5 %) | +$23,7 M de GMV → +$1,9 M de comisión − $0,47 M de Webpay = **+$1,4 M neto** |

**La lectura que importa para la presentación:** la predicción gana más
haciendo que el kiosco compre más seguido dentro de Cotizapp (comisión) que
vendiendo suscripciones. Por eso se le entrega gratis al kiosco.

Al mes 12, con menos volumen, la misma mejora de frecuencia suma cerca de
+$0,24 M neto al mes. Estos efectos **no están incluidos** en la proyección
base (KAN-205): se presentan aparte como un escenario "con predicción".

## Relación con la tecnología emergente (decisión abierta 14)

La rúbrica pide al menos una tecnología emergente. Con la predicción, el
proyecto cubre dos puntos:

- **Análisis descriptivo y BI:** dashboards sobre la analítica, que ya existe
  y se puede mostrar con Metabase.
- **Análisis predictivo**, en versión prototipo explicable y declarada como
  tal: esta predicción.

La propuesta de IA generativa para el catálogo (asistente que normaliza
productos) sigue abierta en la decisión 14. **Lo que no se puede decir ante la
comisión:** que el modelo "aprendió" del mercado. Los datos son sintéticos.

## Qué necesita KAN-216 (prototipo)

**Dónde va la lógica:**

- Funciones puras en `packages/application`, por ejemplo
  `prediccion.use-cases.ts`, con sus tests. Así se prueban con datos fijos sin
  base de datos.
- Las consultas, en un repositorio de `infrastructure`.

**Endpoints propuestos:**

| Endpoint | Para quién | Acceso |
|---|---|---|
| `GET /prediccion/proveedor/precio-sugerido` | Proveedor | Rol `proveedor` y plan premium |
| `GET /prediccion/proveedor/demanda-comuna` | Proveedor | Rol `proveedor` y plan premium |
| `GET /prediccion/comprador/alertas` | Comprador | Gratis |

**Faltan dos cosas para la demo:**

- marcar en la base qué proveedor tiene plan premium (hoy no existe ese dato);
- un seed con al menos 12 semanas de historial de precios, para que las
  tendencias se vean.

Es implementación, así que lo hace el agente de desarrollo, no este documento.
