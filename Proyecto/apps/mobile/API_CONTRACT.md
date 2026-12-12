# Contrato de API — app mobile

Endpoints de `apps/backend` que usa `apps/mobile`. Cada feature tiene dos
datasources detrás de la misma interfaz: el **fake** (default,
`USE_FAKES=true`, datos del seed en `lib/core/fake/`) y el **remoto**, que
llama exactamente lo que dice este archivo. Para pasar a la API real basta
`--dart-define=USE_FAKES=false`; no se tocan pantallas.

Estado: ✅ existe en el backend (forma real, sacada de `apps/backend/src/routes/**`
y `packages/application`) · ⏳ falta (especificado acá; la app usa el fake).

> **Login**: compradores y distribuidores entran con
> [`POST /auth/login`](#-post-authlogin--kan-126) (KAN-144); `POST /auth/admin/login`
> es solo para el admin-site. `POST /auth/login` también acepta cuentas
> internas: es la app la que decide qué roles admite (`Perfil.desdeRol`).
>
> **Verificado contra el backend real (2026-11-21, KAN-201):** los 15 endpoints
> del índice responden 200 (202 en `/eventos/lote`) con comprador y
> distribuidor, con las claves que describe este archivo; ver
> [la bitácora](../../docs/cambios/2026-11-21-mobile-endpoints-verificados-contra-la-api.md).

## Índice

| Endpoint | Estado | Lo usa |
|---|---|---|
| `GET /health-check` | ✅ | Conexión |
| `GET /categorias` | ✅ | Catálogo (KAN-127) |
| `POST /auth/login` | ✅ | Login (KAN-126) |
| `GET /auth/me` | ✅ | Validar la sesión guardada al abrir la app (KAN-126) |
| `GET /catalogo/productos` | ✅ | Inicio, listado y búsqueda (KAN-127, 128) |
| `GET /catalogo/productos/:id` | ✅ | Ficha con comparador (KAN-129) |
| `GET /carro` · `PUT /carro` | ✅ | Carro (KAN-130) |
| `GET /carro/opciones-entrega` | ✅ | Checkout (KAN-131, KAN-95) |
| `GET /comunas` | ✅ | Checkout (KAN-131, KAN-95) |
| `POST /carro/confirmar` | ✅ | Checkout (KAN-131) |
| `GET /pagos/metodos` | ✅ | Selector de pasarela en el checkout (KAN-233) |
| `POST /ordenes/:id/pago` | ✅ Webpay y PayPal, con vuelta a la app; `pasarela` opcional (KAN-233) | Checkout y pago (KAN-131, KAN-95, KAN-148, KAN-233) |
| `GET /ordenes` · `GET /ordenes/:id` | ✅ + campos ⏳ | Mis pedidos (KAN-132), órdenes vigentes (KAN-136) |
| `PATCH /ordenes/envios/:id/estado` | ✅ | Órdenes vigentes (KAN-136); con `envioCourier` al despachar (KAN-215) |
| `GET /ordenes/envios/:id/seguimiento` | ✅ | Seguimiento del courier en el detalle del pedido (KAN-215) |
| `GET /despachos/cotizar` | ✅ (app aún no lo usa) | Cotización referencial del courier (KAN-215) |
| `POST /ordenes/envios/:id/calificacion` | ✅ | Mis pedidos (KAN-132, KAN-99) |
| `GET /estadisticas/proveedor/ventas` | ✅ | Estadísticas de venta (KAN-133, KAN-101) |
| `GET /estadisticas/proveedor` | ✅ | Visitas y conversión (KAN-134) |
| `POST /eventos/lote` | ✅ | Vistas, búsquedas y clicks del comprador (KAN-134) |
| `GET /calificaciones/recibidas` | ✅ | Calificaciones recibidas (KAN-135, API en KAN-200) |
| `GET /alertas/proveedor` | ✅ | Alertas (KAN-137, KAN-101) |
| `GET /ofertas` · `PATCH /ofertas/:id` | ✅ | Mis ofertas: pausar, reanudar, cupo y precio por caja (KAN-229, API de KAN-146) |
| `POST /ofertas/importar-ia?simular=` | ✅ | Cargar lista con IA desde Mis ofertas: foto, galería, PDF o texto (KAN-236, en la app desde el 2026-12-12) |
| `POST /auth/recuperar` | ✅ | "¿Olvidaste tu contraseña?" (2026-12-12) |
| `GET /cuenta/perfil` · `PATCH /cuenta/perfil` | 🆕 | Mi perfil (2026-12-12) |
| `POST /cuenta/contrasena` | 🆕 | Cambiar contraseña (2026-12-12) |
| `GET /proveedor/documentos` | ✅ + campos 🆕 | Documentos de la empresa y pantalla en revisión (2026-12-12) |
| `GET /liquidaciones/anticipada[?envios=]` · `POST /liquidaciones/anticipada` | 🆕 | Depósito anticipado con selección de entregas; el POST crea una solicitud que aprueba el admin (2026-12-12) |
| `POST /liquidaciones/anticipada/solicitudes/:id/cancelar` | 🆕 | Cancelar la solicitud de depósito anticipado pendiente (2026-12-12) |
| `GET /proveedor/ventas/resumen` | 🆕 | Badge "por preparar" y aviso de orden nueva (2026-12-12) |
| `GET /proveedor/ventas/:envioId` | 🆕 | Detalle de la orden del distribuidor (2026-12-12) |
| `POST /proveedor/ventas/:envioId/anular` | 🆕 | Anular productos con motivo (2026-12-12) |

🆕 = definido en los contratos del agente backend del 2026-12-12 (detalle en
[Endpoints del 2026-12-12](#endpoints-del-2026-12-12)); existe en QA cuando
se despliegue ese backend. Mientras, la app cae a lo anterior donde puede.

## Convenciones

- **Base URL**: local `http://localhost:8000` (emulador Android:
  `http://10.0.2.2:8000`); producción `http://<APP_DOMAIN>/api` (nginx quita
  el prefijo `/api`, ver `infra/nginx/snippets/api-proxy.conf`).
- **JSON en camelCase**, salvo `/eventos`, que va en snake_case como las
  columnas (así lo define `eventoEntradaSchema`).
- **Montos**: enteros en CLP. **Fechas**: ISO 8601 (`2026-10-20T20:40:00.000Z`);
  los rangos de estadísticas usan `AAAA-MM-DD`.
- **Auth**: `Authorization: Bearer <JWT>` con claims `sub`, `organizacionId`,
  `rol` (`plugins/auth.ts`).
- **Errores** (`lib/error-handler.ts`):

  ```json
  { "error": { "code": "PRECIO_CAMBIO", "message": "El precio de algunas ofertas cambio", "detalle": { "lineas": [] } } }
  ```

  La app decide por status (401 vuelve al login, 403 sin permiso, 404 no
  encontrado, 400/409/422 validación) y por `code` para el texto: los
  `message` del backend van sin tildes y pensados para desarrolladores, así
  que las pantallas traducen los `code` conocidos y usan `detalle` cuando
  existe.
- **Precio por mayor (KAN-212)**: `precioUnitario` de una oferta es el precio
  de **una caja** (el formato mayorista) y `cantidad` (carro y órdenes) va en
  cajas: la línea cobra `precioUnitario × cantidad`. El precio por unidad es
  `round(precioUnitario / unidadesPorCaja)`, con `unidadesPorCaja` `null` o
  `0` tratado como 1. Las comparaciones entre proveedores ("más barato",
  orden por precio, diferencia) se hacen **por unidad**, porque dos
  proveedores pueden vender cajas de distinto tamaño. `minimoCompra` se mide
  en **cajas** (`cantidad >= minimoCompra`). `producto.precioReferencia` es
  por unidad (por formato). La app muestra "$X por caja (N un.) · $Y c/u"
  (`lib/core/format/precio_caja.dart`).

---

## ✅ `GET /health-check`

Público. `{ "status": "ok", "timestamp": "2026-10-23T15:00:00.000Z" }`

## ✅ `GET /categorias`

Público. Lista plana del árbol de 2 niveles; la app descarta las `oculta`.

```json
[{ "id": 8, "padreId": 1, "nombre": "Aceites", "slug": "aceites", "orden": 1, "estado": "activa" }]
```

## ✅ `POST /auth/login` — KAN-126 (implementado en KAN-144)

Login de comprador y distribuidor. Mismas reglas que `loginAdmin`
(`packages/application/src/use-cases/login-admin.use-case.ts`: bcrypt,
mensaje genérico, 2FA TOTP solo para internos) **sin** exigir organización
interna: acepta organizaciones `cliente` y `proveedor`. La app decide el
perfil por `organizacion.tipo` (`cliente` → comprador, `proveedor` →
distribuidor; el código de rol no importa) y rechaza por su cuenta las
organizaciones internas.

Request: `{ "email": "compras@elfogon.test", "clave": "Cotizapp.2026" }`

Response `200`: la misma forma que `/auth/admin/login` (`UsuarioSesionDto`)
**más el objeto `organizacion`**, que la app necesita para el saludo y la
cuenta:

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "usuario": {
    "id": 8,
    "nombre": "Compras El Fogón",
    "email": "compras@elfogon.test",
    "organizacionId": 6,
    "rol": "comprador",
    "permisos": { "ver_ordenes_propias": "total" },
    "organizacion": { "id": 6, "nombre": "El Fogón", "tipo": "cliente", "estado": "activa" }
  }
}
```

- `organizacion.nombre` = `nombre_fantasia` (o `razon_social` si es NULL).
- `organizacion.estado` (KAN-259, aditivo): `activa | en_revision | suspendida`.
  Un distribuidor con la organización `en_revision` **sí entra** (200), pero la
  API le responde `403 PROVEEDOR_EN_REVISION` en todo salvo documentos y perfil,
  que se suben desde la web. La app no le muestra el shell del distribuidor:
  lo manda a `/en-revision` ("Tu cuenta está en revisión. Sube tus documentos
  desde la web en cotizapp.duckdns.org", con **Cerrar sesión**). Sin el campo
  (backend anterior o sesión guardada antes), la app asume `activa`.
- Errores: `401 CREDENCIALES_INVALIDAS` (email o clave), `403 USUARIO_NO_ACTIVO`
  (usuario `suspendido`, organización `suspendida`, o cliente/interna no
  `activa`; el usuario `invitado` entra y su primer acceso lo activa),
  `400 VALIDACION`; `403` si el usuario no es de una organización cliente. Sin `POST /auth/logout`: el JWT no guarda estado.

## ✅ `GET /auth/me` — KAN-126

Cualquier token activo (`requireAuth`). Al abrir la app, la sesión guardada
se restaura al tiro y después se valida con este endpoint (el token va
explícito en el header): `401` → vuelve al login (el JWT dura 8 h); `200` →
refresca `nombre`, `email` y `rol`; sin red → sigue con lo guardado.

Response `200`: el mismo `usuario` del login (`UsuarioSesionConOrgDto`), sin token:
`{ "id": 8, "nombre": "...", "email": "...", "organizacionId": 6, "rol": "comprador", "permisos": {}, "organizacion": { "id": 6, "nombre": "El Fogón", "tipo": "cliente", "estado": "activa" } }`.
Si `id` u `organizacionId` no calzan con la sesión guardada, se descarta.
`organizacion` existe desde el 2026-12-08 (aditivo): la app refresca con ella
el nombre de la organización guardada; si el `id` no calza o el `tipo` ya no da
el mismo perfil, descarta la sesión. Sin el campo, usa la guardada.
`organizacion.estado` (KAN-259) también se refresca: si aprobaron al
distribuidor en revisión, al abrir la app pasa de `/en-revision` a su inicio
(y al revés si la organización volvió a revisión). Sin `estado`, se mantiene el
guardado.

## ✅ `GET /catalogo/productos` — KAN-127, KAN-128 (implementado en KAN-145)

Público. **No es** `GET /productos`, que ya existe como listado de
administración (exige `crear_producto` y devuelve fichas sin precios). Este es
el catálogo del comprador: cada producto con el rango de precios de sus
ofertas visibles. **Oferta visible** = `oferta.estado = 'publicada'` y
`organizacion.estado = 'activa'`. Producto sin ofertas visibles no aparece.

| Param | Regla |
|---|---|
| `q` | Busca en `nombre` (FULLTEXT `ix_producto_nombre_fulltext`) y `marca`, sin mayúsculas ni tildes |
| `categoriaId` | Esa categoría **y sus subcategorías** |
| `plazoMaxHoras` | Solo cuentan ofertas con `plazo_horas <= N` |
| `maxUnidadesPorCaja` | Solo cuentan ofertas con `unidades_por_caja <= N` ("caja chica", la app manda 6) |
| `orden` | `relevancia` (default), `precio` (precioPorUnidadDesde asc), `diferencia` (precioPorUnidadHasta − precioPorUnidadDesde desc, solo productos con 2+ ofertas), `nombre` |
| `pagina` / `porPagina` | Default `1` / `20` |

Agregados en KAN-90/91 (opcionales, la app puede ignorarlos): `maxMinimoCompra`, `conRetiro=true`, `marca`; cada item trae `proveedorMasBarato: { id, nombre }` y la respuesta `marcas: [{ marca, productos }]`.

Agregados en KAN-212: `precioDesde`/`precioHasta` son el rango del **precio
por caja**; `precioPorUnidadDesde`/`precioPorUnidadHasta` (enteros) son el
rango del **precio por unidad**, que es el que la app muestra y compara.
`proveedorMasBarato` es el de menor precio por unidad. `maxMinimoCompra` va
en cajas. Si un backend viejo no manda los campos por unidad, la app usa los
de la caja.

Los filtros de plazo y caja se aplican **por oferta**: el producto aparece si
al menos una cumple, y los campos de precio se calculan solo con esas.

```json
{
  "items": [{
    "id": 1, "sku": "ACE-0001", "nombre": "Aceite vegetal maravilla", "marca": "Belmont",
    "formato": "Bidón 5 L", "contenido": 5, "unidad": "L", "categoriaId": 8, "imagenUrl": null,
    "precioDesde": 38670, "precioHasta": 49960, "precioPorUnidadDesde": 12490, "precioPorUnidadHasta": 12890,
    "ofertas": 2, "plazoMinHoras": 24, "proveedorMasBarato": { "id": 2, "nombre": "Los Andes Food Service" }
  }],
  "total": 17, "pagina": 1, "porPagina": 50
}
```

`contenido` como number (`decimal` llega como string desde mysql2: convertir).
El inicio pide `?orden=diferencia&porPagina=5`.

## ✅ `GET /catalogo/productos/:id` — KAN-129 (implementado en KAN-145)

Público. Ficha con todas las ofertas visibles ordenadas por `precioPorUnidad`
asc (desempate `precioUnitario`, `id`; KAN-212).
`?origen=catalogo|busqueda|directo` se acepta, pero el `vista_producto`
**no** se registra acá: lo manda la app por `/eventos/lote` (registrarlo en
los dos lados lo contaría doble).

```json
{
  "id": 1, "sku": "ACE-0001", "nombre": "Aceite vegetal maravilla", "marca": "Belmont",
  "formato": "Bidón 5 L", "contenido": 5, "unidad": "L", "categoriaId": 8, "imagenUrl": null,
  "descripcion": null, "precioReferencia": 12990,
  "categoria": { "id": 8, "nombre": "Aceites", "padre": { "id": 1, "nombre": "Abarrotes" } },
  "ofertas": [{
    "id": 1, "precioUnitario": 49960, "unidadesPorCaja": 4, "precioPorUnidad": 12490,
    "cajasDisponibles": 40, "minimoCompra": 1,
    "plazoHoras": 24, "modalidadEntrega": "ambos", "notasCliente": null,
    "precioNormalizado": { "valor": 2498, "por": "L" },
    "proveedor": {
      "id": 2, "nombre": "Los Andes Food Service", "entregasATiempoPct": 96.5,
      "despachoGratisDesde": 150000, "costoDespacho": 4990,
      "zona": { "comuna": "Quilicura", "region": "Metropolitana de Santiago" },
      "calificacion": { "promedio": 4.67, "cantidad": 6 }
    }
  }]
}
```

- `precioUnitario`: precio de una caja. `precioPorUnidad` (agregado en
  KAN-212): `round(precioUnitario / unidadesPorCaja)`; la app lo recalcula con
  la misma regla, así que funciona también sin el campo.
- `precioNormalizado` (agregado en KAN-145, corregido en KAN-212):
  `precioUnitario / unidadesPorCaja / contenido`, por kg, L o unidad; `null`
  si el producto no declara contenido.
- `minimoCompra`: en cajas (KAN-212).
- `imagenAtribucion` (agregado en KAN-222, opcional): origen y licencia de la
  imagen principal cuando no es propia, p. ej. `{ "fuente": "Open Food Facts",
  "autor": "...", "licencia": "CC BY-SA 3.0", "licenciaUrl": "https://...",
  "urlFuente": "https://world.openfoodfacts.org/product/<ean>" }` (`autor` y
  las URL pueden faltar). `null` o ausente si la foto es propia. La app la
  muestra bajo la foto (`AtribucionFoto`) **solo si trae `licenciaUrl`** (las
  CC BY-SA de Open Food Facts, que exigen la atribución), igual que la web;
  las fotos referenciales (Jumbo.cl, Unsplash) no traen `licenciaUrl` y no
  muestran nada. El `autor` igual a la `fuente` no se repite.
- `proveedor.costoDespacho`: tarifa de `proveedor_cobertura` para la comuna
  del comprador (con token de comprador; si no, la de su región, y sin sesión
  la RM). `null` si el proveedor no despacha a esa región.
- `proveedor.zona` (agregado en KAN-92): comuna y región de la dirección del
  distribuidor; `null` si no tiene dirección.
- `proveedor.calificacion` = `CalificacionRepository.resumenPorProveedor`.
- `404 PRODUCTO_NO_ENCONTRADO`.

## ✅ `GET /carro` · `PUT /carro` — KAN-130

Token de usuario de organización `cliente` (`403` si no). `PUT` reemplaza
todos los ítems (`reemplazarCarroSchema`):

```json
{ "items": [{ "ofertaId": 17, "cantidad": 2, "precioVisto": 13080 }] }
```

Respuesta de ambos (`detalleItems` en `carro.use-cases.ts`):

```json
{
  "id": 1, "estado": "abierto", "actualizadoEn": "2026-10-23T12:00:00.000Z",
  "items": [{
    "ofertaId": 17, "cantidad": 2, "precioVisto": 13080, "precioActual": 13080,
    "productoId": 9, "nombreProducto": "Leche entera", "formato": "Caja 1 L",
    "proveedorId": 2, "disponible": true, "cajasDisponibles": 20,
    "unidadesPorCaja": 12, "precioPorUnidad": 1090, "minimoCompra": 1
  }]
}
```

Errores de `PUT`: `400 ITEM_DUPLICADO`, `404 OFERTA_NO_ENCONTRADA`,
`409 OFERTA_NO_DISPONIBLE` (`detalle.ofertaIds`). La app completa cada línea
con la ficha del catálogo (nombre del proveedor, plazo, mínimo, despacho,
ahorro). `cantidad`, `precioVisto` y `precioActual` son por caja;
`unidadesPorCaja`, `precioPorUnidad` (del `precioActual`) y `minimoCompra`
(en cajas) se agregaron en KAN-212 y son `null` si la oferta ya no existe.
Si una línea pide más cajas que `cajasDisponibles`, la app la marca y no deja
pagar hasta ajustar.

## ✅ `GET /carro/opciones-entrega` — KAN-131, KAN-95

Token cliente. Direcciones guardadas de la organización y puntos de retiro
de los proveedores (los ids que piden `direccionId` y `retiros` de
`POST /carro/confirmar`).

```json
{
  "direcciones": [{
    "id": 6, "calle": "Av. Irarrázaval", "numero": "3450", "complemento": "Local 2",
    "referencia": "Entrada de proveedores por calle lateral", "comunaId": 20, "comuna": "Ñuñoa",
    "region": "Metropolitana de Santiago", "regionCodigo": "13"
  }],
  "puntosRetiro": [{
    "id": 1, "proveedorId": 2, "nombre": "Bodega Quilicura",
    "horario": "Lun a Vie 08:00-17:00, Sáb 09:00-13:00",
    "direccion": "Av. Presidente Eduardo Frei Montalva 9650, Bodega 12, Quilicura"
  }],
  "coberturas": [
    { "proveedorId": 2, "comunaId": null, "regionCodigo": "13", "costoDespacho": 4990, "plazoHoras": 24 },
    { "proveedorId": 3, "comunaId": 23, "regionCodigo": "13", "costoDespacho": 2990, "plazoHoras": 48 }
  ]
}
```

Direcciones: las de la organización del token (la de su ficha y las usadas
en sus órdenes, incluidas las creadas con `direccion` en un checkout
anterior). Puntos de retiro: los activos de los proveedores del carro abierto.

`coberturas` y `regionCodigo` son aditivos (KAN-109): las zonas de despacho
de los proveedores del carro. Un proveedor despacha a una dirección si tiene
una zona con su `comunaId` o, si no, una con `comunaId: null` y su
`regionCodigo`; vale el costo de esa zona (gratis desde el
`despachoGratisDesde` del proveedor). Es la misma regla con la que
`POST /carro/confirmar` responde `409 SIN_COBERTURA`: sirve para no
ofrecer despacho a una comuna no cubierta.

## ✅ `GET /comunas` — KAN-131, KAN-95

Público. Para escribir una dirección nueva:
`[{ "id": 20, "nombre": "Ñuñoa", "regionCodigo": "13", "regionNombre": "Metropolitana de Santiago" }]`

## ✅ `POST /carro/confirmar` — KAN-131

Token cliente. Body (`confirmarCarroSchema`):

```json
{
  "direccionId": 6,
  "retiros": [{ "proveedorId": 2, "puntoRetiroId": 1 }],
  "requiereFactura": false
}
```

o `"direccion": { "comunaId": 23, "calle": "Av. Providencia", "numero": "2000" }`
en vez de `direccionId`. Respuesta `201`: orden `pendiente_pago`, un envío
por proveedor:

```json
{
  "ordenId": 12, "codigo": "CM-90012", "estado": "pendiente_pago",
  "subtotal": 67170, "costoDespachoTotal": 12980, "total": 80150,
  "envios": [{ "proveedorId": 2, "modalidad": "retiro", "plazoHoras": 24, "costoDespacho": 0, "subtotal": 21800, "lineas": [] }]
}
```

Errores `409` en este orden (`planificarOrden`): `CARRO_VACIO`,
`OFERTA_NO_DISPONIBLE`, `PRECIO_CAMBIO`, `MINIMO_COMPRA`, `SIN_STOCK`,
`PROVEEDOR_NO_DISPONIBLE`, `RETIRO_NO_DISPONIBLE`, `MODALIDAD_NO_DISPONIBLE`,
`SIN_COBERTURA`; `400 DIRECCION_REQUERIDA`. `MINIMO_COMPRA` compara
`cantidad` (cajas) con `minimoCompra` (cajas) desde KAN-212. Nombre, RUT y correo que pide el
checkout **no** van en el body (el schema no los acepta): la factura sale de
los datos de la organización.

## ✅ `GET /pagos/metodos` — KAN-233

Público (sin sesión). Las pasarelas habilitadas, en orden de preferencia; la
por defecto es la primera:

`{ "metodos": [{ "codigo": "webpay", "nombre": "Webpay Plus" }, { "codigo": "paypal", "nombre": "PayPal" }], "porDefecto": "webpay" }`

`codigo` es `webpay`, `paypal` o `simulada` (nombre "Pago de prueba"). Con una
sola pasarela configurada, la lista trae un elemento.

En la app: con tarjeta y más de una pasarela, el paso 3 del checkout muestra
**Pagar con** (un chip por pasarela, preseleccionada `porDefecto`) y la elegida
va como `pasarela` en `POST /ordenes/:id/pago`. Con una sola, o si esta
lectura falla (backend anterior, sin red), no hay selector ni `pasarela` en el
body: queda como antes. Los reintentos (resultado del pago, Mis pedidos,
detalle del pedido) van sin `pasarela`. El fake declara Webpay Plus y PayPal;
las dos siguen pagando en la pasarela simulada de la app.

## ✅ `POST /ordenes/:id/pago` — KAN-95 (Webpay Plus o PayPal; KAN-148)

Token cliente dueño de la orden. Crea la transacción en la pasarela activa
(`PASARELA=paypal|webpay`) por el total de la orden y guarda el token en
`orden.referencia_pasarela`.

Request: `{ "medioPago": "tarjeta", "urlRetorno": "cotizapp://app/comprador/pedidos/12/pago", "pasarela": "paypal" }`
(`pasarela` opcional desde KAN-233: uno de los códigos de `GET /pagos/metodos`;
sin él, la por defecto. Una no habilitada responde
`400 PASARELA_NO_HABILITADA`, y la app muestra "Ese medio de pago ya no está
disponible. Reintenta el pago." en la pantalla de resultado.)
(`medioPago` default `tarjeta`; `transferencia` y `linea_credito` responden
`409 MEDIO_PAGO_NO_DISPONIBLE`, ver decisión abierta 16). `urlRetorno` es
opcional y **solo marca el pago como iniciado desde la app** si empieza
exactamente con `cotizapp://app/` (ver "Vuelta a la app" abajo). El backend
nunca redirige a ese valor; cualquier otro `urlRetorno` se ignora sin error.

Response `201`:
`{ "ordenId": 12, "codigo": "CM-90012", "total": 80150, "pasarela": "webpay", "urlPago": "https://webpay3gint.transbank.cl/webpayserver/initTransaction", "token": "01ab…", "metodo": "POST" }`

La respuesta trae `metodo`: `"POST"` (Webpay, el default si falta) o `"GET"`
(PayPal). Con **`"GET"`** el cliente solo abre `urlPago` (URL de aprobación de
PayPal; en la app, `launchUrl`) y no envía nada más; `token` es el id de la
orden de PayPal. PayPal vuelve a `GET /pagos/paypal/retorno` (público), que
hace lo mismo que el retorno de Webpay y redirige igual. Con `"POST"`, el
cliente envía `token_ws=<token>` a `urlPago` con un **formulario POST**
(así lo pide Transbank). Webpay devuelve al comprador a
`GET|POST /pagos/webpay/retorno` en el backend (público), que confirma la
transacción, deja la orden `estado = pagada`, `estadoPago = pagado`,
`medioPago = tarjeta` y `pagadoEn` (o `estadoPago = fallido` si se rechazó o
anuló; la orden sigue `pendiente_pago` y se puede reintentar), emite los
documentos tributarios y redirige (303) a
`ECOMMERCE_URL/checkout/resultado?orden=12&pago=aprobado|rechazado|anulado|error`.
Cada reintento crea otra transacción (la orden de compra lleva un sufijo).
Errores: `409 ORDEN_YA_PAGADA`, `404 ORDEN_NO_ENCONTRADA`.

### ✅ Pago desde la app y vuelta a la app (2026-12-08)

La app no puede hacer el formulario POST de Webpay con `launchUrl` (solo abre
con GET), y el retorno del navegador tiene que volver a la app y no al
ecommerce:

1. La app llama `POST /ordenes/:id/pago` con
   `urlRetorno: "cotizapp://app/comprador/pedidos/<id>/pago"`. El backend
   agrega `?origen=app` a la `return_url` de la pasarela (Webpay y PayPal);
   no hay columnas nuevas.
2. Según `metodo`:
   - **`"POST"` (Webpay):** la app abre en el navegador
     `<API_URL>/pagos/webpay/ir?token_ws=<token>` (público). El backend
     responde un HTML mínimo con un formulario auto-enviado que hace el POST
     de `token_ws` a la URL de Webpay (la misma `urlPago`; con
     `PASARELA=simulada`, el retorno). El token tiene que calzar con
     `^[A-Za-z0-9_-]{1,64}$` y ser el vigente de una orden `pendiente_pago`.
     Si no, una página de error con `400 TOKEN_INVALIDO`,
     `404 PAGO_NO_ENCONTRADO` o `409 PAGO_SIN_FORMULARIO` (PayPal).
   - **`"GET"` (PayPal):** la app abre `urlPago`, como antes.
3. El retorno (`/pagos/webpay/retorno` o `/pagos/paypal/retorno`) confirma igual
   que siempre. Con `origen=app`, en vez del `303` al ecommerce responde
   `200` con una página HTML simple:
   - el resultado (`Pago aprobado`, `El pago no se completó`, `Pago anulado`
     o `No pudimos confirmar el pago`);
   - un botón **"Volver a Cotizapp"** a
     `cotizapp://app/comprador/pedidos/<ordenId>/pago`;
   - un script que intenta abrir ese enlace solo.

   El enlace lo arma el backend con el id de la orden (sin orden:
   `cotizapp://app/comprador/pedidos`), nunca con lo que mandó el cliente.
4. Sin `origen=app` (el ecommerce) el retorno sigue igual: `303` a
   `ECOMMERCE_URL/checkout/resultado`.

Con los fakes (`USE_FAKES=true`), `urlPago` es `fake://pasarela/<id>` y la app
abre su pasarela simulada; no se usa nada de lo anterior.

## ✅ `GET /ordenes` · `GET /ordenes/:id` — KAN-132, KAN-136

`?estado=&pagina=&tamano=` (la app pide `tamano=100`). Ordenado por
`creadaEn` desc (y `id` desc para desempatar), también para el proveedor.
`envios[].proveedorNombre` es el nombre de fantasía, o la razón social si no
tiene (igual que el catálogo). Forma de
`presentar()` en `ordenes.use-cases.ts`: el cliente ve sus órdenes sin
comisiones (`comisionPct`, `comisionMonto`, `montoALiquidar` y
`comisionTotal` en `null`); el proveedor ve solo su envío, sus montos y
`cliente: { nombre, organizacion }`.

```json
{
  "items": [{
    "id": 11, "codigo": "CM-10011", "estado": "pagada", "estadoPago": "pagado",
    "creadaEn": "2026-10-21T21:05:00.000Z", "pagadoEn": "2026-10-21T21:07:00.000Z",
    "requiereFactura": false, "medioPago": "tarjeta", "comuna": "Ñuñoa",
    "subtotal": 28920, "costoDespachoTotal": 5990, "comisionTotal": null, "total": 34910,
    "montoALiquidarTotal": null,
    "envios": [{
      "id": 21, "proveedorId": 3, "proveedorNombre": "Valle Central Mayorista", "modalidad": "despacho",
      "puntoRetiroId": null, "plazoHoras": 48, "costoDespacho": 5990, "subtotal": 28920,
      "comisionPct": null, "comisionMonto": null, "montoEnvio": 34910, "montoALiquidar": null,
      "estado": "por_despachar", "actualizadoEn": "2026-10-21T23:05:00.000Z"
    }]
  }],
  "pagina": 1, "tamano": 100, "total": 6, "totalPaginas": 1
}
```

`GET /ordenes/:id` agrega `direccionEntrega` y `lineas` por envío. En cada
línea, `precioUnitario` es el precio de la caja y `cantidad` va en cajas
(KAN-212); la app la muestra como "$X por caja".

**⏳ Campos aditivos que pide la app en `GET /ordenes/:id`** (no rompen a
nadie; mientras no estén, la app los trata como desconocidos):

- ✅ `envios[].puntoRetiro`: `{ "id": 1, "nombre": "Bodega Quilicura", "horario": "...", "direccion": "..." }`
  o `null` (despacho). Solo en el detalle, desde KAN-96.
- ✅ `envios[].calificacion` (solo para el cliente, desde KAN-99): `{ "puntaje": 4, "comentario": "...", "creadaEn": "..." }`
  o `null`. Sin el campo, la app ofrece calificar y espera un `409 YA_CALIFICADO`.
- ✅ `envios[].courier` (desde el 2026-12-09, KAN-215): `{ "courier": "SIMULADO", "codigoSeguimiento": "SIM-…" }`
  si el envío se creó en el courier al despacharlo, o `null`. Solo en el detalle.
  **Criterio para pedir el seguimiento:** pedir `GET /ordenes/envios/:id/seguimiento`
  solo si `courier` no es `null` (y el envío está despachado o entregado). Así
  no hay `404 SIN_ENVIO_COURIER` por cada envío sin courier (el ecommerce ya
  lo hace). Sin el campo (backend anterior), pedirlo y tratar el 404 como
  "sin courier".

**Estado de la orden** (desde el 2026-12-09): `despachada` solo cuando todos sus
envíos activos salieron (despachado, listo para retiro o entregado). Con un
envío pendiente y otro ya despachado, la orden queda `en_preparacion`; antes
figuraba `despachada`.

- ✅ **`pasarela`** en cada orden de `GET /ordenes` y `GET /ordenes/:id` (desde el
  2026-12-09, aditivo): `"webpay" | "paypal" | "simulada"` o `null`. Es la
  pasarela con la que se pagó o se inició el pago: la registrada al confirmar o
  anular y, si no hay, la que se deduce de `referenciaPasarela` (token de 64 hex
  = Webpay, id de 17 caracteres = PayPal, `sim-<uuid>` = simulada). `null` si el
  medio no es tarjeta (transferencia, línea de crédito), si no hay pago o si la
  referencia no se reconoce (ej. `SIM-CM-10009` de datos antiguos): **nunca** se
  usa la pasarela configurada hoy como respaldo. Las órdenes con tarjeta del
  seed tienen un token con forma de Webpay y salen como "Tarjeta (Webpay)".

**Medio de pago** (mismo criterio en el ecommerce y la app): con
`medioPago = "tarjeta"`, según `pasarela`: **"Tarjeta (Webpay)"**,
**"Tarjeta (PayPal)"** o **"Tarjeta (pago de prueba)"**; sin `pasarela`,
**"Tarjeta de crédito o débito"**. `transferencia` = "Transferencia
bancaria"; `linea_credito` = "Línea de crédito Cotizapp".

**Guías de despacho:** el folio es correlativo **por emisor** (cada
distribuidor emite las suyas, como en el SII), así que dos distribuidores de la
misma orden pueden tener la misma "N.º 1007". Mostrar la guía con el nombre de
su distribuidor.

## ✅ `PATCH /ordenes/envios/:id/estado` — KAN-136

Token proveedor (o admin). Body `{ "estado": "en_preparacion" }`. Respuesta
`{ "id": 21, "ordenId": 11, "estado": "en_preparacion", "ordenEstado": "en_preparacion" }`.
Transiciones (`transicionesPermitidas`): `por_despachar → en_preparacion →
despachado | listo_retiro → entregado`; cancelar desde los dos primeros.
Errores: `404 ENVIO_NO_ENCONTRADO` (también si es de otro proveedor),
`409 ORDEN_NO_PAGADA`, `409 ORDEN_REEMBOLSADA`, `409 TRANSICION_INVALIDA`
(`detalle.permitidas`).

Aditivo (KAN-215, desde el 2026-12-08): al pasar un envío de despacho a
`despachado`, el backend lo crea en el courier y la respuesta suma
`"envioCourier": { "integracion": "simulado", "courier": "SIMULADO", "codigoSeguimiento": "SIM-…", "etiquetaUrl": null }`
(`null` si el courier falló: el estado cambia igual). Las demás transiciones
responden como antes, sin el campo. La app muestra el código en el aviso al
despachar y en el detalle de la orden del distribuidor.

## ✅ `GET /ordenes/envios/:id/seguimiento` — KAN-215

Token del comprador dueño, del proveedor del envío o admin. Estado del envío
en el courier (hoy el simulado; Envíame cuando haya contrato):

```json
{ "envioId": 21, "ordenId": 11, "courier": "SIMULADO", "codigoSeguimiento": "SIM-…", "etiquetaUrl": null,
  "creadoEn": "2026-12-08T15:00:00.000Z", "estado": "en_transito", "detalle": "En transito (simulado)", "actualizadoEn": "…" }
```

`estado`: `creado | retirado | en_transito | en_reparto | entregado | incidencia | desconocido`.
Errores: `404 ENVIO_NO_ENCONTRADO`, `404 SIN_ENVIO_COURIER` (no se despachó
por courier). Si el courier no responde, `estado: "desconocido"`. Para no
pedirlo en vano, mirar antes `envios[].courier` del detalle de la orden (ver
`GET /ordenes/:id`).

## ✅ `GET /despachos/cotizar` — KAN-215

Cualquier sesión. `?comunaDestino=<id de /comunas>&proveedorId=&bultos=1&pesoKg=`
(sin `pesoKg`, 10 kg por bulto). **Referencial:** no cambia el costo de
despacho del checkout, que sigue siendo el del proveedor.

```json
{ "referencial": true, "integracion": "simulado", "courier": "SIMULADO", "servicio": "normal", "tarifa": 3990, "plazoHoras": 48,
  "proveedorId": 2, "origen": { "comunaId": 21, "comuna": "Quilicura" }, "destino": { "comunaId": 20, "comuna": "Ñuñoa" },
  "bultos": 1, "pesoKg": 10 }
```

Errores: `400 VALIDACION`, `404 PROVEEDOR_SIN_ORIGEN`, `404 COMUNA_NO_ENCONTRADA`,
`502 COURIER_NO_DISPONIBLE`.

## ✅ `POST /ordenes/envios/:id/calificacion` — KAN-132, KAN-99

Token cliente. Body (`calificarEnvioSchema`; el usuario sale del token):
`{ "puntaje": 4, "comentario": "Buena cadena de frío" }` (comentario opcional,
vacío = null).

Response `201`:
`{ "id": 17, "ordenEnvioId": 19, "usuarioId": 9, "puntaje": 4, "comentario": "Buena cadena de frío", "creadaEn": "..." }`.
Errores (`CalificacionError`): `409 ENVIO_NO_CALIFICABLE`, `409 YA_CALIFICADO`,
`400 VALIDACION`.

## ✅ `GET /estadisticas/proveedor/ventas` — KAN-133 (hecho en KAN-101)

Token proveedor (`ver_ordenes_propias`). `?desde=AAAA-MM-DD&hasta=AAAA-MM-DD`
(inclusivos; mismo `resolverRango` que `/estadisticas/proveedor`). Solo hay
que exponer `AnaliticaRepository.ventasPorSemana` y `ventasPorProducto`
(KAN-143), que ya existen: venta = envío no cancelado de orden con
`estado_pago = pagado`, fechado por `orden.creada_en`.

```json
{
  "desde": "2026-10-01", "hasta": "2026-10-31",
  "totales": { "envios": 3, "ventas": 218070, "despacho": 9980, "comision": 17446, "neto": 210604 },
  "semanas": [{ "semana": "2026-10-05", "envios": 1, "ventas": 84710, "despacho": 4990, "comision": 6777, "neto": 82923 }],
  "productos": [{ "productoId": 1, "nombre": "Aceite vegetal maravilla", "unidades": 12, "ventas": 149880 }]
}
```

La app lo llama tres veces: el mes elegido, el mismo tramo del mes anterior
(KPIs) y las últimas 12 semanas (gráfico y top de productos).

## ✅ `GET /estadisticas/proveedor` — KAN-134

Token proveedor. `?desde&hasta` (default últimos 30 días). Forma de
`estadisticasProveedor`:

```json
{
  "desde": "2026-08-21", "hasta": "2026-11-18",
  "totales": { "vistas": 1094, "clicks": 213 }, "conversionVistaClick": 0.1947,
  "porDia": [{ "fecha": "2026-09-01", "vistas": 12, "clicks": 3 }],
  "porOferta": [{ "ofertaId": 1, "productoId": 1, "producto": "Aceite vegetal maravilla", "vistas": 173, "clicks": 48, "conversionVistaClick": 0.2775, "porDia": [] }]
}
```

**✅ Campo aditivo `porComuna`** (desde el 2026-12-08, KAN-218) ("clientes potenciales por ubicación"):

```json
"porComuna": [{ "comunaId": 20, "comuna": "Ñuñoa", "vistas": 140, "clicks": 31, "cubre": true }]
```

Mismas vistas y clicks que `porOferta`, agrupados por
`evento_analitico.comuna_id` (sin los NULL), ordenado por vistas desc.
`cubre` = el proveedor tiene `proveedor_cobertura` para esa comuna o su
región. Sin el campo, la app oculta esa sección.

Los días (`porDia`, `desde`, `hasta` y el "hoy" del rango por defecto) son días
calendario de Chile (`America/Santiago`), no UTC. `403 FORBIDDEN` si la
organización del usuario no es proveedor (un comprador también tiene
`ver_ordenes_propias`).

## ✅ `POST /eventos/lote` — KAN-134

Público (token opcional), `202` sin cuerpo, 1 a 20 eventos, snake_case
(`eventoLoteSchema`). La app manda uno por request:

```json
{ "eventos": [{ "tipo_evento": "vista_producto", "sesion_id": "9f2c…", "producto_id": 1, "origen": "catalogo" }] }
```

También `busqueda` (`termino`, `resultados`) y `click_oferta` (`producto_id`,
`oferta_id`, `convirtio: false`) al agregar una oferta al carro. Si falla, la
app lo ignora.

## ✅ `GET /calificaciones/recibidas` — KAN-135 (API en KAN-200)

Token proveedor (otro rol: `403`; sin token: `401`). Query opcional
`pagina` (default 1) y `tamano` (default 20, máx. 100).

```json
{
  "resumen": { "promedio": 4.67, "cantidad": 6, "distribucion": { "1": 0, "2": 0, "3": 0, "4": 2, "5": 4 } },
  "entregasATiempoPct": 96.5,
  "items": [{
    "id": 15, "ordenEnvioId": 17, "ordenCodigo": "CM-10009", "cliente": "El Fogón",
    "puntaje": 5, "comentario": null, "creadaEn": "2026-10-15T15:45:00.000Z"
  }],
  "total": 6, "pagina": 1, "tamano": 20
}
```

`total`, `pagina` y `tamano` (aditivos) permiten paginar `items`, de la más
nueva a la más antigua; `cliente` = nombre de la
organización compradora (no el usuario); `promedio` y `entregasATiempoPct`
en `null` si no hay datos.

## ✅ `GET /alertas/proveedor` — KAN-137 (hecho en KAN-101)

Token proveedor. Todo lo que la pestaña Alertas necesita en una llamada:

```json
{
  "documentos": [
    { "tipo": "inicio_actividades", "venceEn": null, "estado": "al_dia", "diasParaVencer": null },
    { "tipo": "resolucion_sanitaria", "venceEn": "2026-11-15", "estado": "vencido", "diasParaVencer": -3 }
  ],
  "stockBajo": [{ "ofertaId": 17, "productoId": 9, "producto": "Leche entera", "cajasDisponibles": 20, "cajasIniciales": 39 }],
  "porCobrar": {
    "entregadoSinLiquidar": 0, "liquidacionesPendientes": 97367, "total": 97367,
    "proximaLiquidacion": "2026-11-24"
  },
  "enviosPorDespachar": 1
}
```

- `documentos.estado` se calcula al consultar: `vencido` si `vence_en` ya
  pasó, `por_vencer` si vence en **45 días o menos**, si no `al_dia` (la
  columna `proveedor_documento.estado` del seed usa otra regla).
- `stockBajo`: ofertas `publicada` con `cajas_disponibles <= 20`.
- `porCobrar.entregadoSinLiquidar`: neto (subtotal + despacho − comisión) de
  envíos `entregado` sin `liquidacion_id`; `liquidacionesPendientes`: suma de
  `monto_neto` de liquidaciones `pendiente` (`/liquidaciones/mias` ya las
  lista); `proximaLiquidacion`: el próximo martes.
- `enviosPorDespachar`: envíos `por_despachar` de órdenes pagadas.
- Aditivos (KAN-101): `documentos[].revision` (`pendiente | aprobado |
  rechazado | null`), `estado: "falta"` para un documento obligatorio no
  subido, y `ofertas: { publicadas, borradores }`.
- Los umbrales (20 cajas, 45 días) son una decisión abierta: ver
  `docs/decisiones/DECISIONES-ABIERTAS.md`.
- Aditivo (KAN-213): `preciosSobreCompetencia`, lista (vacía si no hay) de
  mis ofertas publicadas cuyo **precio por unidad** supera al más barato del
  mismo producto por más del umbral. La oferta se sigue mostrando en el
  comparador: solo se avisa. No dice qué distribuidor es el más barato.

  ```json
  "preciosSobreCompetencia": [{
    "ofertaId": 10, "productoId": 5, "producto": "Harina sin polvos de hornear", "formato": "Saco 25 kg",
    "unidadesPorCaja": 1, "miPrecio": 22490, "miPrecioPorUnidad": 22490, "precioMasBajoPorUnidad": 20990,
    "diferenciaPorUnidad": 1500, "diferenciaPct": 7.1, "umbral": 1049, "posicion": 2, "total": 2
  }]
  ```

  Regla: solo con competencia visible (`total >= 2`) y si no soy el más
  barato. Por unidad = caja / unidades por caja (`null` o 0 = 1), redondeado
  al peso. `umbral = max(1000, floor(precioMasBajoPorUnidad × 5 / 100))`; hay
  alerta si `diferenciaPorUnidad > umbral` (igual al umbral no avisa).
  `diferenciaPct = round(diferencia / masBajo × 1000) / 10`. Orden:
  `diferenciaPct` descendente. Con el seed, solo Los Andes tiene una: la
  harina ($22.490 contra $20.990, umbral $1.049); su posta negra ($12.490
  contra $11.490) queda justo en el borde y no avisa. La app la muestra como
  aviso "Tu precio está sobre la competencia" y la suma al badge.

**Mientras no exista** (el backend responde 404 sin `code`), la app arma una
versión parcial con endpoints que ya existen y lo avisa en la pantalla:

- `liquidacionesPendientes` y `total`: suma de `montoNeto` de
  `GET /liquidaciones/mias?estado=pendiente&tamano=100` (pagina si hay más).
- `enviosPorDespachar`: `total` de `GET /ordenes?estado=por_despachar&tamano=1`.
- `proximaLiquidacion`: el próximo martes, calculado en la app.
- Sin `documentos`, `stockBajo` ni `entregadoSinLiquidar` (no hay de dónde
  sacarlos).

## ✅ `GET /liquidaciones/mias` — KAN-137

Token proveedor (`ver_ordenes_propias` y organización `proveedor`; un
comprador recibe `403`). `?estado=pendiente|pagada&desde=&hasta=&pagina=&tamano=`
(máximo 100). `proveedorId` lo pone el backend desde el token.

```json
{ "items": [{ "id": 3, "proveedorId": 2, "periodoDesde": "2026-10-13", "periodoHasta": "2026-10-19",
              "montoBruto": 104000, "comision": 6633, "montoNeto": 97367, "estado": "pendiente",
              "pagadaEn": null, "proveedorNombre": "Los Andes Food Service" }],
  "pagina": 1, "tamano": 100, "total": 1, "totalPaginas": 1 }
```

## ✅ `GET /ofertas` · `PATCH /ofertas/:id` — KAN-229 (API de KAN-146)

Token proveedor (`requirePermiso("publicar_precio_stock")`; un comprador
recibe `403 FORBIDDEN`). Siempre sobre las ofertas de la organización del
token: una oferta ajena responde `404 OFERTA_NO_ENCONTRADA`, igual que una
inexistente. Verificado con curl contra el backend local el 2026-12-10.

`GET /ofertas?estado=borrador|publicada|pausada&q=&pagina=&tamano=` (`tamano`
máximo 100; `q` busca en nombre o SKU sin distinguir mayúsculas ni tildes).
Orden: `actualizadaEn` desc, luego `id` desc. La app pide `pagina=1&tamano=100`
y filtra por estado y texto en el teléfono.

```json
{ "items": [{ "id": 1, "productoId": 1, "proveedorId": 2, "precioUnitario": 49960, "unidadesPorCaja": 4,
              "cajasDisponibles": 40, "minimoCompra": 1, "plazoHoras": 24, "modalidadEntrega": "ambos",
              "notasCliente": null, "estado": "publicada", "actualizadaEn": "2026-12-10T12:13:29.000Z",
              "precioPorUnidad": 12490, "cajasIniciales": 47,
              "producto": { "id": 1, "sku": "ACE-0001", "ean": null, "nombre": "Aceite vegetal maravilla", "formato": "Bidón 5 L",
                            "unidad": "L", "contenido": 5, "precioReferencia": 12990, "topeSobreReferenciaPct": 30,
                            "imagenUrl": "https://cotizapp.duckdns.org/uploads/productos/1/aceite.jpg" } }],
  "total": 13, "pagina": 1, "tamano": 100 }
```

`precioUnitario` es el precio de UNA CAJA (KAN-212). `cajasDisponibles` es el
cupo Cotizapp: `null` = disponible sin cifra (no limita ni se descuenta).
`producto.imagenUrl` (KAN-229) es la imagen principal del producto (la de menor
`orden` si ninguna es principal), con el mismo criterio que `imagenUrl` del
catálogo, o `null` si el producto no tiene imágenes; en ese caso la app muestra
el ícono. Viene también en la oferta que responde el `PATCH`.

`PATCH /ofertas/:id` con cualquiera de `precioUnitario` (1 a 100.000.000),
`cajasDisponibles` (0 a 10.000.000 o `null`), `estado` (`publicada` |
`pausada`), `motivo` (opcional, va al historial). La app manda solo lo que
cambia. Respuesta `200 { "oferta": <igual que en GET>, "revisionPrecio": null }`.

- Estados: `borrador → publicada ↔ pausada`; una publicada no vuelve a
  borrador. La app ofrece **Pausar** (publicada), **Reanudar** (pausada) y
  **Publicar** (borrador).
- Tope de publicación: si la oferta queda publicada con el precio por unidad
  sobre `precioReferencia × (1 + tope %)`, `409 PRECIO_SOBRE_TOPE` con
  `detalle { precioMaximo, precioReferencia, topePct, precioPorUnidad,
  unidadesPorCaja, precioMaximoPorCaja }` (también al reanudar una pausada
  cara). Pausada o borrador sí se guarda y `revisionPrecio` trae el caso de
  moderación abierto (`{ casoId, precioMaximoPorCaja, ... }`).
- `409 PROVEEDOR_NO_ACTIVO` al publicar con la empresa sin aprobar;
  `400 VALIDACION` (`"(raiz): Indica al menos un campo a modificar"`,
  `"cajasDisponibles: Number must be greater than or equal to 0"`).

## ✅ `POST /ofertas/importar-ia?simular=true|false` — KAN-236 (en la app desde el 2026-12-12)

"Cargar lista con IA" de Mis ofertas. Ruta del backend:
`apps/backend/src/routes/ofertas/importar-ia.ts`; tipos en
`packages/domain/src/dtos/importar-ofertas-ia.dto.ts`. Permiso
`publicar_precio_stock`; mismo flujo que la web (`cargar-lista-ia`).

- **Leer y simular** (`simular=true`, no guarda nada):
  - foto o PDF: `multipart/form-data` con el campo **`archivo`** (la app
    manda `filename` y `contentType`, pero el backend reconoce el tipo por los
    primeros bytes: JPEG, PNG o `%PDF-`). La foto sale del teléfono achicada
    (lado mayor 2000 px, JPEG 80 %);
  - texto pegado: JSON `{ "texto": "..." }` (hasta 60.000 caracteres).
- **Aplicar** (`simular=false`): JSON `{ "filas": [{ fila, productoId,
  extraida, confianza }] }` con las filas que el distribuidor dejó marcadas
  (`extraida` tal como vino en la simulación). No vuelve a llamar a la IA ni
  cuenta para el límite.
- Respuesta (las dos): `{ simulacion, totalFilas, resumen: { creadas,
  actualizadas, sinCambios, errores, noEncontradas }, modelo, filas: [{ fila,
  sku, ean, producto?, accion: crear|actualizar|sin_cambios|error|no_encontrado,
  ofertaId?, estado?, cambios?: ["precio $49.960 -> $48.960", ...], aviso?,
  revisionPrecio?, error?: { codigo, mensaje }, extraida: { nombre, marca,
  formato, precioCaja, unidadesPorCaja, cajasDisponibles, sku, ean,
  confianza: alta|media|baja, nota }, productoAsociado: { id, sku, ean, nombre,
  marca, formato } | null, asociacion: { via, confianza } | null, confianza }] }`.
  `modelo` es el modelo de IA, `"falso"` con `IA_EXTRACTOR=falso`, `null` al
  aplicar. Los montos de `extraida` pueden venir decimales: la app los redondea.
- Errores de toda la carga y lo que muestra la app (`mensajeErrorListaIA`):

  | Status | `code` | Mensaje en la app |
  |---|---|---|
  | 503 | `IA_NO_CONFIGURADA` | "La carga con IA no está configurada en este entorno…" (sugiere "Importar desde Excel" en la web) |
  | 429 | `RATE_LIMIT` | "Llegaste al límite de lecturas con IA por ahora…" (10 lecturas cada 10 min por usuario) |
  | 413 | `ARCHIVO_DEMASIADO_GRANDE`, `FST_REQ_FILE_TOO_LARGE` (backend o Nginx), `LISTA_DEMASIADO_LARGA` | "El archivo supera el tamaño máximo (5 MB)…" / "El texto supera los 60.000 caracteres…" |
  | 422 | `LISTA_SIN_FILAS`, `IA_RECHAZO` | Foto ilegible: "No encontramos productos con precio en la lista. Prueba con una foto más nítida…" |
  | 422 / 502 | `IA_RESPUESTA_INVALIDA`, `IA_NO_DISPONIBLE` | El mensaje del backend |
  | 400 | `ARCHIVO_INVALIDO`, `ARCHIVO_VACIO` | "Sube una foto (JPG o PNG) o un PDF…" / "La lista está vacía." |
  | 403 | `PROVEEDOR_EN_REVISION`, `PROVEEDOR_SUSPENDIDO` | "Tu empresa está en revisión…" / "…suspendida…" |
  | 504 o sin respuesta a tiempo | — | "La lectura tardó demasiado…" |

  La app espera hasta 75 s esta ruta (el resto, 15 s): el backend corta la
  IA a los 55 s y Nginx a los 60 s. Una foto de más de 5 MB no se sube.
- Errores de una fila (no cortan la carga): `PRODUCTO_NO_ENCONTRADO`,
  `PRECIO_SOBRE_TOPE`, `PROVEEDOR_NO_ACTIVO`, `PRODUCTO_REPETIDO_EN_ARCHIVO`,
  `VALIDACION`, etc., en `filas[].error`.

Verificado el 2026-12-12 contra un backend local con `IA_EXTRACTOR=falso`
(`test/integracion/lista_ia_api_local_test.dart`): multipart de la foto,
JSON del texto, aplicar y `ARCHIVO_INVALIDO`.

## Endpoints del 2026-12-12

Lo que la app lee y manda de los contratos "Cuenta y seguridad",
"Documentos del proveedor y liquidaciones" y "Órdenes de venta del
proveedor" (revisión de la presentación). Errores con la forma de siempre;
los `400 VALIDACION` traen `"campo: mensaje; campo: mensaje"` y la app
muestra un mensaje por línea sin el nombre del campo.

### Cuenta y seguridad

- `POST /auth/recuperar` `{email}` → `202 {ok: true}` siempre; `429
  RATE_LIMIT`. El enlace del correo abre la web (`/restablecer-clave`).
- `GET /cuenta/perfil` → `{usuario: {id, nombre, email, rut, telefono},
  organizacion: {id, tipo, estado, razonSocial, rut, nombreFantasia, giro,
  telefono, emailContacto, editable}, direccion, direcciones}`.
- `PATCH /cuenta/perfil` `{nombre, telefono, empresa?: {razonSocial, rut,
  nombreFantasia, giro, telefono}}` → el perfil completo. `telefono: null`
  borra (`""` es 400). La app manda `empresa` solo si
  `organizacion.editable`. Errores: `RUT_EN_USO` (409),
  `ORGANIZACION_NO_EDITABLE` (403).
- `POST /cuenta/contrasena` `{claveActual, claveNueva}` → `{ok: true}`; `400
  CLAVE_ACTUAL_INCORRECTA` (400 y no 401, para no cerrar la sesión),
  `CLAVE_REPETIDA`, `VALIDACION` (política).
- Política de contraseña: 12 a 72 caracteres, mayúscula, minúscula, número y
  símbolo (`core/format/politica_clave.dart`). RUT canónico `12345678-5`;
  teléfono `+56 9 1234 5678`.

### Documentos y liquidaciones del distribuidor

- `GET /proveedor/documentos` → `items[]` con `tipo`
  (`inicio_actividades | resolucion_sanitaria | vigencia`), `nombre`,
  `descripcion`, `dondeObtener`, `requiereVencimiento`, `estado` (vigencia o
  `falta`), `revision` (`sin_subir | pendiente | aprobado | rechazado`) y
  `actual: {venceEn, diasParaVencer, revisionEstado, motivoRechazo,
  revisadoEn}`; `resumen: {aprobados, pendientes, rechazados, sinSubir,
  completo}`. Sin `revision` ni `resumen` (forma anterior), la app los
  calcula desde `actual`.
- `GET /liquidaciones/mias`: cada liquidación suma `tipo` (`semanal |
  anticipada`) y `comisionAnticipo`.
- `GET /liquidaciones/anticipada[?envios=12,15,18]` → `{disponible, motivo,
  mensaje, acumulado: {envios, montoBruto, comision, montoNeto, desde,
  hasta}, comisionAnticipo, netoARecibir, tramo, tramos, solicitudAbierta,
  elegibles, seleccion}`. `motivo`: `SIN_PENDIENTES | ANTICIPO_ABIERTO |
  MONTO_INSUFICIENTE`. `envios` (opcional) son ids de envío separados por
  coma (1 a 500; vacío o mal formado → `400 VALIDACION`); sin él se calcula
  sobre todas las entregas elegibles.
  - `acumulado`, `comisionAnticipo`, `netoARecibir` y `tramo` son **de la
    selección** (`seleccion`, los ids usados en el cálculo).
  - `elegibles[]` trae siempre todas las entregas que se pueden adelantar
    (entregadas y sin liquidar), por fecha de entrega: `{envioId, ordenId,
    ordenCodigo, cliente, entregadoEn, montoBruto, comision, montoNeto}`
    (`montoNeto` = bruto − comisión Cotizapp, lo que recibiría el martes).
  - Sin `elegibles` (backend anterior) la app muestra el flujo antiguo: el
    resumen de todo, sin lista, y el POST sin `envios`.
  - Aprobación del admin (contrato v2): `solicitudPendiente`
    (`SolicitudAnticipo | null`) y `solicitudes` (las últimas 5, más nuevas
    primero, cualquier estado). `elegibles` ya no trae los envíos reservados
    por una solicitud pendiente. `motivo` suma `SOLICITUD_PENDIENTE`, con
    prioridad: `SOLICITUD_PENDIENTE > ANTICIPO_ABIERTO > SIN_PENDIENTES >
    MONTO_INSUFICIENTE`.
- `SolicitudAnticipo`: `{id, proveedorId, proveedorNombre, estado
  (pendiente | aprobada | rechazada | cancelada), cantidadEnvios, montoBruto,
  comision, comisionAnticipo, montoNeto (lo que recibe), tramo, envios[]
  (misma forma que elegibles, foto al solicitar), solicitadaEn, solicitadaPor,
  resueltaEn, resueltaPor, motivoRechazo, liquidacionId}`.
- `POST /liquidaciones/anticipada` `{envios?, netoConfirmado}` → `201
  {solicitud}` (pendiente): **no liquida**, reserva los envíos elegidos
  hasta que el admin la aprueba (ahí se liquida) o la rechaza con motivo
  (los libera). Sin `envios` toma todas las elegibles; `envios: []` → `400
  VALIDACION`. Lo no elegido queda para la liquidación del martes, sin
  comisión de anticipo. Con el backend anterior respondía `{liquidacion,
  corridaId, envios}` y la app lo sigue aceptando (`PedidoAnticipo`).
- `POST /liquidaciones/anticipada/solicitudes/:id/cancelar` (sin body) →
  `200 {solicitud}` (cancelada, envíos liberados). `404
  SOLICITUD_NO_ENCONTRADA`; `409 SOLICITUD_NO_PENDIENTE` si el admin ya la
  resolvió: la app avisa y recarga el estado.
- Errores 409 (GET con `?envios=` y POST): `ENVIO_NO_ELEGIBLE` con
  `error.detalle.envios: [{envioId, motivo}]` (`NO_ENCONTRADO | NO_ENTREGADO
  | YA_LIQUIDADO | RESERVADO`); en el POST además `SOLICITUD_PENDIENTE`,
  `SIN_PENDIENTES`, `ANTICIPO_ABIERTO`, `MONTO_INSUFICIENTE` y
  `ACUMULADO_CAMBIO` (el neto de la selección no es el confirmado). Ante
  `ENVIO_NO_ELEGIBLE` o `ACUMULADO_CAMBIO` la app avisa y recarga la vista
  previa, quitando de la selección lo que ya no está.
- Las rutas del admin (`/liquidaciones/solicitudes...`, aprobar y
  rechazar) no las usa la app: son del admin-site.
- Cómo lo usa la app: la hoja de **Pedir depósito anticipado** lista las
  elegibles con todas marcadas; cada cambio vuelve a pedir el GET con
  `?envios=` (espera de 350 ms y descarta respuestas viejas), así la
  comisión y el tramo los calcula siempre el backend. El botón queda
  deshabilitado sin selección o mientras recalcula, y pide confirmación con
  el resumen. Al enviar: "Enviamos tu solicitud; Cotizapp la revisa y te
  avisamos por correo". La tarjeta muestra la solicitud **Pendiente de
  aprobación** (monto, entregas, fecha) con **Cancelar solicitud** (con
  confirmación), y debajo el historial corto (Aprobada, Rechazada con su
  motivo, Cancelada). Comisión (solo la calcula el backend): menos de $300.000 →
  $3.000; $300.000 a $1.999.999 → 1,5 % con tope de $10.000; $2.000.000 o
  más → 1 %, sobre la suma neta elegida.

### Órdenes de venta del distribuidor

- `GET /proveedor/ventas/resumen` → `{porDespachar, enPreparacion,
  pendientes, ultima: {envioId, ordenId, folio, cliente, fecha} | null}`.
  La app lo relee cada 45 s; si responde 404 (backend anterior), cuenta con
  `GET /ordenes`.
- `GET /proveedor/ventas/:envioId` (el `envioId` es `envios[0].id` de
  `GET /ordenes/:id`) → la app usa `puedeAnular`, `cliente.contacto`,
  `lineas[].anulada: {motivo, motivoTexto, detalle, en}`, `montos:
  {productos, anulado, despacho, despachoDevuelto, comision, recibes}`,
  `historial[]: {fecha, tipo, texto, usuario}` y `calificacion`. Si falla,
  el detalle se muestra solo con `GET /ordenes/:id`.
- `POST /proveedor/ventas/:envioId/anular` `{lineas, motivo, detalle?}`
  (`motivo`: `sin_stock | producto_danado | error_precio | otro`; `otro`
  exige `detalle`) → `201 {estado, monto, despachoDevuelto, reembolso:
  {resultado}, correo}`. Errores: `LINEA_INVALIDA`, `LINEA_YA_ANULADA`,
  `ENVIO_NO_ANULABLE`, `ORDEN_NO_PAGADA`, `ORDEN_REEMBOLSADA`.
- `PATCH /ordenes/envios/:id/estado`: el proveedor ya no puede pasar a
  `cancelado` (`409 USAR_ANULACION`); la app nunca lo hizo.
- Las ofertas con `cajasDisponibles: 0` no se muestran al comprador (la app
  igual las filtra en la ficha por si un backend anterior las manda).

## Notas para backend

**Prueba contra producción (2026-11-21, `https://cotizapp.duckdns.org/api`)**:
todas las rutas de la app responden y se parsean, salvo
`GET /calificaciones/recibidas` (404; la app arma una versión parcial con
`/proveedor/perfil` y la ficha del catálogo). Además:

- `GET /alertas/proveedor` devuelve `documentos[].estado = "falta"` (documento
  exigido sin subir), `documentos[].revision` y el tipo `vigencia`: la app ya
  los muestra.
- ✅ `GET /ordenes` ordena por `id`, no por `creadaEn`: en "Mis pedidos" una orden
  del 6 de octubre queda debajo de una del 31 de agosto. Ordenar por
  `creada_en desc`. Resuelto el 2026-12-08.
- ✅ `proveedorNombre` en `/ordenes` es la razón social ("Distribuidora Los Andes
  Ltda.") y en el catálogo es el nombre de fantasía ("Los Andes Food
  Service"). Usar el nombre de fantasía en ambos. Resuelto el 2026-12-08.

Pendientes que quedan de esa prueba (el resto ya se resolvió en `main`):

- ✅ `GET /auth/me` no devolvía `organizacion`; la app usaba la que guardó al
  hacer login. Desde el 2026-12-08 la devuelve, como el login.
- ✅ `GET /estadisticas/proveedor` respondía `200` vacío a un comprador en vez de
  `403`, y agrupaba por día UTC (KAN-218). Resuelto el 2026-12-08: `403` y días
  de Chile.
- ✅ Resuelto en KAN-212: `precio_unitario` es el precio de la caja, `cantidad`
  y `minimoCompra` van en cajas y la app muestra además el precio por unidad
  (decisión "El precio de la oferta es el precio por caja" en
  `docs/decisiones/DECISIONES-CERRADAS.md`).
