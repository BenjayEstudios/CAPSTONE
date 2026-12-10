# Módulo de inventario con lector de códigos de barras (MVP)

**Fecha:** 2026-12-10 · **Épica:** KAN-88 · **Ticket:** KAN-230

## Por qué

Muchos proveedores no tienen inventario digital y además venden en su local
([INCORPORACION-DE-PROVEEDORES.md](../negocio/INCORPORACION-DE-PROVEEDORES.md)).
Cotizapp solo necesita el **cupo** que el proveedor asigna
(`oferta.cajas_disponibles`), pero si el proveedor vende por fuera, el cupo
queda desfasado y aparece el riesgo de sobreventa. Este módulo le da un
inventario simple dentro de la misma plataforma: registra lo que llega, lo que
vende en su local y sus conteos, y con un botón deja el cupo igual al stock
real.

Es parte del plan **Empresa** propuesto en
[PLANES-DEL-PROVEEDOR.md](../negocio/PLANES-DEL-PROVEEDOR.md). Los planes no
existen en el sistema, así que la pantalla se marca "Plan Empresa · vista
previa" y **no hay cobro ni bloqueo por plan**. **No es requisito para
vender**: el marketplace funciona igual sin él, y nada del checkout, del pago
ni de la edición de ofertas cambia para quien no lo usa.

## Qué cambió

### Modelo de datos (migración `0006_kan230_inventario.sql`)

Dos tablas nuevas, con PK (sirven con `sql_require_primary_key=1`):

- `inventario_stock` — `(proveedor_id, producto_id)` UNIQUE, `cajas int unsigned`
  y `actualizado_en`.
- `inventario_movimiento` — solo inserción. Guarda `tipo` (`entrada`,
  `venta_local`, `venta_cotizapp`, `ajuste`), `cantidad` **con signo**,
  `cajas_resultantes`, `nota`, `orden_id`, `usuario_id` (NULL = el sistema) y
  `creado_en`. Tiene índice `(proveedor_id, creado_en)` y UNIQUE
  `(orden_id, tipo, proveedor_id, producto_id)`.

