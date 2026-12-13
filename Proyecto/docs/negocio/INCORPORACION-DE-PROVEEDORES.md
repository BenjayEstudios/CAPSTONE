# Incorporación de proveedores

Cómo se suma un proveedor a Cotizapp sin que tenga que rehacer su
inventario, y cómo se resuelven el stock, la seguridad de sus datos y la
gestión del cambio. **Es una estrategia propuesta, por validar con el
equipo**, conversada el 2026-12-09. Lo que ya existe en el sistema se marca
como tal; lo demás es hoja de ruta.

## El problema

- **Proveedores sin inventario digital:** llevan el stock en papel, en una
  planilla o de memoria, y además venden en su local.
- **Proveedores con inventario digital:** usan un ERP o un punto de venta,
  cada uno distinto.
- **El miedo del proveedor:** que sea tedioso cargar su catálogo, que tenga
  que "hacer un inventario nuevo" y que sus datos comerciales queden expuestos.
- **Lo que no sirve:** hacer scraping del sitio del proveedor todos los días.
  No es genuino: no sabríamos cuándo vendió algo por fuera, así que no hay
  trazabilidad del stock. Tampoco se toman fotos ni fichas de retailers (Líder
  y similares): tienen derechos de autor y sus términos lo prohíben.

## El alta: cómo entra hoy un proveedor nuevo

**Existe** (KAN-100 y, desde el 2026-12-11, KAN-259,
[entrada](../cambios/2026-12-11-proveedor-en-revision.md)). Hasta el 11-12
un proveedor nuevo no podía ser aprobado: el login lo rechazaba mientras
estuviera en revisión, y sin sesión no podía subir los documentos que exige
la aprobación. El flujo real ahora es:

1. **Solicitud en `/vender`:** datos de la empresa, del representante y de
   acceso. Queda la organización **en revisión**, con su usuario activo, y se
   abre el caso de moderación "alta de proveedor".
2. **Ingresa de inmediato** con su correo y clave a un **panel restringido**:
   un aviso "Cuenta en revisión", los tres documentos que se piden
   (inicio de actividades, resolución sanitaria y certificado de vigencia) con
   su estado (falta, en revisión, aprobado o rechazado con el motivo) y su
   perfil de empresa. Puede subir cada documento (PDF, JPG o PNG de hasta
   5 MB) y abrirlo con **Ver**. Nada más: publicar ofertas, ventas,
   inventario, API y lo demás responde "en revisión" hasta que lo aprueben.
   En la app móvil ve una pantalla que le pide subir los documentos desde la
   web.
3. **El equipo revisa** en el admin (ficha del proveedor): abre cada
   documento con **Ver documento**, lo aprueba o lo rechaza con un motivo, y
   la ficha dice qué falta para aprobar.
4. **Aprobación:** con los tres documentos aprobados se aprueba la empresa
   (opcionalmente con su comisión). Al volver a ingresar, o con "Revisar si
   ya está aprobada" en el aviso, el proveedor tiene el panel completo.

**Privacidad:** los documentos nunca quedan en una URL pública. Solo los
abren el proveedor dueño y un administrador con el permiso de aprobar
proveedores.

**Pendiente:** no hay un correo que le avise al proveedor cuando se aprueba
(hoy se entera al ingresar), y los documentos siguen en el disco del
servidor hasta que exista el almacenamiento en Spaces.

## La idea central: el cupo Cotizapp

**No necesitamos conocer todo el inventario del proveedor, solo lo que nos
asigna.** El proveedor separa una cantidad para vender por Cotizapp (por
ejemplo, 20 cajas de leche). Cada venta online descuenta de ese cupo; lo que
vende en su local sale del resto de su bodega.

- **Ya existe:** el stock de una oferta es opcional (`cajasDisponibles`
  nulo = "disponible" sin cifra) y se descuenta al confirmar cada orden.
