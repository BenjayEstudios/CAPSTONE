# Diseño de los correos con la identidad de Cotizapp

**Fecha:** 2026-12-11 · **Épica:** KAN-88 · **Ticket:** KAN-234 (mejora del mismo ticket)

## Qué cambió

- **Marco común para los cuatro correos:**
  - preheader oculto;
  - encabezado petróleo con el logo PNG y una franja arena, aqua y turquesa;
  - tarjeta blanca de 600 px sobre fondo `#EAF4F3`, con tipografía de sistema;
  - botón turquesa a prueba de Outlook;
  - pie con el lema («Un producto. Todos los distribuidores. Un solo
    carro.»), un enlace a la tienda y por qué se recibe el correo.

  Siempre va el texto plano, también con pie. Detalle y criterios en
  [CORREO-DISENO.md](../desarrollo/CORREO-DISENO.md).
- **Contenido nuevo por correo**, con bloques que arma el sistema:
  - **Confirmación de compra:** folio, total, lo comprado a cada
    distribuidor (productos, cajas × precio por caja, despacho o retiro con
    plazo) y botón «Ver mi pedido» (`/pedidos/<id>`).
  - **Nueva orden al proveedor:** qué preparar (líneas y cajas), el
    recuadro de entrega con el cliente, cuánto recibe (productos + despacho
    − comisión) y botón «Ver la orden en mi panel».
  - **Recuperación de clave:** botón «Crear contraseña nueva», el enlace
    para copiar y la vigencia (30 minutos, de `RECUPERACION_VALIDEZ_MIN`).
  - **Invitación al panel:** bienvenida, recuadro con usuario y clave
    temporal destacada, y botón «Ingresar al panel».
- **Contrato de variables (retrocompatible):** las variables de antes
  siguen igual y hay nuevas:
  - de texto: `url_pedido`, `comprador`, `entrega`, `monto_a_recibir` y
    `vigencia`;
  - de bloque: `detalle_compra`, `boton_pedido`, `detalle_orden`,
    `boton_orden`, `boton_recuperacion`, `datos_acceso` y `boton_panel`.

  En domain, `VariablePlantillaCorreo` suma `bloque?: boolean`,
  `CorreoSaliente.plantilla` suma `bloques?` (`BloqueCorreo { html, texto }`)
  y el catálogo suma `preheader` y `motivo` por correo, que no se editan
  desde el admin.
- **Sin fila, inactiva o con la base caída**, se envía el **contenido por
  defecto del catálogo con el diseño**. Antes se enviaba solo el texto plano
  de `correos.ts`, que queda como último respaldo si el armado fallara. En
  QA (`plantilla_correo` con 0 filas) los correos pasan de texto plano a
  diseño completo.
- **Asuntos con tildes:** «Confirmación de compra CM-…», «Recupera tu
  contraseña de Cotizapp» y «Te invitaron al panel de Cotizapp».
- **Admin-site:**
  - la vista previa muestra el correo completo en el iframe con `sandbox`,
    con selector **Escritorio · 680 px / Móvil · 375 px**;
  - las variables de bloque llevan la marca **Bloque**;
  - una nota explica que los estilos, el encabezado y el pie se agregan
    solos.

  «Enviar prueba» manda el correo con el diseño y «Restaurar original»
  vuelve al contenido nuevo.

## Endpoints

Mismas rutas y mismos permisos que en KAN-234. Cambia lo que devuelven:

- `POST /plantillas-correo/:clave/vista-previa`: `html` ahora es el
  documento completo con el diseño (antes, el cuerpo suelto) y `texto` trae
  el pie.
- `POST /plantillas-correo/:clave/prueba`: envía ese mismo documento.
- `GET /plantillas-correo`: `variables[]` puede traer `bloque: true`.

```bash
curl -X POST "$API/plantillas-correo/nueva_orden_proveedor/vista-previa" \
  -H "Authorization: Bearer $TOKEN_ADMIN" -H "Content-Type: application/json" -d '{}'
# { "asunto": "Nueva orden CM-10042", "html": "<!DOCTYPE html>...", "texto": "Hola Distribuidora Los Andes,...", "variablesDesconocidas": [] }
```

