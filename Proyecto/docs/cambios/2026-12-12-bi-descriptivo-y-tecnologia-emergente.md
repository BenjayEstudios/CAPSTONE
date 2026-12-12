# BI descriptivo y tecnología emergente en el Dashboard

**Fecha:** 2026-12-12 · **Épica:** KAN-86 (admin-site) · **Tickets:** KAN-113 (dashboard), KAN-236 (lista de precios con IA)

## Qué cambió

En la revisión del 12-12, Samuel pidió dos cosas del Dashboard del admin:

- "El BI debe ser con un análisis más descriptivo: ¿qué ha sucedido?".
- "No veo la tecnología emergente".

### Sección "Análisis descriptivo: ¿qué ha sucedido?"

Es lo primero que ve quien tiene `ver_todas_ordenes` (admin_general y soporte).
El resumen mensual que ya existía queda debajo, como **Detalle del mes**, con su
propio selector de mes.

- **Período:** 7, 30 o 90 días, o un mes calendario. Se compara siempre con el
  período anterior de igual largo. Si el mes elegido es el mes en curso, se
  compara del 1 a hoy contra el mismo tramo del mes anterior, para no comparar
  un mes parcial con uno completo. Los días son de Chile.
- **Lo esencial:** las 3 frases más importantes del período.
- **KPIs con variación:** ventas (GMV), órdenes pagadas, ticket promedio y
  comisión ganada, cada uno con su valor anterior.
- **Ventas por día:** gráfico de líneas del período contra el anterior,
  alineados día a día. Tiene detalle al pasar el mouse o recorrerlo con las
  flechas del teclado, y una tabla alternativa con el botón "Ver tabla".
- **Rankings:**
  - categorías que más vendieron, con su participación y variación;
  - productos más vendidos, en cajas y monto;
  - proveedores con más ventas;
  - comunas con más demanda.
- **Compradores nuevos y recurrentes:** barra segmentada.
- **Búsquedas sin resultado:** tasa, variación en puntos y términos más
  buscados.
- **Conversión:** de la vista a la compra, con el embudo.
- **Frases:** cada bloque lleva una frase interpretativa armada en el backend
  con las mismas cifras que se muestran. Ejemplo: "Las ventas bajaron 13%
  respecto a septiembre de 2026: $1.132.120 en 5 órdenes, sobre todo por menos
  ventas en Lácteos y huevos (−$145.020)". Las frases cubren estos casos:
  - sin datos;
  - período anterior en 0, sin base de comparación;
  - variación estable (menos de 2 %);
  - alzas y bajas.

### Tarjeta "Tecnología emergente: lectura de listas de precios con IA"

Muestra el uso de KAN-236 en el período:

- listas leídas, comparadas con el período anterior;
- filas reconocidas sobre filas leídas;
- % de coincidencia con el catálogo, en un medidor;
- ofertas creadas y actualizadas, y cuántos proveedores la usaron;
- tiempo de digitación ahorrado.

También explica cómo funciona en 3 pasos. Si no hubo uso en el período, dice
dónde se usa.

### Registro mínimo del uso de la IA

Antes no se registraba. Las ofertas aplicadas quedaban en el historial con el
motivo "Carga de lista de precios con IA", pero las lecturas no.

Ahora cada `POST /ofertas/importar-ia` que termina bien inserta una fila en
`auditoria_log`, sin cambiar el esquema. La fila lleva:

- `entidad = 'lista_precios_ia'`, `accion = 'crear'` y `entidad_id` = el
  proveedor;
- en `datos_despues`: `leyoIA`, `simulacion`, `filas`, `reconocidas`,
  `noEncontradas`, `creadas`, `actualizadas`, `sinCambios`, `errores`, `modelo`
  y `tipoArchivo`.

El registro va en un try/catch: si falla, la carga responde igual. Tampoco
guarda el archivo ni su contenido. Estas filas aparecen también en el módulo
**Auditoría**, con la entidad `lista_precios_ia`.

## Por qué

- **Análisis descriptivo:** el dashboard mostraba cifras del mes, pero no
  decía qué había pasado ni por qué. El BI descriptivo resume e interpreta los
  datos históricos.
- **Frases en el backend:** las arman funciones puras testeadas, así el texto
  nunca contradice las cifras.
- **Tecnología emergente:** la lectura de listas con IA es la tecnología
  emergente del proyecto, pero solo se veía dentro del panel del proveedor. En
  el BI queda medida: cuánto se usa, qué tan bien reconoce el catálogo y cuánto
  tiempo ahorra.
- **Por qué `auditoria_log`:** registra quién hizo qué. Además, `evento_analitico`
  tiene un enum cerrado de tipos y es una tabla particionada; agregarle un tipo
  habría exigido una migración.

## Supuesto del ahorro de tiempo

`minutosAhorrados = (ofertas creadas + actualizadas al aplicar) × 60 s / 60`.

