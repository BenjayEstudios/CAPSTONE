import { z } from "zod";
import type { VariablePlantillaCorreo } from "../entities/plantilla-correo.entity.js";

// Catalogo de los correos que el sistema envia (KAN-234). Es la fuente de:
// - el seed de plantilla_correo (una fila por clave);
// - el contenido por defecto que muestra el admin antes de guardar y el de
//   "Restaurar";
// - las variables que cada evento entrega (las unicas que el editor acepta).
// Asunto y cuerpos usan {{variable}}. El texto alternativo reproduce el
// correo que el codigo enviaba antes de KAN-234 (plantillas en
// application/use-cases/correos.ts, que siguen siendo el respaldo).
export interface PlantillaCorreoPorDefecto {
  clave: string;
  nombre: string;
  descripcion: string;
  asunto: string;
  cuerpoHtml: string;
  cuerpoTexto: string;
  variables: VariablePlantillaCorreo[];
}

const FIRMA_TEXTO = "\n\n-- Equipo Cotizapp";
const FIRMA_HTML = "<p>-- Equipo Cotizapp</p>";

export const CATALOGO_PLANTILLAS_CORREO: readonly PlantillaCorreoPorDefecto[] = [
  {
    clave: "confirmacion_compra",
    nombre: "Confirmación de compra",
    descripcion: "Al comprador, cuando el pago de su orden queda aprobado.",
    asunto: "Confirmacion de compra {{folio}}",
    cuerpoHtml:
      "<p>Hola {{nombre}},</p>\n" +
      "<p>Tu compra fue confirmada. Folio: <strong>{{folio}}</strong>.<br>Total: {{total}}</p>\n" +
      "<p>Gracias por comprar en Cotizapp.</p>\n" +
      FIRMA_HTML,
    cuerpoTexto: "Hola {{nombre}},\n\nTu compra fue confirmada. Folio: {{folio}}.\nTotal: {{total}}\n\nGracias por comprar en Cotizapp." + FIRMA_TEXTO,
    variables: [
      { nombre: "nombre", descripcion: "Nombre del comprador", ejemplo: "Camila Rojas" },
      { nombre: "folio", descripcion: "Folio de la orden", ejemplo: "CM-10042" },
      { nombre: "total", descripcion: "Total pagado, con formato CLP", ejemplo: "$84.990" }
    ]
  },
  {
    clave: "nueva_orden_proveedor",
    nombre: "Aviso de venta al proveedor",
    descripcion: "A cada proveedor de la orden (email de contacto), cuando el pago queda aprobado.",
    asunto: "Nueva orden {{folio}}",
    cuerpoHtml:
      "<p>Hola {{nombre_proveedor}},</p>\n" +
      "<p>Recibiste una nueva orden (folio <strong>{{folio}}</strong>).<br>Revisala en: <a href=\"{{url_orden}}\">{{url_orden}}</a></p>\n" +
      FIRMA_HTML,
    cuerpoTexto: "Hola {{nombre_proveedor}},\n\nRecibiste una nueva orden (folio {{folio}}).\nRevisala en: {{url_orden}}" + FIRMA_TEXTO,
    variables: [
      { nombre: "nombre_proveedor", descripcion: "Nombre de fantasía o razón social del proveedor", ejemplo: "Distribuidora Los Andes" },
      { nombre: "folio", descripcion: "Folio de la orden", ejemplo: "CM-10042" },
      { nombre: "url_orden", descripcion: "Enlace al panel de ventas del proveedor", ejemplo: "https://cotizapp.duckdns.org/proveedor/ventas" }
    ]
  },
  {
    clave: "recuperacion_clave",
    nombre: "Recuperación de contraseña",
    descripcion: "A compradores y proveedores que piden recuperar su clave desde el ecommerce o la app.",
    asunto: "Recupera tu contrasena de Cotizapp",
    cuerpoHtml:
      "<p>Hola {{nombre}},</p>\n" +
      "<p>Para definir una nueva contrasena ingresa en: <a href=\"{{url_recuperacion}}\">{{url_recuperacion}}</a><br>Si no lo solicitaste, ignora este mensaje.</p>\n" +
      FIRMA_HTML,
    cuerpoTexto: "Hola {{nombre}},\n\nPara definir una nueva contrasena ingresa en: {{url_recuperacion}}\nSi no lo solicitaste, ignora este mensaje." + FIRMA_TEXTO,
    variables: [
      { nombre: "nombre", descripcion: "Nombre del usuario", ejemplo: "Camila Rojas" },
      { nombre: "url_recuperacion", descripcion: "Enlace de un solo uso para definir la clave nueva", ejemplo: "https://cotizapp.duckdns.org/restablecer-clave?token=ejemplo" }
    ]
  },
  {
    clave: "invitacion_usuario",
    nombre: "Invitación al panel",
    descripcion: "A un usuario interno creado desde el admin con invitación por correo (lleva su clave temporal).",
    asunto: "Te invitaron a Cotizapp",
    cuerpoHtml:
      "<p>Hola {{nombre}},</p>\n" +
      "<p>Se creo una cuenta para ti en el panel de Cotizapp.</p>\n" +
      "<p>Ingresa en: <a href=\"{{url_panel}}\">{{url_panel}}</a><br>Usuario: {{email}}<br>Clave temporal: <strong>{{clave_temporal}}</strong></p>\n" +
      "<p>Por seguridad, no compartas esta clave y eliminala de tu correo despues de ingresar.</p>\n" +
      FIRMA_HTML,
    cuerpoTexto:
      "Hola {{nombre}},\n\nSe creo una cuenta para ti en el panel de Cotizapp.\n\n" +
      "Ingresa en: {{url_panel}}\nUsuario: {{email}}\nClave temporal: {{clave_temporal}}\n\n" +
      "Por seguridad, no compartas esta clave y eliminala de tu correo despues de ingresar." +
      FIRMA_TEXTO,
    variables: [
      { nombre: "nombre", descripcion: "Nombre del usuario invitado", ejemplo: "Pedro Soto" },
      { nombre: "email", descripcion: "Correo con que ingresa (su usuario)", ejemplo: "pedro.soto@cotizapp.test" },
      { nombre: "clave_temporal", descripcion: "Clave temporal generada", ejemplo: "Ejemplo.Clave-123" },
      { nombre: "url_panel", descripcion: "Enlace al panel de administración", ejemplo: "https://admin.cotizapp.duckdns.org" }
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

export const pruebaPlantillaCorreoSchema = borradorPlantillaCorreoSchema.extend({
  para: z.string().trim().email("Correo invalido").max(160)
});
export type PruebaPlantillaCorreoDto = z.infer<typeof pruebaPlantillaCorreoSchema>;
