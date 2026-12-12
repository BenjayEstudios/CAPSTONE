import { and, count, desc, eq, inArray, like, or, sql, type SQL } from "drizzle-orm";
import type {
  CambiosProducto,
  FichaPublicacion,
  FiltrosProductos,
  NuevoProducto,
  PaginaProductos,
  Producto,
  ProductoImagen,
  ProductoEstado,
  ProductoListado,
  ProductoRepository,
  PublicacionProductosRepository,
  RegistroAuditoria,
  ResumenOfertas
} from "@cotizapp/domain";
import type { DbClient } from "../db/client.js";
import { auditoriaLog } from "../db/schema/auditoria-log.schema.js";
import { categoria } from "../db/schema/categoria.schema.js";
import { oferta } from "../db/schema/oferta.schema.js";
import { producto } from "../db/schema/producto.schema.js";
import { atribucionFromJson, atribucionToJson, type AtribucionJson } from "./atribucion-imagen.js";
import { terminoFulltextCualquiera } from "./catalogo.repository.js";

type ProductoRow = typeof producto.$inferSelect;

// producto.imagenes (JSON del DBML) usa claves snake_case.
interface ImagenJson {
  url: string;
  texto_alt: string | null;
  orden: number;
  es_principal: boolean;
  subida_por: number | null;
  subida_en: string;
  ancho?: number;
  alto?: number;
  atribucion?: AtribucionJson;
}

function imagenToJson(i: ProductoImagen): ImagenJson {
  const j: ImagenJson = {
    url: i.url,
    texto_alt: i.textoAlt,
    orden: i.orden,
    es_principal: i.esPrincipal,
    subida_por: i.subidaPor,
    subida_en: i.subidaEn
  };
  if (i.ancho !== undefined) j.ancho = i.ancho;
  if (i.alto !== undefined) j.alto = i.alto;
  if (i.atribucion) j.atribucion = atribucionToJson(i.atribucion);
  return j;
}

function imagenFromJson(j: ImagenJson): ProductoImagen {
  const i: ProductoImagen = {
    url: j.url,
    textoAlt: j.texto_alt ?? null,
    orden: j.orden ?? 0,
    esPrincipal: !!j.es_principal,
    subidaPor: j.subida_por ?? null,
    subidaEn: j.subida_en
  };
  if (j.ancho !== undefined) i.ancho = j.ancho;
  if (j.alto !== undefined) i.alto = j.alto;
  const atribucion = atribucionFromJson(j.atribucion);
  if (atribucion) i.atribucion = atribucion;
  return i;
}

function parseImagenes(raw: unknown): ProductoImagen[] {
  const arr = typeof raw === "string" ? JSON.parse(raw) : raw;
  return Array.isArray(arr) ? (arr as ImagenJson[]).map(imagenFromJson) : [];
}

function toEntity(f: ProductoRow): Producto {
  return {
    id: f.id,
    categoriaId: f.categoriaId,
    sku: f.sku,
    ean: f.ean,
    nombre: f.nombre,
    marca: f.marca,
    formato: f.formato,
    contenido: f.contenido === null ? null : Number(f.contenido),
    unidad: f.unidad,
    descripcion: f.descripcion,
    precioReferencia: f.precioReferencia,
    topeSobreReferenciaPct: f.topeSobreReferenciaPct,
    imagenes: parseImagenes(f.imagenes),
    estado: f.estado,
    creadoPor: f.creadoPor,
    creadoEn: f.creadoEn
  };
}

const escaparLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const like_ = (patron: string) => or(like(producto.nombre, patron), like(producto.marca, patron)) as SQL;

// Implementacion Drizzle/MySQL del puerto ProductoRepository.
// Sin ninguna imagen: imagenes NULL o arreglo JSON vacio.
const sinImagenSql = sql`JSON_LENGTH(COALESCE(${producto.imagenes}, JSON_ARRAY())) = 0`;

const columnasPublicacion = {
  id: producto.id,
  nombre: producto.nombre,
  sku: producto.sku,
  categoriaId: producto.categoriaId,
  precioReferencia: producto.precioReferencia,
  topeSobreReferenciaPct: producto.topeSobreReferenciaPct,
  imagenes: producto.imagenes,
  estado: producto.estado
};
const aFichaPublicacion = (f: { imagenes: unknown } & Omit<FichaPublicacion, "imagenes">): FichaPublicacion => ({
  ...f,
  imagenes: parseImagenes(f.imagenes)
});