La migración la generó `pnpm db:generate` y solo crea estas dos tablas (sin
DDL a mano), así que se puede renumerar sin tocar su contenido. Detalle en
[MODELO-DE-DATOS.md](../arquitectura/MODELO-DE-DATOS.md#inventario-del-proveedor-kan-230)
y en `DataBase/dbDiagram.sql` (grupo "5.11 Inventario del proveedor").

**Al integrar (rama `integracion-kan227-230`) la migración quedó como `0006`.**
En la rama de KAN-230 se había generado como `0005_kan230_inventario.sql`, en
paralelo con la `0005_kan228_api_proveedores.sql` de KAN-228. Se dejó la de
KAN-228 como `0005`, se quitó la `0005` de inventario (SQL, snapshot y entrada
del journal) y, con los schemas de ambas presentes, `pnpm db:generate` produjo
`0006_kan230_inventario.sql` (el mismo SQL, solo las dos tablas de inventario)
con su `0006_snapshot.json` encadenado al de la `0005`. `0000`–`0006` aplican
limpias sobre una base vacía, y `DataBase/init/01-schema.sql` y `02-seed.sql`
se regeneraron con `generar-schema-init.sh --probar`. Una base local que ya
haya aplicado la `0005` de la rama `kan-230` (por ejemplo `cotizapp_kan230`)
no sirve para la rama integrada: hay que recrearla. El grupo del DBML pasó de
"5.10" a "5.11" porque "5.10" quedó para la integración de proveedores
(KAN-228).

### Decisiones

- **Cantidad con signo.** El movimiento guarda la variación real (+ entra,
  − sale) y el stock que dejó. Así el historial se suma solo y un ajuste
  muestra cuánto se corrigió. La API recibe el tipo y una cantidad positiva;
  en un ajuste, la cantidad es **lo contado**.
- **El stock nunca queda negativo.** Una venta en el local mayor que el stock
  responde `409 STOCK_INSUFICIENTE` y no escribe nada. Si el conteo real es
  otro, el proveedor registra un ajuste. La columna es `unsigned`, así que la
  base también lo impide. La excepción es la venta por Cotizapp: ya está
  cobrada y no se puede rechazar, así que descuenta lo que haya, deja el stock
  en 0 y la auditoría guarda cuántas cajas se pidieron (`cajasSolicitadas`).
- **Stock libre = stock − reservadas.** Las cajas de órdenes `pendiente_pago`
  ya salieron del cupo al confirmar el carro, pero siguen en bodega hasta el
  pago. "Igualar cupo" usa el stock libre; si usara el stock total, vendería
  dos veces esas cajas.
- **Igualar cupo pasa por la edición de ofertas.** `igualarCupo` llama a
  `actualizarOferta`: mismas validaciones, la fila de
  `oferta_precio_historial` con motivo "Igualar cupo al inventario" y,
  además, `auditoria_log`. Para eso `actualizarOferta` y
  `OfertaRepository.actualizar` aceptan una auditoría **opcional**. Si no se
  pasa, el comportamiento es el de antes: la ruta `PATCH /ofertas/:id` no
  cambió.
- **Productos del catálogo maestro.** Un producto en borrador cuenta como
  inexistente. Uno archivado no entra al inventario, pero el que ya estaba
  se puede seguir moviendo.
- **UPC-A ≡ EAN-13.** Hay lectores que leen como UPC-A (12 dígitos) un EAN-13
  que empieza en 0. La búsqueda prueba el código exacto y después su
  equivalente.
- **Permiso.** `publicar_precio_stock`, el mismo de las ofertas. No se agregó
  un permiso nuevo a la matriz `rol.permisos`.

### Venta por Cotizapp (descuento automático)

Al aprobarse un pago, `confirmarRetornoPago` llama a un nuevo hook opcional,
`alDescontarInventario`. Corre **después** de los documentos y los correos y
va en su propio `try/catch`: un error queda en el log y no cambia el resultado
del pago. La ruta de retorno lo conecta a `registrarVentasCotizapp`:

- registra `venta_cotizapp` solo para los productos que ese proveedor tiene
  en su inventario (fila en `inventario_stock`); a los demás no los toca;
- es idempotente: solo corre cuando el pago se aplica por primera vez,
  `ventasCotizappPendientes` excluye lo ya descontado y el UNIQUE de la tabla
  lo garantiza en la base;
- no lanza nunca: cada producto va por separado y un error queda en el log.

Lo que **no** hace todavía: devolver al inventario lo de un reembolso ni lo de
un envío cancelado.

### Backend

Casos de uso en `packages/application/src/use-cases/inventario.use-cases.ts`:

- `escanearCodigo`
- `registrarMovimientoInventario`
- `listarInventario`
- `listarMovimientosInventario`
- `igualarCupo`
- `registrarVentasCotizapp`
- `calcularVariacion`, la regla pura del stock.

El puerto es `InventarioRepository`, en `packages/domain`. La implementación
es `DrizzleInventarioRepository`, en `packages/infrastructure`, y las rutas
están en `apps/backend/src/routes/inventario/`.

### Cambios de API (nuevos, todos con `requireAuth` + `publicar_precio_stock`)

| Método y ruta | Cuerpo / query | Respuesta |
|---|---|---|
| `GET /inventario/codigo/:codigo` | EAN de 8 a 14 dígitos | `{ producto, cajas, reservadas, cupoLibre, actualizadoEn, oferta, diferencia }`; `404 CODIGO_NO_ENCONTRADO` si no está en el catálogo maestro |
| `POST /inventario/movimientos` | `{ productoId, tipo: entrada\|venta_local\|ajuste, cantidad, nota? }` | `201 { movimiento, stock }`; `409 STOCK_INSUFICIENTE` |
| `GET /inventario` | — | `{ items: [stock] }` |
| `GET /inventario/movimientos` | `?productoId&limite` (1-100, 30) | `{ items: [movimiento] }`, del más nuevo al más viejo |
| `POST /inventario/productos/:id/igualar-cupo` | `{ cajas? }` (sin cajas = stock libre) | `{ oferta, stock }`; `409 SIN_INVENTARIO`, `404 OFERTA_NO_ENCONTRADA`, `409 CUPO_SOBRE_STOCK` |

`diferencia = cupo de la oferta − stock libre`. Si es mayor que 0, el cupo
está sobre el stock real. Vale `null` si el producto no tiene oferta o si el
cupo no tiene cifra. Siempre se opera sobre la organización de la sesión: el
inventario de otro proveedor nunca se ve, y una cuenta que no es de
proveedor recibe `403 SOLO_PROVEEDORES`.

Ejemplo:

```bash
curl -X POST $API/inventario/movimientos -H "authorization: Bearer $TOKEN" \
  -H content-type:application/json -d '{"productoId":1,"tipo":"entrada","cantidad":25,"nota":"Factura 4512"}'
# 201 {"movimiento":{"tipo":"entrada","cantidad":25,"cajasResultantes":25,...},"stock":{"cajas":25,"cupoLibre":25,"oferta":{"cajasDisponibles":40,...},"diferencia":15}}
```

### Panel del proveedor (ecommerce)

Pestaña **Inventario** (`/proveedor/inventario`) con la insignia "Empresa".
La página dice "Plan Empresa · vista previa".

- **Escaneo.** El campo de escaneo queda siempre enfocado, porque un lector
  USB o Bluetooth escribe como un teclado y termina con Enter. Si el foco
  está fuera de un campo, cualquier dígito vuelve a él. También se puede
  tipear el código a mano.
- **Producto leído.** Al leer un código se muestran el producto, su stock y
  su cupo. Se elige entrada, venta en local o ajuste (conteo) y la cantidad
  en cajas, con atajos 1, 2, 5, 10 y 24. Escanear otra vez el mismo producto
  suma una caja, lo que sirve para contar caja por caja. Antes de registrar
  se ve con cuántas cajas queda.
- **Stock y cupo.** Una tabla muestra en bodega, reservadas, cupo de
  Cotizapp y comparación ("Cupo N sobre el stock", "Igualado"). "Igualar
  cupo" propone el stock libre y acepta una cifra menor. "Registrar" elige
  el producto sin escanearlo.
- **Historial y errores.** Se listan los últimos 30 movimientos. Un código
  que no está en el catálogo muestra un mensaje que explica qué hacer.

Archivos: `features/proveedor/inventario.component.{ts,html,css}`,
`inventario.spec.ts`, `core/proveedor/inventario.service.ts`, la ruta en
`app.routes.ts` y la pestaña en `panel-proveedor.component.ts` (campo
opcional `plan` en `PESTANAS_PROVEEDOR`). Sigue el tema Laguna
([diseno/IDENTIDAD-VISUAL.md](../diseno/IDENTIDAD-VISUAL.md)).

## Datos para la demo (cargar EAN)

Los productos del seed no tienen EAN, y **el seed no se cambió**. Para la demo
hay que cargar códigos a algunos productos:

1. **Admin-site.** El editor del catálogo (`Catálogo` → ficha del producto)
   ya tiene el campo **EAN** (8 a 14 dígitos, único; un duplicado muestra
   "EAN ya existente"). No hizo falta tocar el admin-site.
   **Ojo:** editar un producto *publicado* exige que tenga imagen principal
   (regla de KAN-116/117). En una base recién sembrada los productos no
   tienen fotos y el guardado responde "No se puede publicar: falta imagen
   principal". En QA y en la demo sí las tienen (`fotos:off`, ver
   [FOTOS-DE-PRODUCTOS.md](../desarrollo/FOTOS-DE-PRODUCTOS.md)).
