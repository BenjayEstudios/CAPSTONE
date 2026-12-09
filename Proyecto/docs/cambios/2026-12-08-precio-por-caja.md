# Precio por mayor: el precio de la oferta es el precio por caja

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** KAN-212

## Por qué

En Fase 2 el profesor marcó que "el precio unitario está mal: debe ser el
precio por mayor". El 2026-12-07 se cerró la decisión
([decisiones cerradas](../decisiones/DECISIONES-CERRADAS.md), "El precio de la
oferta es el precio por caja"):

- `oferta.precio_unitario` es el precio de **una caja**, el formato mayorista.
- `cantidad` se mide en cajas, y la orden cobra `precio_unitario × cantidad`.
  `planificarOrden` ya lo hacía así.
- Las apps muestran además el precio por unidad:
  `precio_unitario / unidades_por_caja`, con NULL o 0 tratado como 1.
- No hay tramos de precio por volumen.

El código ya cobraba por caja, pero el seed cargaba el precio de un bidón.
Las pantallas decían "c/u" sobre el precio de la oferta y el mínimo de compra
se medía en unidades.

## Qué cambió

### Regla única de precio por unidad

`packages/domain/src/dtos/oferta.dto.ts` agrega `unidadesDeCaja` y
`precioPorUnidad`:

- `precioPorUnidad = round(precio / unidades)`.
- Las unidades NULL o 0 cuentan como 1.

El ecommerce repite la misma regla en `shared/compra.ts` y mobile en
`lib/core/format/precio_caja.dart`, porque ninguno importa el dominio en
tiempo de ejecución.

### Mínimo de compra: en cajas

`minimo_compra` va en **cajas**. Se valida `cantidad >= minimo_compra`, igual
en `planificarOrden`, en el carro del ecommerce y en mobile, incluido su
backend falso.

Se eligió así porque el precio, el stock (`cajas_disponibles`) y la cantidad
ya van en cajas. Medir el mínimo en unidades obligaba a cada cliente a
convertir y a redondear. El filtro `maxMinimoCompra` del catálogo, donde
1 = "sin mínimo", sigue igual y ahora cuenta cajas.

Las ofertas del seed tienen mínimo 1, así que nada cambia para ellas. Si
alguna oferta cargada a mano tenía un mínimo pensado en unidades, hay que
revisarla.

### Comparar por unidad, no por caja

Dos proveedores pueden vender cajas de distinto tamaño. Por eso todo lo que
compara usa el precio por unidad:

- **Ficha (`GET /catalogo/productos/:id`):**
  - Las ofertas se ordenan por precio por unidad. Si hay empate, primero la
    caja más barata y después el id.
  - `precioNormalizado` divide además por `unidades_por_caja`.
- **Listado (`GET /catalogo/productos`):**
  - `proveedorMasBarato` es el de menor precio por unidad.
  - `orden=precio` y `orden=diferencia` usan el precio por unidad.
- **"Cómo se compara tu precio" (`GET /ofertas/comparacion`):**
  - `posicion` se calcula por unidad.
  - `precioMasBajo` es el precio por unidad más bajo llevado a mi caja.
  - `diferencia` es `miPrecio − precioMasBajo`. Cuando las cajas son del mismo
    tamaño, da lo mismo que antes.
- **Moderación por precio:**
  - `precio_referencia` sigue siendo **por unidad** (por formato), porque el
    tamaño de la caja lo decide cada proveedor.
  - El tope compara el precio por unidad (caja / unidades) contra
    referencia × (1 + tope %).
  - Cambiar `unidadesPorCaja` en una oferta publicada también pasa por el tope.
  - El detalle del caso dice "Precio por unidad $7.490 (caja de 10 a
    $74.900)…".
  - La etiqueta de la oferta en moderación dice "$X por caja (N un.)".

### API (aditiva, sin romper el contrato)

| Respuesta | Campos nuevos |
|---|---|
| `GET /catalogo/productos` (items) | `precioPorUnidadDesde`, `precioPorUnidadHasta`. `precioDesde` y `precioHasta` siguen siendo mínimo y máximo **por caja** |
| `GET /catalogo/productos/:id` (ofertas) | `precioPorUnidad` |
| `GET /carro`, `PUT /carro` (items) | `unidadesPorCaja`, `precioPorUnidad`, `minimoCompra` |
| `GET /ofertas`, `POST` y `PATCH /ofertas` (oferta) | `precioPorUnidad` |
| `GET /ofertas/comparacion` | `unidadesPorCaja`, `miPrecioPorUnidad`, `precioMasBajoPorUnidad`, `diferenciaPorUnidad` |
| `revisionPrecio` y el detalle de `409 PRECIO_SOBRE_TOPE` | `precioPorUnidad` y `precioMaximoPorCaja`; el 409 trae también `unidadesPorCaja`. `precioMaximo` es por unidad |

Contrato de mobile actualizado en `apps/mobile/API_CONTRACT.md`. No hubo
cambio de esquema ni migración.

### Seed y datos de prueba

**`src/db/seed/seed.ts`:**

- Precio de cada oferta = precio por unidad anterior × unidades por caja. El
  precio por unidad no cambia, así que nadie queda sobre el tope que no lo
  estuviera antes.