- **Ya existe también:** pausar y reanudar una oferta con un toque desde la
  app, y ajustar su cupo y precio (KAN-229, pestaña Ofertas del distribuidor;
  el panel web ya lo hacía).
- **Falta:** un recordatorio periódico ("¿sigues teniendo estas 5 ofertas?").
- **El riesgo que queda**, vender algo que ya no tiene, se cubre con el
  contrato: un plazo para confirmar el pedido, devolución automática al
  comprador si lo rechaza y efecto en su reputación. Hoy el sistema no tiene
  ese paso de confirmación; es hoja de ruta.

> **Para la comisión:** "No le pedimos digitalizar su negocio para empezar.
> Nos asigna un cupo y con eso vendemos sin sobreventa."

## Proveedor sin inventario digital

1. **Elige productos del catálogo maestro** en vez de crearlos: nombre,
   formato y foto ya están. Solo pone precio por caja, mínimo y cupo
   (ya existe, KAN-212).
2. **Carga asistida la primera vez:** el proveedor (o el equipo de Cotizapp
   con él) sube su lista de precios como la tiene, una foto, un PDF o el
   texto, y la IA la convierte en ofertas que él revisa antes de publicar.
   **Existe como MVP** (KAN-236,
   [entrada](../cambios/2026-12-11-lista-de-precios-con-ia.md)): "Cargar
   lista con IA" en Mis productos. La IA lee cada producto con su precio por
   caja, lo asocia al catálogo maestro (por EAN, SKU o nombre y marca) con
   una confianza alta, media o baja, y lo simula con las mismas reglas que la
   importación por Excel; el proveedor desmarca lo que no quiera y aplica. El
   archivo no se guarda. Necesita una clave de la API de Anthropic
   (≈ US$0,10 por una lista de 30 productos,
   [IA-LISTA-DE-PRECIOS.md](../desarrollo/IA-LISTA-DE-PRECIOS.md)).
3. **Empieza con sus 10 productos más vendidos**, no con todo el catálogo.
4. **Después, si quiere, el módulo de inventario** (abajo).

## Proveedor con inventario digital

**No estudiamos su sistema: él se conecta al nuestro.** El token lo emite
Cotizapp; nunca le pedimos las claves de su ERP. Escalera de integración,
de menor a mayor esfuerzo:

| Nivel | Cómo | Estado |
|---|---|---|
| 0. Su lista tal cual | Foto, PDF o texto de la lista de precios que ya usa con sus clientes; la IA la lee | **Existe como MVP** (KAN-236): `POST /ofertas/importar-ia`, "Cargar lista con IA" en Mis productos |
| 1. Excel | Exporta de su sistema y lo sube. Casi todo ERP exporta Excel. | Existe la importación de **productos** (`POST /productos/importar`) y, desde KAN-227, la de **ofertas** (precio, mínimo y cupo: `POST /ofertas/importar`, "Importar desde Excel" en Mis productos) |
| 2. Archivo programado | Su sistema deja el archivo en una URL o carpeta y Cotizapp lo lee cada día | Hoja de ruta |
| 3. API con token | Su informático o su proveedor de software envía stock y precios; Cotizapp le avisa cada venta | **Existe** (KAN-228): token desde el panel, `/integracion/v1` para cupo, precio y estado, y webhook `venta.pagada` firmado ([API-PARA-PROVEEDORES.md](../desarrollo/API-PARA-PROVEEDORES.md)); además del aviso por correo |
| 4. Conector | Integración directa con los ERP más usados (por ejemplo Bsale, que tiene API pública) | Solo si varios proveedores usan el mismo |

El "estudio de sus sistemas" se reduce a una pregunta en el registro: **¿qué
sistema usa?** Con esas respuestas se decide qué conector vale la pena.

> **Para la comisión:** "Ofrecemos niveles, desde un Excel hasta una API, y
> nunca entramos a su sistema: el proveedor decide qué publica."