export class DrizzleProductoRepository implements ProductoRepository, PublicacionProductosRepository {
  constructor(private readonly db: DbClient) {}

  async listar(filtros: FiltrosProductos): Promise<PaginaProductos> {
    const condiciones: SQL[] = [];
    if (filtros.estado) condiciones.push(eq(producto.estado, filtros.estado));
    if (filtros.categoriaIds) {
      // inArray con lista vacia no matchea nada.
      condiciones.push(inArray(producto.categoriaId, filtros.categoriaIds));
    }
    if (filtros.q) {
      const patron = `%${escaparLike(filtros.q)}%`;
      const busqueda = or(like(producto.nombre, patron), like(producto.sku, patron), like(producto.ean, patron));
      if (busqueda) condiciones.push(busqueda);
    }
    if (filtros.sinImagen) condiciones.push(sinImagenSql);
    const where = condiciones.length > 0 ? and(...condiciones) : undefined;

    const [{ total }] = await this.db.select({ total: count() }).from(producto).where(where);

    // "Oferta activa" = oferta.estado = 'publicada'.
    const filas = await this.db
      .select({
        id: producto.id,
        nombre: producto.nombre,
        sku: producto.sku,
        ean: producto.ean,
        categoriaId: producto.categoriaId,
        categoriaNombre: categoria.nombre,
        formato: producto.formato,
        imagenes: producto.imagenes,
        estado: producto.estado,
        proveedores: sql<number>`(select count(distinct ${oferta.proveedorId}) from ${oferta} where ${oferta.productoId} = ${producto.id} and ${oferta.estado} = 'publicada')`,
        precioDesde: sql<number | null>`(select min(${oferta.precioUnitario}) from ${oferta} where ${oferta.productoId} = ${producto.id} and ${oferta.estado} = 'publicada')`
      })
      .from(producto)
      .innerJoin(categoria, eq(producto.categoriaId, categoria.id))
      .where(where)
      .orderBy(desc(producto.id))
      .limit(filtros.tamano)
      .offset((filtros.pagina - 1) * filtros.tamano);

    const items: ProductoListado[] = filas.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      sku: f.sku,
      ean: f.ean,
      categoria: { id: f.categoriaId, nombre: f.categoriaNombre },
      formato: f.formato,
      proveedoresConOfertaActiva: Number(f.proveedores ?? 0),
      precioDesde: f.precioDesde === null || f.precioDesde === undefined ? null : Number(f.precioDesde),
      nImagenes: parseImagenes(f.imagenes).length,
      estado: f.estado
    }));
    return { items, total: Number(total) };
  }

  private async uno(cond: SQL): Promise<Producto | null> {
    const [fila] = await this.db.select().from(producto).where(cond).limit(1);
    return fila ? toEntity(fila) : null;
  }

  async listarTodos(): Promise<Producto[]> {
    const filas = await this.db.select().from(producto).orderBy(producto.id);
    return filas.map(toEntity);
  }
  buscarPorId(id: number) {
    return this.uno(eq(producto.id, id));
  }
  buscarPorSku(sku: string) {
    return this.uno(eq(producto.sku, sku));
  }
  buscarPorEan(ean: string) {
    return this.uno(eq(producto.ean, ean));
  }

  // KAN-236: candidatos para una fila de una lista de precios. Usa el FULLTEXT
  // ix_producto_nombre_fulltext (cualquiera de las palabras, ordenado por
  // relevancia) y la marca exacta como desempate; sin palabras utiles, LIKE.
  async buscarCandidatos(texto: string, limite: number): Promise<Producto[]> {
    const ft = terminoFulltextCualquiera(texto);
    const like = `%${escaparLike(texto.trim().slice(0, 60))}%`;
    const publicado = eq(producto.estado, "publicado");
    if (!ft) {
      const filas = await this.db.select().from(producto).where(and(publicado, like_(like))).orderBy(producto.nombre).limit(limite);
      return filas.map(toEntity);
    }
    const relevancia = sql`MATCH(${producto.nombre}) AGAINST(${ft} IN BOOLEAN MODE)`;
    const filas = await this.db
      .select()
      .from(producto)
      .where(and(publicado, or(sql`${relevancia} > 0`, like_(like))))
      .orderBy(desc(relevancia), producto.id)
      .limit(limite);
    return filas.map(toEntity);
  }

  async resumenOfertas(productoId: number): Promise<ResumenOfertas> {
    const [f] = await this.db
      .select({
        proveedores: sql<number>`count(distinct ${oferta.proveedorId})`,
        precioDesde: sql<number | null>`min(${oferta.precioUnitario})`
      })
      .from(oferta)
      .where(and(eq(oferta.productoId, productoId), eq(oferta.estado, "publicada")));
    return {
      proveedoresConOfertaActiva: Number(f?.proveedores ?? 0),
      precioDesde: f?.precioDesde === null || f?.precioDesde === undefined ? null : Number(f.precioDesde)
    };
  }

  async crear(input: NuevoProducto, auditoria?: (creado: Producto) => RegistroAuditoria): Promise<Producto> {
    const id = await this.db.transaction(async (tx) => {
      const [{ id }] = await tx
      .insert(producto)
      .values({
        categoriaId: input.categoriaId,
        sku: input.sku,
        ean: input.ean ?? null,
        nombre: input.nombre,
        marca: input.marca ?? null,
        formato: input.formato ?? null,
        contenido: input.contenido === undefined || input.contenido === null ? null : String(input.contenido),
        unidad: input.unidad,
        descripcion: input.descripcion ?? null,
        precioReferencia: input.precioReferencia ?? null,
        topeSobreReferenciaPct: input.topeSobreReferenciaPct ?? null,
        imagenes: [],
        estado: input.estado,
        creadoPor: input.creadoPor
      })
      .$returningId();
      if (auditoria) {
        const [fila] = await tx.select().from(producto).where(eq(producto.id, id)).limit(1);
        await tx.insert(auditoriaLog).values(auditoria(toEntity(fila)));
      }
      return id;
    });
    const creado = await this.buscarPorId(id);
    if (!creado) throw new Error("Producto recien creado no encontrado");
    return creado;
  }

  async actualizar(id: number, cambios: CambiosProducto, auditoria?: RegistroAuditoria): Promise<Producto> {
    const { imagenes, contenido, ...resto } = cambios;
    const set: Partial<typeof producto.$inferInsert> = { ...resto };
    if (contenido !== undefined) set.contenido = contenido === null ? null : String(contenido);
    if (imagenes !== undefined) set.imagenes = imagenes.map(imagenToJson);
    await this.db.transaction(async (tx) => {
      await tx.update(producto).set(set).where(eq(producto.id, id));
      if (auditoria) await tx.insert(auditoriaLog).values(auditoria);
    });
    const actualizado = await this.buscarPorId(id);
    if (!actualizado) throw new Error("Producto actualizado no encontrado");
    return actualizado;
  }

  async fichasPorIds(ids: number[]): Promise<FichaPublicacion[]> {
    if (ids.length === 0) return [];
    const filas = await this.db.select(columnasPublicacion).from(producto).where(inArray(producto.id, ids));
    return filas.map(aFichaPublicacion);
  }

  async fichasPorSeleccion(
    f: { estado: ProductoEstado; sinImagen?: boolean; categoriaIds?: number[] },
    limite: number
  ): Promise<FichaPublicacion[]> {
    const cond: SQL[] = [eq(producto.estado, f.estado)];
    if (f.sinImagen) cond.push(sinImagenSql);
    if (f.categoriaIds) cond.push(inArray(producto.categoriaId, f.categoriaIds));
    const filas = await this.db
      .select(columnasPublicacion)
      .from(producto)
      .where(and(...cond))
      .orderBy(producto.id)
      .limit(limite);
    return filas.map(aFichaPublicacion);
  }

  async cambiarEstado(
    ids: number[],
    desde: ProductoEstado[],
    hacia: ProductoEstado,
    auditoria: (id: number) => RegistroAuditoria
  ): Promise<number[]> {
    if (ids.length === 0) return [];
    return this.db.transaction(async (tx) => {
      // FOR UPDATE: lo que otra sesion cambie entre la lectura y el UPDATE no se pisa.
      const vigentes = await tx
        .select({ id: producto.id })
        .from(producto)
        .where(and(inArray(producto.id, ids), inArray(producto.estado, desde)))
        .for("update");
      const cambiar = vigentes.map((v) => v.id);
      if (cambiar.length === 0) return [];
      await tx.update(producto).set({ estado: hacia }).where(inArray(producto.id, cambiar));
      await tx.insert(auditoriaLog).values(cambiar.map(auditoria));
      return cambiar;
    });
  }
}