## Por qué así

- **Cuerpo editable como HTML parcial, no bloques fijos:**
  - las plantillas ya guardadas son HTML y siguen sirviendo sin migración (se
    probó guardando el contenido viejo: sale envuelto en el marco);
  - el admin sigue redactando libremente;
  - el marco y los estilos en línea los pone el código, así que el admin no
    puede romper el diseño;
  - lo que no se puede escribir a mano de forma confiable (tablas,
    botones VML) va como bloque del sistema, igual que el patrón de
    referencia estudiado: un marco común más bloques que arma el código.
- **Bloques como variables:** el admin decide dónde va cada uno y puede
  quitarlo. Los valores se escapan dentro del bloque, así que un nombre con
  `<` sigue sin inyectar marcado.
- **Logo PNG servido por la tienda** (`ECOMMERCE_URL/marca/logo-correo.png`)
  y no adjunto inline: así lo pidió el equipo y no hace falta tocar el
  transporte. Mientras no se despliegue, se ve el alt «Cotizapp».
- **`light only`:** es la opción predecible entre clientes. El marco no
  depende del `<style>` del `<head>`.

## Comportamiento que cambia

- **Correos:** cambian el formato (HTML con diseño) y los asuntos (con
  tildes). Los destinatarios y los momentos de envío son los mismos.
- **Checkout, pagos y liquidaciones: sin cambios.** En el `alPagar` del
  retorno de pago, `notificarOrdenPagada` recibe además `urlPedidos` (solo
  para el enlace del botón). Sigue dentro de su try/catch y no cambia el
  resultado del pago. El detalle de los correos solo lee la orden.
- **Despliegue:**
  - El logo requiere desplegar el ecommerce (`apps/ecommerce/src/marca/logo-correo.png`).
  - Las filas de `plantilla_correo` guardadas en una base sembrada antes de
    este cambio conservan el contenido viejo, que sale envuelto en el marco
    pero sin los bloques nuevos. En el admin aparecen como «Editada»:
    **Restaurar original** las pasa al contenido nuevo. En QA no hay filas,
    así que no hace falta nada.

## Archivos

- **Domain:**
  - `dtos/plantilla-correo.dto.ts` (catálogo nuevo) y su test;
  - `entities/plantilla-correo.entity.ts` (`bloque`);
  - `services/servicio-correo.ts` (`BloqueCorreo`, `bloques`).
- **Application** (en `use-cases/`):
  - `correo-diseno.ts` y su test (nuevos);
  - `correo-bloques.ts` (nuevo);
  - `correos.ts`;
  - `plantillas-correo.use-cases.ts` y su test;
  - `notificar-orden-pagada.use-case.ts` y su test;
  - `recuperacion-clave.use-case.ts`;
  - `index.ts`.
- **Infrastructure:**
  - `db/schema/plantilla-correo.schema.ts` (comentario);
  - `db/seed/seed.ts` (comentario);
  - `test/plantilla-correo.repository.test.ts`.
- **Backend:**
  - `lib/mail.ts` (`marcaCorreo`);
  - `server/app.ts`;
  - `types/fastify.d.ts`;
  - `routes/plantillas-correo/prueba.ts` y `plantillas-correo.test.ts`;
  - `routes/pagos/index.ts` (`urlPedidos`);
  - `jobs/datos-de-prueba.ts`.
- **Admin-site:**
  - `features/plantillas-correo/` (componente, plantilla, CSS, util y spec);
  - `core/models/plantillas-correo.models.ts`.
- **Ecommerce:** `src/marca/logo-correo.png` (nuevo).
- **Base:**
  - `DataBase/dbDiagram.sql` (notas);
  - `DataBase/init/02-seed.sql` (regenerado con
    `generar-schema-init.sh --probar`; `01-schema.sql` no cambia).
- **Docs:**
  - `desarrollo/CORREO.md` y `desarrollo/CORREO-DISENO.md` (nuevo);
  - `desarrollo/README.md`;
  - `arquitectura/MODELO-DE-DATOS.md`;
  - los README de application, backend y admin-site.
