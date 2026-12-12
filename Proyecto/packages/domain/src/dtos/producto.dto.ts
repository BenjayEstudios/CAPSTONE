import { z } from "zod";

// Reglas de formato compartidas por crear/actualizar.
const skuSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(1)
  .max(24)
  .regex(/^[A-Z0-9._-]+$/, "sku invalido: letras, numeros, punto, guion y guion bajo");
const eanSchema = z.string().trim().regex(/^\d{8,14}$/, "ean invalido: 8 a 14 digitos");
const texto = (max: number) => z.string().trim().min(1).max(max);

const campos = {
  nombre: z.string().trim().min(1).max(180),
  sku: skuSchema,
  ean: eanSchema.nullable(),
  categoriaId: z.number().int().positive(),
  marca: texto(80).nullable(),
  formato: texto(80).nullable(),
  contenido: z.number().positive().max(9999999.999).nullable(),
  unidad: z.enum(["kg", "L", "unidad"]),
  descripcion: texto(5000).nullable(),
  // CLP enteros (columna "int unsigned" del DBML).
  precioReferencia: z.number().int().positive().max(4294967295).nullable(),
  // Tope de publicacion sobre el precio de referencia, en % (0 = sin margen).
  topeSobreReferenciaPct: z.number().int().min(0).max(100).nullable(),
  estado: z.enum(["borrador", "publicado", "archivado"])
};

export const crearProductoSchema = z.object({
  nombre: campos.nombre,
  sku: campos.sku,
  ean: campos.ean.optional(),
  categoriaId: campos.categoriaId,
  marca: campos.marca.optional(),
  formato: campos.formato.optional(),
  contenido: campos.contenido.optional(),
  unidad: campos.unidad,
  descripcion: campos.descripcion.optional(),
  precioReferencia: campos.precioReferencia.optional(),
  topeSobreReferenciaPct: campos.topeSobreReferenciaPct.optional(),
  estado: campos.estado.default("borrador")
});

export type CrearProductoDto = z.infer<typeof crearProductoSchema>;

export const actualizarProductoSchema = z
  .object(campos)
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Debes enviar al menos un campo");

export type ActualizarProductoDto = z.infer<typeof actualizarProductoSchema>;

// Query de GET /productos.
export const listarProductosQuerySchema = z.object({
  estado: z.enum(["borrador", "publicado", "archivado"]).optional(),
  categoriaId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().min(1).max(100).optional(),
  // 2026-12-12: solo fichas sin ninguna imagen ("true"/"false" en la query).
  sinImagen: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional()
    .transform((v) => v === true || v === "true"),
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(20)
});

export type ListarProductosQueryDto = z.infer<typeof listarProductosQuerySchema>;

// PUT /productos/:id/imagenes: reemplaza la lista completa (metadatos; la
// subida de archivos aun no existe). Exactamente una principal. ancho/alto
// son opcionales; si se informa ancho debe ser >= 1200 px.
export const ANCHO_MINIMO_IMAGEN = 1200;

// Origen y licencia de una imagen que no es propia (KAN-222), p. ej. una foto
// de Open Food Facts (CC BY-SA 3.0): la licencia exige mostrar la atribucion
// donde se ve la foto. Se guarda dentro de producto.imagenes (JSON), sin
// migracion. Solo URL http(s): se muestran como enlaces.
const urlHttp = z
  .string()
  .trim()
  .url()
  .max(500)
  .refine((u) => /^https?:\/\//i.test(u), "Solo URL http(s)");

export const atribucionImagenSchema = z.object({
  /** Quien publica la foto, ej. "Open Food Facts". */
  fuente: z.string().trim().min(1).max(80),
  /** Autor o contribuyentes (usuario que subio la foto a la fuente). */
  autor: z.string().trim().min(1).max(120).nullable().optional(),
  /** Licencia corta, ej. "CC BY-SA 3.0". */
  licencia: z.string().trim().min(1).max(40),
  licenciaUrl: urlHttp.nullable().optional(),
  /** Pagina del producto en la fuente (ej. world.openfoodfacts.org/product/<ean>). */
  urlFuente: urlHttp.nullable().optional()
});

export type AtribucionImagenDto = z.infer<typeof atribucionImagenSchema>;

export const imagenProductoInputSchema = z.object({
  url: z.string().trim().url().max(2048),
  textoAlt: z.string().trim().max(200).nullable().optional(),
  esPrincipal: z.boolean().default(false),
  orden: z.number().int().min(0).max(1000).optional(),
  ancho: z.number().int().min(ANCHO_MINIMO_IMAGEN, `El ancho minimo es ${ANCHO_MINIMO_IMAGEN}px`).optional(),
  alto: z.number().int().positive().optional(),
  // Aditivo (KAN-222): sin el campo se conserva la atribucion que ya tenia la
  // misma URL; null la quita.
  atribucion: atribucionImagenSchema.nullable().optional()
});

export const reemplazarImagenesSchema = z.object({
  imagenes: z.array(imagenProductoInputSchema).max(10)
});

export type ReemplazarImagenesDto = z.infer<typeof reemplazarImagenesSchema>;

// POST /productos/publicacion (2026-12-12): despublicar o volver a publicar
// fichas del catalogo maestro, una, varias o las que calzan con una
// seleccion (sin imagen y/o de una categoria, con sus subcategorias).
// Despublicar deja la ficha en estado "archivado" (el mismo de KAN-222): sale
// de la tienda pero se conserva con su historial. El motivo queda en la
// auditoria de cada ficha.
export const MAX_PRODUCTOS_PUBLICACION = 2000;

export const cambiarPublicacionProductosSchema = z
  .object({
    accion: z.enum(["despublicar", "publicar"]),
    motivo: z.string().trim().min(3, "Escribe el motivo (minimo 3 caracteres)").max(300),
    ids: z.array(z.number().int().positive()).min(1).max(500).optional(),
    seleccion: z
      .object({
        sinImagen: z.literal(true).optional(),
        categoriaId: z.number().int().positive().optional()
      })
      .strict()
      .refine((s) => s.sinImagen !== undefined || s.categoriaId !== undefined, "La seleccion necesita sinImagen o categoriaId")
      .optional()
  })
  .refine((v) => (v.ids === undefined) !== (v.seleccion === undefined), "Envia ids o seleccion (solo uno)");

export type CambiarPublicacionProductosDto = z.infer<typeof cambiarPublicacionProductosSchema>;