- Valle Central vende el aceite vegetal en **caja de 3**:

  | Proveedor | Caja | Precio por caja | Precio por unidad | Precio por litro |
  |---|---|---|---|---|
  | Los Andes | 4 bidones | $49.960 | $12.490 | $2.498/L |
  | Valle Central | 3 bidones | $38.670 | $12.890 | $2.578/L |

  La caja de Valle Central es más barata, pero el bidón de Los Andes sale $400
  menos y gana en el comparador. Es la demo de la diapositiva 13.
- Las cantidades de las 11 órdenes y del carro de El Fogón pasan a cajas
  razonables (1 a 3).
- El historial de precios queda por caja.
- Los eventos sintéticos eligen la oferta "más barata" por unidad.
- La palta de Las Palmas sigue sobre el tope: $7.490 por kg contra un máximo
  de $6.487.

**`datos-qa/generar.ts`:**

- Unidades por caja según el formato:
  - 10 kg o L o más: de a 1.
  - De 3 a 9 kg o L: de a 4.
  - Formatos chicos: 6 si es kg, 12 si es L.
  - Lo que se cuenta por unidad: cajas de 10 paquetes.
- Precio de la caja = precio por unidad × unidades.
- Cantidades de las órdenes en cajas.
- Se regeneraron `02-productos-y-ofertas.sql` y `03-ordenes.sql`. `01` y `04`
  no cambian.

**`DataBase/init/02-seed.sql`:** sigue en uso, como bootstrap del volumen
vacío de Docker. Ofertas a precio de caja y mínimos en cajas.

**`apps/backend/src/jobs/datos-de-prueba.ts`:** compras de menos cajas.

**Colección de Postman del flujo de compra:** elige por unidad y pide el
mínimo en cajas. Se regeneró con `generar-flujo-compra.mjs`.

### Clientes

**Ecommerce:**

- La ficha, el lado a lado, el carro y el checkout muestran "$X por caja
  (N unidades) · $Y c/u".
- El "Más bajo" y la diferencia son por unidad.
- El catálogo, la búsqueda y el inicio muestran "desde $Y c/u" y la
  diferencia por unidad.
- Formulario del proveedor (asignar y editar):
  - Pide **precio por caja** y **unidades por caja** y muestra el precio por
    unidad.
  - El tope aparece por unidad y por caja.
  - La posición se calcula por unidad.
  - El mínimo de compra se pide en cajas.
- `shared/formato.ts`: `precioPorUnidad` (el de kg/L) pasa a llamarse
  `precioPorMedida`, para no confundirlo con el precio por unidad de la caja.

**Admin-site:**

- Listado del catálogo: "Caja desde".
- Detalle de órdenes: "Cajas" y "Precio por caja".
- La ficha y la importación desde planilla aclaran que el precio de
  referencia es **por unidad**, no por caja. Lo mismo dice la ayuda de la
  plantilla.

**Mobile** (detalle en `apps/mobile/API_CONTRACT.md` y `README.md`):

- El carro pasa de "c/u" a "$X por caja (N un.) · $Y c/u".
- La ficha y el listado comparan por unidad.
- El mínimo de compra va en cajas.
- El backend falso usa el seed nuevo y los campos nuevos.

## Verificación

- `pnpm check-types`, `pnpm lint`, `pnpm test` y `pnpm build` en verde.
- Los tests de integración de infrastructure corrieron contra una base
  aparte (`cotizapp_kan212`) del mismo MySQL local, con el esquema copiado de
  `cotizapp`. Así no se pisó el seed que usan otros worktrees.
- **Para ver el cambio en local hay que recargar el seed**
  (`pnpm --filter @cotizapp/infrastructure db:seed`). Si no, los tests de
  integración fallan con los precios viejos.
- `flutter analyze` sin issues y `flutter test` en verde.

## Archivos

| Capa | Archivos |
|---|---|
| Domain | `dtos/oferta.dto.ts` (+ test), `dtos/catalogo.dto.ts`, `repositories/catalogo.repository.ts`, `repositories/carro.repository.ts`, `entities/analitica.entity.ts`, `tsconfig.json` (excluye tests) |
| Application | `catalogo.use-cases.ts`, `ofertas.use-cases.ts`, `carro.use-cases.ts`, `importar-productos.use-case.ts` y sus tests |
| Infrastructure | `repositories/catalogo.repository.ts`, `oferta.repository.ts`, `moderacion.repository.ts`, `db/seed/seed.ts`, `db/seed/catalogo.ts`, `datos-qa/*`, tests de integración |
| Backend | tests de rutas de catálogo, ofertas y carro, `jobs/datos-de-prueba.ts`, `README.md` |
| Ecommerce | `shared/compra.ts`, `shared/formato.ts`, modelos, ficha, catálogo, búsqueda, inicio, carro, checkout, pedidos, panel del proveedor (asignar y productos) y sus specs |
| Admin-site | catálogo (listado, ficha, importar) y órdenes |
| Mobile | `lib/core/format/precio_caja.dart`, catálogo, carro, órdenes, `lib/core/fake/*`, tests, `API_CONTRACT.md`, `README.md` |
| Base y docs | `DataBase/init/02-seed.sql`, `docs/arquitectura/MODELO-DE-DATOS.md`, `docs/decisiones/DECISIONES-CERRADAS.md`, `docs/desarrollo/CUENTAS-DE-PRUEBA.md`, colección de Postman |
