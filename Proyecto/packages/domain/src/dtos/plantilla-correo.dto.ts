import { z } from "zod";
import type { VariablePlantillaCorreo } from "../entities/plantilla-correo.entity.js";
import { listaCorreosSchema } from "./lista-correos.dto.js";

// Catalogo de los correos que el sistema envia (KAN-234). Es la fuente de:
// - el seed de plantilla_correo (una fila por clave);
// - el contenido por defecto que muestra el admin antes de guardar, el de
//   "Restaurar" y el que se envia cuando no hay fila, esta inactiva o la base
//   falla;
// - las variables que cada evento entrega (las unicas que el editor acepta).
//
// Diseno de los correos (2026-12-11): el cuerpo editable es HTML PARCIAL
// (parrafos, titulos, negritas, enlaces). El marco comun (preheader,
// encabezado con el logo, tarjeta blanca de 600 px, pie con el lema y el
// motivo) lo agrega application al enviar y en la vista previa; los estilos
// en linea de las etiquetas simples tambien. Las variables con `bloque: true`
// (detalle de la compra, botones, datos de acceso) las arma el sistema como
// tablas y botones "a prueba de Outlook". `preheader` y `motivo` no se editan
// desde el admin: viven en el codigo y aceptan las variables de texto.
// El texto alternativo reproduce el correo de respaldo de
// application/use-cases/correos.ts (lo comprueba su test).
export interface PlantillaCorreoPorDefecto {
  clave: string;
  nombre: string;
  descripcion: string;
  asunto: string;
  cuerpoHtml: string;
  cuerpoTexto: string;
  /** Texto corto que la bandeja de entrada muestra junto al asunto (oculto en el correo). */
  preheader: string;
  /** Por que recibes este correo (pie). */
  motivo: string;
  variables: VariablePlantillaCorreo[];
}

const FIRMA_TEXTO = "\n\nEl equipo de Cotizapp";
const FIRMA_HTML = "<p>El equipo de Cotizapp</p>";

