# Diseño de los correos

Cómo se arman los correos con el diseño de Cotizapp, qué edita el admin y qué
arma el sistema. Configuración del SMTP en [CORREO.md](CORREO.md); historia
del cambio en
[cambios/2026-12-11-diseno-de-los-correos](../cambios/2026-12-11-diseno-de-los-correos.md).

## Dónde vive cada parte

| Parte | Archivo | Quién la cambia |
|---|---|---|
| Catálogo: asunto, cuerpo y texto por defecto, preheader, motivo y variables | `packages/domain/src/dtos/plantilla-correo.dto.ts` (`CATALOGO_PLANTILLAS_CORREO`) | Código |
| Marco común: preheader, encabezado, tarjeta, pie, botón, estilos en línea | `packages/application/src/use-cases/correo-diseno.ts` | Código |
| Bloques de cada correo y datos de ejemplo de la vista previa | `packages/application/src/use-cases/correo-bloques.ts` | Código |
| Render y composición (`componerCorreo`, `conPlantillasCorreo`) | `packages/application/src/use-cases/plantillas-correo.use-cases.ts` | Código |
| Asunto, cuerpo HTML parcial y texto alternativo | tabla `plantilla_correo` | Admin → **Plantillas de correo** |
| URL de la tienda y del logo (`marcaCorreo`) | `apps/backend/src/lib/mail.ts`, desde `ECOMMERCE_URL` | Entorno |
| Logo PNG (360 × 92, se muestra a 180 px) | `apps/ecommerce/src/marca/logo-correo.png` | Diseño |

## El cuerpo editable

Es **HTML parcial**: solo el contenido. Al enviar (y en la vista previa) el
sistema:

1. reemplaza `{{variable}}` (escapando el valor) y cada bloque por su HTML;
2. agrega estilos en línea a las etiquetas simples sin `style`: `h1`, `h2`,
   `h3`, `p`, `ul`, `ol`, `li`, `blockquote` (recuadro arena), `hr` y `a`;
3. lo envuelve en el marco.

Al texto plano le agrega el pie. Si el texto alternativo queda vacío, se
deriva del HTML, con la versión de texto de cada bloque. En el asunto, un
bloque queda vacío.

**Por qué HTML parcial y no bloques fijos:** las plantillas ya guardadas
(KAN-234) son HTML y siguen funcionando sin migrar. Además, el admin conserva
la libertad de redactar y los estilos del marco no dependen de lo que escriba.
Lo difícil de mantener a mano (tablas, botones para Outlook) son bloques que
arma el sistema.

## Variables y bloques por correo

Las variables de antes siguen igual. Las marcadas como bloque llegan en
`CorreoSaliente.plantilla.bloques` (`{ html, texto }`) y en el catálogo
llevan `bloque: true`.

| Correo | Variables de texto | Bloques |
|---|---|---|
| `confirmacion_compra` | `nombre`, `folio`, `total`, `url_pedido` (nueva) | `detalle_compra`: folio, distribuidores y total; por distribuidor, entrega, plazo, productos con cajas × precio por caja, subtotal y despacho o retiro. `boton_pedido`: «Ver mi pedido» |
| `nueva_orden_proveedor` | `nombre_proveedor`, `folio`, `url_orden`, `comprador`, `entrega` y `monto_a_recibir` (nuevas) | `detalle_orden`: folio, cajas a preparar, lo que recibe, líneas, recuadro de entrega con el cliente y desglose: productos + despacho − comisión = recibes. `boton_orden`: «Ver la orden en mi panel» |
| `recuperacion_clave` | `nombre`, `url_recuperacion`, `vigencia` (nueva, «30 minutos») | `boton_recuperacion`: «Crear contraseña nueva», más el enlace para copiar |
| `invitacion_usuario` | `nombre`, `email`, `clave_temporal`, `url_panel` | `datos_acceso`: usuario y clave temporal destacada (monoespaciada, fondo arena). `boton_panel`: «Ingresar al panel» |
| `estado_pedido` (2026-12-12) | `nombre`, `folio`, `proveedor`, `estado`, `mensaje_estado`, `url_pedido` | `estado_envio`: avance en tres pasos (en preparación, despachado o listo para retiro, entregado) con el actual en turquesa, código del courier si lo hay y la tarjeta del distribuidor con sus productos vigentes. `boton_pedido`: «Ver mi pedido» |
| `productos_anulados` (2026-12-12) | `nombre`, `folio`, `proveedor`, `motivo_anulacion`, `monto_reembolso`, `url_pedido` | `detalle_anulacion`: productos anulados, despacho devuelto si se anuló todo y «Total a devolver». `boton_pedido`: «Ver mi pedido» |

Todos los datos salen de lo que la orden ya tiene:

- lo que recibe el proveedor es `subtotal + costo_despacho − comision_monto`
  del envío, la misma cuenta de la liquidación;
- el enlace al pedido es `ECOMMERCE_URL/pedidos/<id>`.

Si el detalle no se puede armar, el correo sale sin él.

La clave temporal nunca va en el asunto ni en el preheader, que se ven en la
bandeja (lo comprueba el test del catálogo en domain).

## Criterios técnicos

Tomados del patrón de correos HTML que se ven bien en Gmail, Outlook y Apple
Mail:

- **Layout:** tablas con `role="presentation"`, estilos en línea y
  `max-width: 600px`. Outlook de escritorio no entiende `max-width`, así que
  la tarjeta va dentro de una tabla fija de 600 px en `<!--[if mso]>`.
- **Sin JS ni CSS externo.** El `<style>` del `<head>` solo tiene ajustes
  para celular (bajo 620 px: los datos se apilan y el botón ocupa todo el
  ancho); sin él el correo se ve igual de bien.
- **Preheader** oculto, con relleno para que la bandeja no muestre el resto
  del cuerpo.
- **Botón a prueba de Outlook:** una celda con fondo turquesa y, para
  Outlook de escritorio, un `v:roundrect` VML.
- **Logo:** PNG en URL absoluta, porque los clientes de correo no muestran
  SVG de forma confiable. Lleva `alt="Cotizapp"` en blanco y negrita, que se
  lee sobre el petróleo si las imágenes están bloqueadas. Sin URL de logo,
  usa un logo de texto.
- **Modo oscuro:** `color-scheme: light only`. Apple Mail y Outlook
  respetan los colores; Gmail invierte por su cuenta, y el encabezado
  petróleo con el logo para fondo oscuro se sigue leyendo.
- **Tipografía de sistema:** `-apple-system, Segoe UI, Roboto, Helvetica,
  Arial`.
- **Acentos:** franja arena, aqua y turquesa bajo el encabezado (las líneas
  de velocidad del logo). Fondo arena solo en el dato que más importa: total
  pagado o lo que recibe el proveedor.

## Ver las muestras

- **Admin → Plantillas de correo:** la vista previa muestra el correo
  completo en un iframe con `sandbox` vacío, a 680 px (escritorio: la
  tarjeta de 600 px con su margen) o 375 px (móvil).
- **Fuera del admin:** con `MAIL_DRIVER=consola` y `MAIL_OUT_DIR=<dir>`, cada
  correo queda como `.html` y `.txt`. Las capturas de los cuatro correos (600
  y 375 px) están en `cotizapp-demo/correos/`, fuera del repo.
