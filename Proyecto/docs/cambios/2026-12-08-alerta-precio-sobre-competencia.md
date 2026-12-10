# Alerta al proveedor cuando su precio supera al más barato

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** KAN-213

## Por qué

En Fase 2 el profesor pidió "revisar si un producto está $1.000 más caro que
el más barato". El 2026-12-07 se cerró la decisión
([decisiones cerradas](../decisiones/DECISIONES-CERRADAS.md), "Regla de los
$1.000"): **se avisa al proveedor** y la oferta se sigue mostrando en el
comparador. No se oculta ni se descarta nada.

## La regla

- Se compara **por unidad**: precio de la caja / unidades por caja, con NULL
  o 0 tratado como 1. Es lo mismo que el comparador desde
  [KAN-212](2026-12-08-precio-por-caja.md), porque las cajas pueden ser de
  distinto tamaño.
- **Umbral** = el mayor entre $1.000 y el 5 % del precio por unidad más
  barato, truncado al peso.
  - Como las diferencias son enteras, "diferencia > umbral truncado" es lo
    mismo que "diferencia > umbral exacto".
- Hay alerta si `diferenciaPorUnidad > umbral`. No hay alerta:
  - en el borde, cuando la diferencia es igual al umbral;
  - sin competencia;
  - cuando la oferta es la más barata.
- Solo cuentan mis ofertas publicadas frente a las visibles del mismo
  producto (publicadas de proveedores activos), igual que en "cómo se compara
  tu precio".
- No se revela qué proveedor es el más barato.

| Constante (application) | Default | Variable de entorno (backend) |
|---|---|---|
| `UMBRAL_ALERTA_PRECIO_CLP` | 1000 | `ALERTA_PRECIO_UMBRAL_CLP` |
| `UMBRAL_ALERTA_PRECIO_PCT` | 5 | `ALERTA_PRECIO_UMBRAL_PCT` |

Un valor vacío o inválido en el entorno vuelve al default. La lectura está en
`apps/backend/src/lib/umbral-alerta-precio.ts`.

## Qué cambió

### Application

`use-cases/alerta-precio.ts` (nuevo) trae las constantes y estas funciones:

- `umbralAlertaPrecio`;
- `evaluarAlertaPrecio`, que evalúa una fila de la comparación;
- `alertasPrecioCompetencia`, que arma la lista, ordenada por diferencia en %
  de mayor a menor.

Las usan:

- `alertasProveedor`, que ahora recibe `ofertaRepository` (solo
  `comparacion`) y, opcionalmente, `umbralAlertaPrecio`. Las alertas salen de
  la **misma consulta agregada** de "cómo se compara tu precio"
  (`OfertaRepository.comparacion`), en paralelo con las demás. No se duplicó
  SQL.
- `compararMisPrecios`, que marca cada fila con `alerta`.

### Domain

- `ComparacionOfertaDto.alerta: { umbral, diferenciaPct } | null` (aditivo).
- `ComparacionOfertaBase`: lo que devuelve el repositorio, sin la alerta.
- `AlertaPrecioCompetenciaDto`.

### API (aditiva)

| Endpoint | Campo nuevo |
|---|---|
| `GET /alertas/proveedor` | `preciosSobreCompetencia`: `[{ ofertaId, productoId, producto, formato, unidadesPorCaja, miPrecio, miPrecioPorUnidad, precioMasBajoPorUnidad, diferenciaPorUnidad, diferenciaPct, umbral, posicion, total }]` |
| `GET /ofertas/comparacion` | `alerta` en cada item |

El contrato de mobile está en `apps/mobile/API_CONTRACT.md`.

### Clientes

**Ecommerce:**

- El panel del proveedor suma el aviso "Precio" en "Requiere atención". Dice
  el producto, mi precio por unidad, la diferencia en $ y %, el más barato,
  el umbral y que la oferta se sigue mostrando.
- "Cómo se compara tu precio" marca la fila con el mismo aviso.

**Mobile:** la pestaña Alertas del distribuidor muestra "Tu precio está sobre
la competencia: <producto>" y lo suma al número de la pestaña. Incluye el
modelo, el parseo (tolerante si el campo no viene), el backend falso con la
misma regla y sus tests.

## Demo (seed)

No hizo falta cambiar el seed:

- **Los Andes** (`ventas@losandes.test`) tiene la alerta de la **Harina sin
  polvos de hornear**: $22.490 contra $20.990 de Valle Central. Son $1.500
  (7,1 %) sobre un umbral de $1.049.
- Su **Posta negra** ($12.490 contra $11.490 de FrigoSur) queda en el borde,
  con $1.000 de diferencia igual al umbral, y no avisa.
- Valle Central y FrigoSur no tienen alertas.

Está anotado en [cuentas de prueba](../desarrollo/CUENTAS-DE-PRUEBA.md).

## Tests

| Capa | Qué cubren |
|---|---|
| Application (`alerta-precio.test.ts`) | Umbral fijo contra relativo, borde igual sin alerta, sin competencia, el más barato, comparación por unidad, orden; `alertasProveedor` con la comparación y el umbral configurable |
| Backend | `alertas.test.ts` (nuevo): guardias, alerta del seed sin la posta del borde, umbral por env y su lectura; `/ofertas/comparacion` con `alerta` |
| Integración | El seed deja a Los Andes con la harina sobre los $1.000 y la posta en el borde |
| Angular | `dashboard.spec.ts` y `productos.spec.ts` |
| Flutter | Parseo con y sin el campo, regla del fake y widget de la pestaña Alertas |

## Archivos

| Capa | Archivos |
|---|---|
| Domain | `dtos/oferta.dto.ts`, `repositories/oferta.repository.ts` |
| Application | `use-cases/alerta-precio.ts` (+ test), `ofertas.use-cases.ts`, `panel-proveedor.use-cases.ts` (+ tests), `use-cases/index.ts` |
| Infrastructure | `repositories/oferta.repository.ts` (tipo), `test/checkout.repository.test.ts` |
| Backend | `lib/umbral-alerta-precio.ts`, `config/env.ts`, `routes/alertas/index.ts` (+ `alertas.test.ts`), `routes/ofertas/index.ts` (+ test), `README.md` |
| Ecommerce | `core/proveedor/panel-proveedor.service.ts`, `core/proveedor/ofertas-proveedor.service.ts`, `features/proveedor/dashboard.component.ts`, `productos.component.{ts,html,css}` y specs |
| Mobile | `lib/features/alertas/*`, `lib/core/fake/fake_panel_proveedor.dart`, tests, `API_CONTRACT.md` |
| Docs | `docs/decisiones/DECISIONES-CERRADAS.md`, `docs/desarrollo/CUENTAS-DE-PRUEBA.md`, `docs/epicas/EPICA-KAN-88-plataforma.md` |