export const CATALOGO_PLANTILLAS_CORREO: readonly PlantillaCorreoPorDefecto[] = [
  {
    clave: "confirmacion_compra",
    nombre: "Confirmación de compra",
    descripcion: "Al comprador, cuando el pago de su orden queda aprobado.",
    asunto: "Confirmación de compra {{folio}}",
    preheader: "Recibimos tu pago de {{total}}. Cada distribuidor ya está preparando su parte.",
    motivo: "Recibes este correo porque hiciste una compra en Cotizapp con esta dirección.",
    cuerpoHtml:
      "<h1>¡Gracias por tu compra, {{nombre}}!</h1>\n" +
      "<p>Recibimos el pago de tu pedido <strong>{{folio}}</strong>. Cada distribuidor ya recibió su parte de la orden y comenzó a prepararla.</p>\n" +
      "{{detalle_compra}}\n" +
      "{{boton_pedido}}\n" +
      "<p>En Mis pedidos puedes seguir el estado de cada envío y calificar a cada distribuidor cuando te llegue.</p>\n" +
      FIRMA_HTML,
    cuerpoTexto:
      "Hola {{nombre}},\n\n" +
      "Recibimos el pago de tu pedido {{folio}}. Cada distribuidor ya recibió su parte de la orden y comenzó a prepararla.\n\n" +
      "{{detalle_compra}}\n\n" +
      "{{boton_pedido}}\n\n" +
      "En Mis pedidos puedes seguir el estado de cada envío y calificar a cada distribuidor cuando te llegue." +
      FIRMA_TEXTO,
    variables: [
      { nombre: "nombre", descripcion: "Nombre del comprador", ejemplo: "Camila Rojas" },
      { nombre: "folio", descripcion: "Folio de la orden", ejemplo: "CM-10042" },
      { nombre: "total", descripcion: "Total pagado, con formato CLP", ejemplo: "$84.990" },
      { nombre: "url_pedido", descripcion: "Enlace al detalle del pedido en Mis pedidos", ejemplo: "https://cotizapp.duckdns.org/pedidos/42" },
      {
        nombre: "detalle_compra",
        descripcion: "Bloque: folio, total y lo comprado a cada distribuidor (productos, cajas, precio, despacho o retiro)",
        ejemplo: "(tabla con el detalle de la compra)",
        bloque: true
      },
      { nombre: "boton_pedido", descripcion: "Bloque: botón «Ver mi pedido»", ejemplo: "(botón Ver mi pedido)", bloque: true }
    ]
  },
  {
    clave: "nueva_orden_proveedor",
    nombre: "Aviso de venta al proveedor",
    descripcion: "A cada proveedor de la orden (email de contacto), cuando el pago queda aprobado.",
    asunto: "Nueva orden {{folio}}",
    preheader: "{{comprador}} te compró por Cotizapp. Prepara el pedido; recibes {{monto_a_recibir}}.",
    motivo: "Recibes este correo porque esta dirección es el contacto de ventas de {{nombre_proveedor}} en Cotizapp.",
    cuerpoHtml:
      "<h1>Tienes una nueva orden</h1>\n" +
      "<p>Hola {{nombre_proveedor}}, <strong>{{comprador}}</strong> te compró a través de Cotizapp y el pago ya está aprobado. Esto es lo que debes preparar:</p>\n" +
      "{{detalle_orden}}\n" +
      "{{boton_orden}}\n" +
      "<p>Cuando despaches o dejes listo el retiro, márcalo en tu panel para que el comprador vea el avance. El monto se paga en la liquidación semanal.</p>\n" +
      FIRMA_HTML,
    cuerpoTexto:
      "Hola {{nombre_proveedor}},\n\n" +
      "{{comprador}} te compró a través de Cotizapp y el pago ya está aprobado. Esto es lo que debes preparar:\n\n" +
      "{{detalle_orden}}\n\n" +
      "{{boton_orden}}\n\n" +
      "Cuando despaches o dejes listo el retiro, márcalo en tu panel para que el comprador vea el avance. El monto se paga en la liquidación semanal." +
      FIRMA_TEXTO,
    variables: [
      { nombre: "nombre_proveedor", descripcion: "Nombre de fantasía o razón social del proveedor", ejemplo: "Distribuidora Los Andes" },
      { nombre: "folio", descripcion: "Folio de la orden", ejemplo: "CM-10042" },
      { nombre: "url_orden", descripcion: "Enlace al panel de ventas del proveedor", ejemplo: "https://cotizapp.duckdns.org/proveedor/ventas" },
      { nombre: "comprador", descripcion: "Empresa que compró", ejemplo: "Restaurante El Fogón" },
      { nombre: "entrega", descripcion: "Despacho (con la dirección) o retiro (con el punto)", ejemplo: "Despacho a Av. Providencia 1234, of. 5, Providencia, Región Metropolitana" },
      { nombre: "monto_a_recibir", descripcion: "Lo que recibe el proveedor: subtotal + despacho − comisión, con formato CLP", ejemplo: "$68.893" },
      {
        nombre: "detalle_orden",
        descripcion: "Bloque: líneas a preparar (productos y cajas), entrega y cuánto recibe",
        ejemplo: "(tabla con el detalle de la orden)",
        bloque: true
      },
      { nombre: "boton_orden", descripcion: "Bloque: botón «Ver la orden en mi panel»", ejemplo: "(botón Ver la orden en mi panel)", bloque: true }
    ]
  },
  {
    clave: "recuperacion_clave",
    nombre: "Recuperación de contraseña",
    descripcion: "A compradores y proveedores que piden recuperar su clave desde el ecommerce o la app.",
    asunto: "Recupera tu contraseña de Cotizapp",
    preheader: "Usa el enlace para crear una contraseña nueva. Vence en {{vigencia}}.",
    motivo: "Recibes este correo porque se pidió recuperar la contraseña de la cuenta de Cotizapp asociada a esta dirección.",
    cuerpoHtml:
      "<h1>Crea una contraseña nueva</h1>\n" +
      "<p>Hola {{nombre}}, recibimos una solicitud para cambiar la contraseña de tu cuenta en Cotizapp.</p>\n" +
      "{{boton_recuperacion}}\n" +
      "<p>El enlace sirve una sola vez y vence en <strong>{{vigencia}}</strong>.</p>\n" +
      "<p>Si no lo solicitaste, ignora este mensaje: tu contraseña actual sigue funcionando.</p>\n" +
      FIRMA_HTML,
    cuerpoTexto:
      "Hola {{nombre}},\n\n" +
      "Recibimos una solicitud para cambiar la contraseña de tu cuenta en Cotizapp.\n\n" +
      "{{boton_recuperacion}}\n\n" +
      "El enlace sirve una sola vez y vence en {{vigencia}}.\n\n" +
      "Si no lo solicitaste, ignora este mensaje: tu contraseña actual sigue funcionando." +
      FIRMA_TEXTO,
    variables: [
      { nombre: "nombre", descripcion: "Nombre del usuario", ejemplo: "Camila Rojas" },
      { nombre: "url_recuperacion", descripcion: "Enlace de un solo uso para definir la clave nueva", ejemplo: "https://cotizapp.duckdns.org/restablecer-clave?token=ejemplo" },
      { nombre: "vigencia", descripcion: "Cuánto dura el enlace", ejemplo: "30 minutos" },
      {
        nombre: "boton_recuperacion",
        descripcion: "Bloque: botón «Crear contraseña nueva» y el enlace para copiar",
        ejemplo: "(botón Crear contraseña nueva)",
        bloque: true
      }
    ]
  },
  {
    clave: "invitacion_usuario",
    nombre: "Invitación al panel",
    descripcion: "A un usuario interno creado desde el admin con invitación por correo (lleva su clave temporal).",
    asunto: "Te invitaron al panel de Cotizapp",
    preheader: "Se creó tu cuenta en el panel de administración de Cotizapp.",
    motivo: "Recibes este correo porque un administrador de Cotizapp creó una cuenta con esta dirección.",
    cuerpoHtml:
      "<h1>Te damos la bienvenida a Cotizapp</h1>\n" +
      "<p>Hola {{nombre}}, se creó una cuenta para ti en el panel de administración de Cotizapp. Estos son tus datos para el primer ingreso:</p>\n" +
      "{{datos_acceso}}\n" +
      "{{boton_panel}}\n" +
      "<p>Por seguridad, no compartas esta clave y elimina este correo después de ingresar.</p>\n" +
      FIRMA_HTML,
    cuerpoTexto:
      "Hola {{nombre}},\n\n" +
      "Se creó una cuenta para ti en el panel de administración de Cotizapp. Estos son tus datos para el primer ingreso:\n\n" +
      "{{datos_acceso}}\n\n" +
      "{{boton_panel}}\n\n" +
      "Por seguridad, no compartas esta clave y elimina este correo después de ingresar." +
      FIRMA_TEXTO,
    variables: [
      { nombre: "nombre", descripcion: "Nombre del usuario invitado", ejemplo: "Pedro Soto" },
      { nombre: "email", descripcion: "Correo con que ingresa (su usuario)", ejemplo: "pedro.soto@cotizapp.test" },
      { nombre: "clave_temporal", descripcion: "Clave temporal generada", ejemplo: "Ejemplo.Clave-123" },
      { nombre: "url_panel", descripcion: "Enlace al panel de administración", ejemplo: "https://admin.cotizapp.duckdns.org" },
      { nombre: "datos_acceso", descripcion: "Bloque: usuario y clave temporal destacados", ejemplo: "(recuadro con usuario y clave temporal)", bloque: true },
      { nombre: "boton_panel", descripcion: "Bloque: botón «Ingresar al panel»", ejemplo: "(botón Ingresar al panel)", bloque: true }
    ]
  },
  // 2026-12-12: avisos al comprador cuando un proveedor mueve su parte del
  // pedido (cambio de estado) o anula productos (con el reembolso).
  {
    clave: "estado_pedido",
    nombre: "Cambio de estado del pedido",
    descripcion: "Al comprador, cada vez que un distribuidor cambia el estado de su parte del pedido (en preparación, despachado, listo para retiro, entregado).",
    asunto: "Tu pedido {{folio}}: {{estado}}",
    preheader: "{{proveedor}} actualizó tu pedido: {{estado}}.",
    motivo: "Recibes este correo porque hiciste una compra en Cotizapp con esta dirección.",
    cuerpoHtml:
      "<h1>Tu pedido avanzó</h1>\n" +
      "<p>Hola {{nombre}}, <strong>{{proveedor}}</strong> actualizó su parte de tu pedido <strong>{{folio}}</strong>: ahora está <strong>{{estado}}</strong>.</p>\n" +
      "<p>{{mensaje_estado}}</p>\n" +
      "{{estado_envio}}\n" +
      "{{boton_pedido}}\n" +
      "<p>Si compraste a varios distribuidores, cada uno avanza por separado y te avisamos de cada cambio.</p>\n" +
      FIRMA_HTML,
    cuerpoTexto:
      "Hola {{nombre}},\n\n" +
      "{{proveedor}} actualizó su parte de tu pedido {{folio}}: ahora está {{estado}}.\n\n" +
      "{{mensaje_estado}}\n\n" +
      "{{estado_envio}}\n\n" +
      "{{boton_pedido}}\n\n" +
      "Si compraste a varios distribuidores, cada uno avanza por separado y te avisamos de cada cambio." +
      FIRMA_TEXTO,
    variables: [
      { nombre: "nombre", descripcion: "Nombre del comprador", ejemplo: "Camila Rojas" },
      { nombre: "folio", descripcion: "Folio de la orden", ejemplo: "CM-10042" },
      { nombre: "proveedor", descripcion: "Distribuidor que cambió el estado", ejemplo: "Distribuidora Los Andes" },
      { nombre: "estado", descripcion: "Estado actual de su parte, en minúsculas", ejemplo: "despachado" },
      { nombre: "mensaje_estado", descripcion: "Qué significa el estado para el comprador", ejemplo: "Tus productos van en camino a la dirección de entrega." },
      { nombre: "url_pedido", descripcion: "Enlace al detalle del pedido en Mis pedidos", ejemplo: "https://cotizapp.duckdns.org/pedidos/42" },
      {
        nombre: "estado_envio",
        descripcion: "Bloque: avance (preparación, despacho o retiro, entrega), entrega y productos del distribuidor",
        ejemplo: "(avance del envío con sus productos)",
        bloque: true
      },
      { nombre: "boton_pedido", descripcion: "Bloque: botón «Ver mi pedido»", ejemplo: "(botón Ver mi pedido)", bloque: true }
    ]
  },
  {
    clave: "productos_anulados",
    nombre: "Productos anulados del pedido",
    descripcion: "Al comprador, cuando un distribuidor anula productos de su parte del pedido antes de despacharla (con el reembolso).",
    asunto: "Cambios en tu pedido {{folio}}",
    preheader: "{{proveedor}} anuló productos de tu pedido. Te devolvemos {{monto_reembolso}}.",
    motivo: "Recibes este correo porque hiciste una compra en Cotizapp con esta dirección.",
    cuerpoHtml:
      "<h1>Hubo un cambio en tu pedido</h1>\n" +
      "<p>Hola {{nombre}}, <strong>{{proveedor}}</strong> no podrá entregar algunos productos de tu pedido <strong>{{folio}}</strong>. Motivo: {{motivo_anulacion}}.</p>\n" +
      "{{detalle_anulacion}}\n" +
      "<p>Te devolvemos <strong>{{monto_reembolso}}</strong> al mismo medio con que pagaste. Según tu banco, puede tardar algunos días hábiles en verse.</p>\n" +
      "{{boton_pedido}}\n" +
      FIRMA_HTML,
    cuerpoTexto:
      "Hola {{nombre}},\n\n" +
      "{{proveedor}} no podrá entregar algunos productos de tu pedido {{folio}}. Motivo: {{motivo_anulacion}}.\n\n" +
      "{{detalle_anulacion}}\n\n" +
      "Te devolvemos {{monto_reembolso}} al mismo medio con que pagaste. Según tu banco, puede tardar algunos días hábiles en verse.\n\n" +
      "{{boton_pedido}}" +
      FIRMA_TEXTO,
    variables: [
      { nombre: "nombre", descripcion: "Nombre del comprador", ejemplo: "Camila Rojas" },
      { nombre: "folio", descripcion: "Folio de la orden", ejemplo: "CM-10042" },
      { nombre: "proveedor", descripcion: "Distribuidor que anuló los productos", ejemplo: "Distribuidora Los Andes" },
      { nombre: "motivo_anulacion", descripcion: "Motivo que eligió el distribuidor (y su detalle)", ejemplo: "sin stock" },
      { nombre: "monto_reembolso", descripcion: "Monto que se devuelve, con formato CLP", ejemplo: "$12.490" },
      { nombre: "url_pedido", descripcion: "Enlace al detalle del pedido en Mis pedidos", ejemplo: "https://cotizapp.duckdns.org/pedidos/42" },
      {
        nombre: "detalle_anulacion",
        descripcion: "Bloque: productos anulados, despacho devuelto si corresponde y el total que se devuelve",
        ejemplo: "(tabla con los productos anulados)",
        bloque: true
      },
      { nombre: "boton_pedido", descripcion: "Bloque: botón «Ver mi pedido»", ejemplo: "(botón Ver mi pedido)", bloque: true }
    ]
  }
];