- **60 s por fila:** es lo que toma tipear a mano una oferta en el panel:
  buscar el producto en el catálogo, escribir precio de la caja, unidades por
  caja y cupo, y guardar. Es una estimación a ojo, no una medición.
- **Dónde se cambia:** la constante es `SEGUNDOS_MANUALES_POR_FILA` en
  `analisis-descriptivo.use-cases.ts` y viaja en la respuesta
  (`segundosPorFila`), así que la tarjeta muestra el supuesto.
- **Qué no se cuenta:** las simulaciones, porque una misma lista se puede
  simular varias veces.

## Endpoint

`GET /dashboard/analisis?periodo=7d|30d|90d|mes[&mes=AAAA-MM]`.

- **Acceso:** permiso `ver_todas_ordenes`, solo lectura. Por defecto `30d`. Un
  período o mes inválido responde 400.
- **Definiciones:** las del dashboard (orden contada = `estado_pago = pagado` y
  `estado <> reembolsada`, por `creada_en`). El GMV es neto de notas de crédito
  parciales. Categorías, productos y proveedores usan los montos brutos de las
  líneas de envíos no cancelados. Detalle en `apps/backend/README.md` (sección
  Dashboard).
- **Rendimiento:** 16 consultas agregadas en paralelo, sin N+1, sobre
  `ix_orden_estado_pago` y las particiones de `evento_analitico` del rango. Con
  el seed local responde en 6 a 30 ms.
- **Respuesta:** `periodo`, `desde`, `hasta`, `anterior`, `etiqueta`,
  `etiquetaAnterior`, `resumen[]`, `ventas`, `serie[]`, `categorias`,
  `productos`, `proveedores`, `compradores`, `busquedas`, `conversion`,
  `comunas` y `listaPreciosIA`, cada bloque con su `frase`. El tipo es
  `AnalisisDescriptivoDto` en `packages/domain/src/dtos/dashboard.dto.ts`.

## Gráficos

Se hicieron con la skill dataviz.

- **Colores:** validados con `validate_palette.js` sobre la superficie
  `#fafdfd`. La serie principal es `#00897b` y la segunda `#b7791f`. El par pasa
  banda de luminosidad, croma, separación para daltonismo (ΔE 11,1) y contraste
  ≥ 3:1. El período anterior va en gris `#7b8d97`.
- **Por qué no el teal de marca:** `#138a80` no pasa el piso de croma para una
  serie, así que solo se usa en la interfaz.
- **Marcas:**
  - líneas de 2 px con lavado al 10 %;
  - barras ordenadas de un solo tono, de 10 px, con la cifra en la punta;
  - barra segmentada de 28 px con 2 px de separación;
  - leyenda con marca de color y texto en tinta.
- **Accesibilidad:** tabla alternativa y `role="meter"` en la coincidencia.

## Archivos

- **Domain:**
  - `packages/domain/src/dtos/dashboard.dto.ts`: `analisisQuerySchema` y `AnalisisDescriptivoDto`;
  - `packages/domain/src/repositories/dashboard.repository.ts`: puertos `AnalisisRepository` y `UsoListaIARepository`.
- **Application:**
  - `packages/application/src/use-cases/analisis-descriptivo.use-cases.ts` y su `.test.ts`, nuevos;
  - `use-cases/index.ts`;
  - `importar-ofertas-ia.use-case.ts`: dependencia opcional `usoListaIA` y registro en try/catch.
- **Infrastructure:**
  - `packages/infrastructure/src/repositories/analisis.repository.ts`, nuevo: `DrizzleAnalisisRepository` y `DrizzleUsoListaIARepository`;
  - `repositories/index.ts`;
  - `test/analisis.repository.test.ts`, nuevo, contra el MySQL local.
- **Backend:**
  - `apps/backend/src/routes/dashboard/analisis.ts`, nuevo;
  - `dashboard/index.ts` y `dashboard/dashboard.test.ts`;
  - `ofertas/importar-ia.ts` e `importar-ia.test.ts`;
  - `apps/backend/README.md`.
- **Admin-site:**
  - `features/dashboard/analisis-descriptivo.component.{ts,html,css,spec.ts}`, `tecnologia-ia.component.ts` y `analisis.util.ts` con su `.spec.ts`, nuevos;
  - `dashboard.component.{ts,html,css,spec.ts}` y `dashboard.service.ts`;
  - `core/models/dashboard.models.ts`.
- **Docs:** `docs/desarrollo/IA-LISTA-DE-PRECIOS.md` (uso registrado para el BI).

## Pendiente

- **Datos en QA:** las lecturas con IA anteriores al 12-12 no quedaron
  registradas. Para que la tarjeta tenga datos en la demo hay que hacer una
  carga con IA antes de mostrar el Dashboard.
- **Medir el supuesto:** los 60 s por fila conviene medirlos con un proveedor
  real.