2. **Base local sin fotos.** Se cargan directo en la base local. **Nunca**
   en QA ni en Aiven:

   ```sql
   UPDATE producto SET ean = '2001000000012' WHERE id = 1;  -- Aceite vegetal maravilla
   UPDATE producto SET ean = '2001000000029' WHERE id = 3;  -- Arroz grado 1
   UPDATE producto SET ean = '2001000000036' WHERE id = 5;  -- Harina sin polvos de hornear
   ```

**Qué códigos usar.** Estos son **códigos de prueba, no reales**: el prefijo
GS1 `20`–`29` está reservado para uso interno, así que nunca choca con un
producto real, y el dígito verificador es válido. Se pueden imprimir como
EAN-13 en cualquier generador y leerlos con el lector. No se cargaron EAN
reales de productos chilenos porque no se verificaron. Si se quieren usar
reales, hay que sacarlos del envase o de Open Food Facts verificando marca y
formato exactos.

**Recorrido sugerido:**

1. Entrar como `ventas@losandes.test` → Panel → Inventario.
2. Escanear `2001000000012`, registrar una entrada de 25 y una venta en
   local de 3.
3. "Igualar cupo".
4. Comprar 2 cajas del aceite como `compras@elfogon.test` y pagar. Aparece
   la venta Cotizapp en el historial.

## Cómo se probó

- **Tests:** `pnpm lint`, `pnpm check-types` y `ng build` del ecommerce, en
  verde. Además:
  - vitest de `application`: 15 tests nuevos de inventario y 1 de pagos;
  - `backend`: 5 de rutas;
  - `infrastructure`: 6 de integración del repositorio contra MySQL local y
    1 de la auditoría opcional de ofertas;
  - Karma del ecommerce: 6 de la página.
  
  Todas las suites completas pasan (domain 7, application 404, infrastructure
  158, backend 176, ecommerce 155).
- **Prueba real.** Base local `cotizapp_kan230` con las migraciones y el
  seed, backend en `:8130` con `PASARELA=simulada`. Se ejercitó por curl:
  - escaneo (200), código inexistente (404) y comprador sin permiso (403);
  - entrada 25, venta local 3, venta 100 (409) y ajuste a 20;
  - Valle Central ve su inventario vacío;
  - igualar cupo a 30 da 409; al stock libre deja la oferta de 40 en 20 y
    deja la fila en el historial;
  - comprar 2 cajas deja 2 reservadas y cupo 18;
  - pagar (retorno simulado, dos veces) deja la orden pagada y **una sola**
    `venta_cotizapp` de −2 (stock 18);
  - las cinco filas de `auditoria_log` quedaron escritas.

## Lo que queda para después

- **Cámara del celular** como lector en la app mobile. Necesita una
  dependencia nativa de escaneo, fuera de este MVP.
- **Gating y cobro por plan.** Hoy cualquier proveedor ve la pestaña.
- **Devoluciones al inventario.** Reembolsos y envíos cancelados no reponen
  stock.
- **Agregar productos sin EAN.** Hoy el primer movimiento de un producto
  necesita escanearlo; un buscador por nombre lo resolvería.
- **Igualar cupo automático o masivo.** Por ejemplo, al registrar una venta
  en el local, o todos los productos de una vez.
- **Exportar el inventario** (Excel), en línea con KAN-227.
- ~~**Regenerar los archivos de init.**~~ Hecho al integrar: ver arriba
  (migración `0006`).