export const CLAVES_PLANTILLA_CORREO: string[] = CATALOGO_PLANTILLAS_CORREO.map((p) => p.clave);

export function plantillaCorreoPorDefecto(clave: string): PlantillaCorreoPorDefecto | undefined {
  return CATALOGO_PLANTILLAS_CORREO.find((p) => p.clave === clave);
}

export const LARGO_MAXIMO_ASUNTO = 200;
export const LARGO_MAXIMO_CUERPO = 20000;

export const claveParamSchema = z.object({
  clave: z.string().regex(/^[a-z0-9_]{1,60}$/, "Clave invalida")
});

// PUT /plantillas-correo/:clave. Reemplaza asunto y cuerpos; cuerpoTexto
// vacio o ausente = se deriva del HTML. activa ausente = se mantiene.
export const actualizarPlantillaCorreoSchema = z.object({
  asunto: z.string().trim().min(1, "El asunto es obligatorio").max(LARGO_MAXIMO_ASUNTO),
  cuerpoHtml: z.string().trim().min(1, "El cuerpo es obligatorio").max(LARGO_MAXIMO_CUERPO),
  cuerpoTexto: z
    .string()
    .max(LARGO_MAXIMO_CUERPO)
    .nullish()
    .transform((v) => (v && v.trim() ? v : null)),
  activa: z.boolean().optional()
});
export type ActualizarPlantillaCorreoDto = z.infer<typeof actualizarPlantillaCorreoSchema>;

// Vista previa y prueba: lo que se esta editando (sin guardar). Lo que no
// venga se toma de la plantilla vigente.
export const borradorPlantillaCorreoSchema = z.object({
  asunto: z.string().max(LARGO_MAXIMO_ASUNTO).optional(),
  cuerpoHtml: z.string().max(LARGO_MAXIMO_CUERPO).optional(),
  cuerpoTexto: z.string().max(LARGO_MAXIMO_CUERPO).nullish()
});
export type BorradorPlantillaCorreoDto = z.infer<typeof borradorPlantillaCorreoSchema>;

// `para`: uno o varios destinatarios (hasta MAXIMO_DESTINATARIOS_CORREO),
// como string separado por coma ("a@x.cl, b@y.cl") o como lista. Un string
// con un solo correo es el contrato de siempre. Sale normalizado a string[]
// (sin espacios ni duplicados).
export const pruebaPlantillaCorreoSchema = borradorPlantillaCorreoSchema.extend({
  para: listaCorreosSchema()
});
export type PruebaPlantillaCorreoDto = z.infer<typeof pruebaPlantillaCorreoSchema>;
