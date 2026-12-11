# Decisiones abiertas

Lo que falta resolver. Ninguna bloquea el trabajo en curso salvo donde se diga.

## 5. Dominio y HTTPS

**Aplica en:** KAN-159

Let's Encrypt con Certbot necesita un dominio apuntando al droplet.
`APP_DOMAIN` y `ADMIN_DOMAIN` ya están en `infra/.env` y la config de Nginx
es plantilla, así que falta definir el dominio y cómo se renuevan los
certificados (contenedor certbot o en el host).

**Ojo con las imágenes ya subidas**: `producto.imagenes` guarda la URL
**absoluta** (`http://<APP_DOMAIN>/uploads/...`, armada con
`PUBLIC_BASE_URL`). Si cambia el dominio (de nip.io al definitivo) o el
esquema (`http` → `https`), esas URL quedan rotas. O se define dominio y
HTTPS antes de cargar datos reales, o el backend pasa a guardar la ruta
relativa/clave y arma la URL al leer (ver
[cambio de KAN-157](../cambios/2026-11-18-almacenamiento-de-archivos-en-volumen.md)).

## 6. Destino de los respaldos

**Aplica en:** KAN-160

Ya está decidido que son `mysqldump` programados con copia fuera del
droplet. Falta el destino (Spaces, otro proveedor, máquina del equipo), la
retención y probar una restauración end-to-end.