## Módulo de inventario como servicio pagado (fase 2)

Para quien no tiene sistema (KAN-230), un inventario simple dentro de la misma
plataforma: mismo backend, mismo catálogo maestro. Registra también las
ventas del local, así el cupo puede igualarse al stock real.

**Estado: existe el MVP** (KAN-230,
[entrada](../cambios/2026-12-10-modulo-de-inventario.md)): pestaña
"Inventario" del panel web con lector de códigos (USB o Bluetooth), entradas,
ventas del local, ajustes a un conteo, "Igualar cupo" a la oferta y descuento
automático de cada venta pagada por Cotizapp. Es una **vista previa del plan
Empresa, sin cobro ni gating por plan**; tampoco usa todavía la cámara del
celular.

- **Lector de códigos de barras:** uno USB o Bluetooth funciona como un
  teclado y es barato (ya funciona en el panel web); sin hardware, la cámara
  del celular en la app (pendiente).
- **El catálogo ya tiene el campo EAN** (`producto.ean`, único) y la búsqueda
  ya lo acepta, así que escanear encuentra el producto. Falta cargar los
  códigos: los productos de prueba no los tienen.
- **Va en el plan Empresa** ($59.990 + IVA al mes, decidido el 11-12), ver
  [PLANES-DEL-PROVEEDOR.md](PLANES-DEL-PROVEEDOR.md). Responde la nota de la
  reunión del 07-12 sobre "acceso a un inventario".
- **No es requisito de entrada.** El marketplace funciona sin él.

## Gestión del cambio

El mayor riesgo es que el proveedor no se lleve bien con la tecnología.

- **Pocas acciones en la app:** pausar, reanudar, cambiar precio y ver
  pedidos. Lo demás puede esperar.
- **Primera carga hecha por nosotros** y capacitación presencial de unos
  30 minutos.
- **Videos cortos y soporte por WhatsApp.**
- **Un encargado por negocio:** a menudo un hijo o un empleado.
- **Piloto con 3 a 5 proveedores** antes de abrir, midiendo cuántos siguen
  actualizando sus ofertas al mes.

## Seguridad de sus datos: contrato y privacidad

**Términos y condiciones del proveedor** (borrador para la demo en `/terminos` desde el 11-12, KAN-247; falta la revisión legal):

- Sus datos de inventario y ventas **son suyos**. Cotizapp los usa solo para
  operar el marketplace.
- Nunca se muestran a otros proveedores. La comparación de precios ya oculta
  quién es el más barato.
- En el BI y la analítica solo aparecen agregados y anónimos.
- Si se va, puede exportarlos y pedir que se borren.
- También fija el cupo comprometido, el plazo de confirmación, la comisión y
  los 6 meses de gracia.

**Política de privacidad para compradores:** sus datos personales caen bajo
la Ley 21.719, que reemplaza a la 19.628 y debería estar vigente desde
diciembre de 2026 (verificar la fecha). La falta de esta política la
reconocía el banco de preguntas (pregunta 20); desde el 11-12 hay un
borrador en `/privacidad` (KAN-247), todavía sin revisión legal.

## Cómo convencerlo

- **Vende más sin construir una tienda:** clientes que hoy no lo encuentran.
- **Paga solo si vende**, y los primeros 6 meses no paga.
- **Cobro asegurado** y liquidación semanal.
- **Sabe cómo está su precio** frente a la competencia.
- **Entrar no cuesta trabajo:** cupo, catálogo maestro y carga asistida
  (una foto de su lista basta, KAN-236).

## Qué falta decidir

- Si el equipo adopta el cupo como política y lo pone en el contrato.
- Quién hace la carga asistida y cuánto cuesta por proveedor (con la IA, el
  costo de la API es de centavos de dólar por lista; falta decidir si la
  hace el proveedor solo o con alguien del equipo).
- El plazo para confirmar un pedido y qué pasa si no se confirma.