Desde 2026-12-08 (KAN-160) están `infra/deploy/respaldar.sh` (copia fuera
lista para `rclone`, `rsync` o `scp`, apagada) y `restaurar.sh --prueba`
(simulacro de restauración). Opciones con su costo:
[infra/deploy/README.md](../../infra/deploy/README.md#copia-fuera-del-droplet-decisión-abierta-6).
Retención local por defecto: 7 días. Falta que el equipo elija el destino y
la retención allá, y correr el simulacro en el droplet.

## 13. Umbrales de las alertas del proveedor

**Aplica en:** el endpoint de alertas de KAN-137

Mobile propone (y su fake aplica) **stock bajo** = oferta publicada con 20
cajas o menos, y **documento por vencer** = vence en 45 días o menos
(`vencido` si ya pasó, calculado al consultar, no con la columna `estado`
del seed). Son números de partida: falta validarlos con el equipo, y decidir
si el umbral de stock debería ser relativo (por ejemplo, 25% de las cajas
iniciales).

## 14. Tecnología emergente que pide la rúbrica

**Aplica en:** informe final de Fase 2 · **Tickets:** por crear en Jira (KAN-88)

La rúbrica pide incorporar al menos una tecnología emergente (análisis
descriptivo/BI, data science, minería de datos, IA generativa, 3D, AR, IoT,
MLOps, GenAI en procesos de negocio, digital twins, blockchain, huella de
carbono; se pueden combinar). Propuesta (2026-11-19):

1. **BI con Metabase (punto a)** — infraestructura, Samuel. Un contenedor
   más del stack, con usuario MySQL de solo lectura y dashboards sobre lo que
   ya existe: las consultas de analítica de KAN-143 (ventas por semana, embudo
   vistas → clics → conversión, KPIs, búsquedas sin resultado) y
   `oferta_precio_historial`. El análisis descriptivo ya está en el código;
   Metabase lo hace reconocible como BI.
2. **Asistente de catálogo con IA generativa (puntos d + i)** — backend. A
   partir del texto libre con que un distribuidor describe un producto, un
   LLM propone nombre normalizado, categoría, marca, formato, unidad y
   descripción, y señala si ya existe un `producto` equivalente. Ataca el
   problema central de un comparador (el mismo producto con nombres
   distintos según el distribuidor). Solo sugiere: la persona confirma y se
   guarda por el `POST /productos` existente.
3. **Opcional, si sobra tiempo:** web scraping de precios públicos para
   alimentar `precio_referencia` (punto c; ojo con términos de uso y
   `robots.txt`), o estimación de huella de carbono del droplet (punto m).

**Descartado:** 3D, AR, Arduino/IoT, TinyML, digital twins y blockchain no
tienen relación con una plataforma B2B de cotización. ML predictivo (b, h) no
se puede validar en serio: los datos de órdenes y eventos son sintéticos.

**Avance (2026-12-07):** la reunión de modelo de negocio aprobó una
predicción de precios por kiosco con **métodos simples y explicables**: medias
móviles, índice estacional e intervalos entre compras. Se presenta como
prototipo, sin ML, porque los datos siguen siendo sintéticos. Detalle en
[PREDICCION-PRECIOS-KIOSCO.md](../negocio/PREDICCION-PRECIOS-KIOSCO.md); el
prototipo es KAN-216.

**Falta decidir:**

- Confirmarlo con el equipo y crear los tickets en Jira.
- Proveedor y costo del LLM, y dónde vive la API key (secreto del droplet,
  nunca en el repo).
- ~~Si Metabase cabe en la RAM del droplet o corre solo en local.~~ Resuelto
  el 2026-12-08 (KAN-221): **corre solo en local**, con el perfil `bi` del
  compose de desarrollo; en el droplet de 1 GB no cabe su JVM. Guía en
  [METABASE.md](../desarrollo/METABASE.md).

## 15. "Marca propia" en la búsqueda

**Aplica en:** KAN-91 (y la ficha de producto del proveedor)

KAN-91 pide refinar por "marca propia", pero el modelo no distingue si un
producto es la marca propia de un distribuidor: `producto.marca` es solo un
texto y el producto es único para todos los distribuidores. Hoy la búsqueda
ofrece **filtrar por marca** (con las marcas de los resultados). Para
"marca propia" de verdad haría falta, por ejemplo, `producto.marca_propia_de`
(id del proveedor dueño de la marca) o una marca por oferta. Falta decidir si
vale la pena para la demo.

## 16. Transferencia y línea de crédito en el checkout

**Aplica en:** KAN-95 (checkout), KAN-148 (pagos) · **Afecta:** paso 3 del pago en el ecommerce y la app

El checkout ofrece tarjeta (crédito, débito o prepago) por Webpay Plus. KAN-95
pide además transferencia bancaria y línea de crédito para empresas a 30
días, que hoy aparecen como "pronto disponible" y el backend responde
`409 MEDIO_PAGO_NO_DISPONIBLE`. Falta decidir:

- **Transferencia:** la orden quedaría `pendiente_pago` con los datos de la
  cuenta y el folio como glosa, y alguien (admin, o una conciliación) la
  marca pagada. No hay pantalla ni endpoint para eso.
- **Línea de crédito:** necesita quién la aprueba, con qué cupo y qué pasa
  con la orden mientras tanto (`estado_pago = autorizado` existe en el
  modelo). Sin eso no se puede ofrecer.

Relacionado: el paso 1 del mockup pide nombre, RUT, correo y teléfono, pero
`POST /carro/confirmar` no los recibe; la boleta o factura sale con los datos
de la organización. El checkout los muestra desde la cuenta en vez de
pedirlos. Si un comprador necesita facturar a otro RUT, hay que agregarlo al
schema.

## 17. Tipo de cliente (empresa, persona o institución)

**Aplica en:** KAN-106 (tus clientes) · **Afecta:** la columna "Tipo" del panel del proveedor

El mockup del proveedor muestra si cada cliente es empresa, persona o
institución, pero `organizacion` no guarda ese dato y el registro no lo
pregunta. Hoy se deduce del RUT y del giro (`tipoCliente` en
`ordenes.use-cases.ts`):

- RUT entre 60.000.000 y 69.999.999 (organismos públicos, corporaciones y
  fundaciones): institución.
- RUT bajo 50.000.000 sin giro: persona.
- Todo lo demás: empresa. Una persona natural con giro (un minimarket) cuenta
  como empresa, como en el mockup.

Falta decidir si basta con eso o si se agrega una columna `tipo_cliente` a
`organizacion` que el comprador elija al registrarse. Eso necesita una
migración y un campo en el registro (KAN-89).

## 18. Representante legal y contacto de operaciones del proveedor

**Aplica en:** KAN-108 (perfil de empresa) · **Afecta:** `organizacion` y el registro de proveedores (KAN-100)

El mockup del perfil pide representante legal (nombre y RUT) y un contacto de
operaciones con su teléfono. `organizacion` no tiene esas columnas. Hoy el
perfil muestra como contacto de operaciones a los usuarios activos de la
empresa, que son quienes reciben los avisos de órdenes, y no muestra al
representante legal.

Falta decidir si se agregan las columnas `representante_nombre`,
`representante_rut`, `contacto_operaciones` y `telefono_operaciones` a
`organizacion`. Eso necesita una migración, que se aplicaría en Aiven con el
deploy. El representante también podría pedirse en el alta del proveedor,
junto con sus documentos.

## 19. Documentos del proveedor en una URL pública

**Aplica en:** KAN-110 (documentos del proveedor) · **Afecta:** el almacenamiento (`AlmacenArchivos`) y el deploy

Los documentos que sube el proveedor (carpeta tributaria, resolución
sanitaria, certificado de vigencia) se guardan con el mismo almacén que las
imágenes de producto. Hoy es disco local, servido en `/uploads`, así que
cualquiera que tenga la URL puede abrirlos. El nombre lleva un UUID y no se
puede adivinar, pero la carpeta tributaria tiene datos tributarios de la
empresa.

Falta decidir cómo se sirven en producción. Una opción es un bucket privado
con URLs firmadas que expiren. La otra es un endpoint
`GET /proveedor/documentos/:id/archivo` que revise que quien lo pide sea el
proveedor dueño o un admin. Cualquiera de las dos se resuelve al implementar
el adaptador de DigitalOcean Spaces (ver `apps/backend/src/lib/storage.ts`).

**Estado al 2026-12-11:** en QA los documentos ya no se abren con la URL,
porque nginx solo sirve `/uploads/productos/*.jpg|png` y responde 404 al
resto, igual que `/api/uploads/`. Pero tampoco hay todavía un endpoint con
permisos, así que se guardan y no se pueden descargar desde la web. En
desarrollo local, el backend los sirve sin autenticación en `:8000/uploads/`.
El plan con Spaces está en
[INFRA-COMO-CODIGO.md](../arquitectura/INFRA-COMO-CODIGO.md#almacenamiento-de-archivos).

## 20. Precios por presentación y por volumen (KAN-231)

> **⚠ No implementar hasta que el equipo cierre esta decisión; avance
> posterior a la presentación del 12-12. El modelo vigente es KAN-212 (un
> precio por caja).** En Jira, KAN-231 tiene las etiquetas
> `post-presentacion` y `no-iniciar`.

**Aplica en:** KAN-231 (épica KAN-88) · **Afecta:** modelo de datos,
carro, checkout, órdenes, liquidaciones, comparador, alertas, importación
por Excel, API para proveedores, inventario, web y app

**Hoy (KAN-212).** Cada proveedor tiene una sola oferta por producto, con un
precio: el de la caja.

- La unicidad la imponen el índice `oferta_producto_proveedor_uq` de
  `oferta.schema.ts` y el caso de uso `prepararNuevaOferta`
  (`packages/application/src/use-cases/ofertas.use-cases.ts`), que responde
  `409 OFERTA_DUPLICADA` a una segunda oferta.
- El precio por unidad no se guarda: es `precioPorUnidad()` en
  `packages/domain/src/dtos/oferta.dto.ts`, el precio de la caja dividido por
  las unidades por caja y redondeado al peso.
- Con ese mismo cálculo, sin redondear, se ordena el comparador
  (`catalogo.use-cases.ts`) y se evalúa el tope de publicación
  (`sobreTope`).

**El problema.** Los mayoristas venden por unidad y por caja con precios
propios, y a veces con escalas por volumen. La caja no cuesta exactamente N
veces la unidad: esa diferencia es su forma de hacer ofertas. Hoy no se puede
publicar "1 unidad a $12.990 y caja de 4 a $48.960" para el mismo producto.

**Propuesta a validar:**

- presentaciones por oferta (unidad, caja de N, pallet), cada una con su
  precio, mínimo y cupo;
- escalas opcionales por volumen;
- el comparador usa el precio por unidad efectivo según la cantidad pedida;
- el tope de publicación se evalúa por presentación.

**Opciones:**

| Opción | Qué permite | Costo |
|---|---|---|
| A. Solo presentaciones | Unidad y caja (y pallet) con precio, mínimo y cupo propios | Tabla nueva de presentaciones; el carro y la orden apuntan a una presentación |
| B. Solo escalas por volumen | Un precio por caja que baja desde cierta cantidad | Tabla de escalas por oferta; precio efectivo calculado al armar el carro. No resuelve vender por unidad |
| C. Ambas | Presentaciones y, dentro de cada una, escalas | Lo más flexible y lo más caro de construir y de explicar al proveedor |

**Cómo migrar las ofertas existentes.** Cada oferta de hoy pasaría a ser una
presentación "caja de N" (o "unidad" si no tiene unidades por caja), con su
precio, mínimo y cupo actuales. Así el catálogo y los precios no cambian el
día de la migración. Las órdenes pasadas no se tocan: `orden_linea` ya guarda
el nombre, el formato, el precio y la cantidad de cada compra. Los carros
abiertos (`carro.items`, JSON con `oferta_id`) habría que convertirlos o
vaciarlos al migrar.

**Impacto a revisar antes de decidir:**

- **Datos:** modelo, migración nueva y DBML.
- **Compra:** carro y checkout, porque la cantidad deja de ser siempre en
  cajas; órdenes y liquidaciones, por el subtotal por proveedor.
- **Comparador y alertas:** el comparador, la alerta de $1.000 o 5 %
  (KAN-213) y el tope de moderación, todo por precio unitario efectivo.
- **Carga de ofertas:** la importación por Excel (KAN-227: una fila por
  presentación) y la API `/integracion/v1` (KAN-228).
- **Inventario** (KAN-230): el stock va en cajas, y vender unidades sueltas
  lo cambia.
- **Pantallas:** las del ecommerce y de la app que muestran o editan ofertas.

## 21. Documentos tributarios por proveedor (KAN-232)

> **⚠ No implementar hasta que el equipo cierre esta decisión y la valide un
> contador; avance posterior a la presentación del 12-12. El modelo vigente es
> el simulado actual (un documento por el total con el RUT de la
> plataforma).** En Jira, KAN-232 tiene las etiquetas `post-presentacion` y
> `no-iniciar`.

**Aplica en:** KAN-232 (épica KAN-88; los DTE simulados son de KAN-153) ·
**Afecta:** emisión de documentos, órdenes, reembolsos y notas de crédito,
liquidaciones, admin-site, ecommerce y app

**Hoy (simulado, sin SII).** Al pagarse una orden, `emitirDocumentosOrden`
se invoca desde `apps/backend/src/routes/pagos/index.ts` (línea 54).
`documentosFaltantes`, en
`packages/application/src/use-cases/documentos-tributarios.use-cases.ts`
(líneas 62 a 92), emite:

- **una** boleta (39) o factura (33) **por el total de la orden**, con
  emisor = RUT de la plataforma (`SII_EMISOR_RUT`; por defecto `76000000-0`,
  `EMISOR_RUT_POR_DEFECTO`, línea 19);
- una guía de despacho (52) por envío, con emisor = RUT del proveedor.

El admin-site ya muestra los documentos de cada orden
(`features/ordenes`, con el badge "Simulado" en
`ordenes-list.component.html`, línea 98). `GET /documentos-tributarios`
filtra hoy solo por orden y tipo (`?ordenId=&tipo=`), más el PDF de cada
documento.

**El problema.** Ese esquema equivale a que Cotizapp le vende al comprador.
El modelo de negocio ([COMO-GANA-DINERO.md](../negocio/COMO-GANA-DINERO.md))
es de intermediario: Cotizapp cobra un 8 % + IVA de comisión, que factura al
proveedor, y le liquida el resto cada semana
([split simulado](DECISIONES-CERRADAS.md#split-simulado-en-la-base-propia)).
Tributariamente no calzan. No hay una decisión cerrada previa sobre los
DTE. El alcance del proyecto deja fuera la facturación electrónica real ante
el SII (diapositiva 3 de la presentación; comentario de KAN-153 en el caso de
uso).

**Modelos:**

| Modelo | Quién emite al comprador | Qué factura Cotizapp | Comentario |
|---|---|---|---|
| **A. Intermediario (recomendado)** | Cada proveedor emite su factura al RUT del comprador, que así tiene crédito fiscal | La comisión, al proveedor | El comprador ve un comprobante consolidado, no tributario, con todas sus facturas. Calza con el modelo de negocio |
| B. Comisionista | Cotizapp, con un solo documento | Una liquidación-factura a cada proveedor | Cotizapp asume la responsabilidad tributaria de la venta |
| C. Revendedor | Cotizapp, como vendedor | — (compra al proveedor y revende) | Cotizapp sería dueña de la mercadería: otro negocio, con margen en vez de comisión |

**Por definir: cómo llega la factura del proveedor** (modelo A):

- Cotizapp la emite **por cuenta del proveedor**, con un servicio de
  facturación electrónica.
- O el proveedor la **sube** como PDF o XML y Cotizapp la asocia a su envío.

**Lo que debe gestionar el admin** (requisito de Samuel: Cotizapp tiene
acceso a todo desde el admin):

- **Por orden:** el comprobante consolidado, la factura de cada proveedor,
  las guías y las notas de crédito.
- **En general:**
  - filtros por proveedor, comprador y período (hoy solo por orden y tipo);
  - el estado de cada documento ante el SII;
  - las facturas de comisión;
  - PDF y XML de cada documento;
  - exportación para el contador.

**Impacto:**

- **Datos:** modelo de documentos (emisor por proveedor, comprobante
  consolidado, facturas de comisión) y su migración.
- **Emisión:** `emitirDocumentosOrden` y el retorno del pago.
- **Reembolsos:** las notas de crédito van por proveedor.
- **Liquidaciones:** la factura de comisión sale de la liquidación semanal.
- **Pantallas:** las del admin-site, Mis pedidos en el ecommerce y en la app,
  y el panel del proveedor.
- **Integración real con el SII o con un servicio de facturación:** hoy está
  fuera del alcance.

**Antes de implementar:** validar el modelo con un contador. En particular,
el IVA de la comisión y del despacho, y quién emite la guía.
