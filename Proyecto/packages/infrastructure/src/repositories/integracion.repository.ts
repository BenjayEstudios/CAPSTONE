import { and, asc, count, desc, eq, inArray, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import type {
  DatosVentaPagada,
  EntregaPorEnviar,
  EntregaWebhookDto,
  EventoWebhook,
  NuevaEntregaWebhook,
  NuevoTokenApi,
  RegistroAuditoria,
  ResultadoEntregaWebhook,
  TokenApiAutenticable,
  TokenApiDto,
  TokenApiRepository,
  WebhookConfigurado,
  WebhookProveedorRepository
} from "@cotizapp/domain";
import type { DbClient } from "../db/client.js";
import { auditoriaLog } from "../db/schema/auditoria-log.schema.js";
import { comuna } from "../db/schema/comuna.schema.js";
import { direccion } from "../db/schema/direccion.schema.js";
import { orden } from "../db/schema/orden.schema.js";
import { ordenEnvio } from "../db/schema/orden-envio.schema.js";
import { ordenLinea } from "../db/schema/orden-linea.schema.js";
import { organizacion } from "../db/schema/organizacion.schema.js";
import { producto } from "../db/schema/producto.schema.js";
import { proveedorApiToken } from "../db/schema/proveedor-api-token.schema.js";
import { proveedorWebhook } from "../db/schema/proveedor-webhook.schema.js";
import { proveedorWebhookEntrega } from "../db/schema/proveedor-webhook-entrega.schema.js";
import { puntoRetiro } from "../db/schema/punto-retiro.schema.js";
import { usuario } from "../db/schema/usuario.schema.js";

// API para proveedores (KAN-228): tokens de API y webhook de aviso de venta.

/** ultimo_uso_en se escribe a lo mas una vez por este intervalo, no en cada request. */
const INTERVALO_MARCA_USO_MS = 60_000;

// MySQL REDONDEA los milisegundos al guardar en un datetime sin fraccion: un
// proximo_intento_en "ahora" podia quedar hasta medio segundo en el futuro y
// el envio inmediato no encontraba la entrega lista. Se trunca al segundo.
const alSegundo = (d: Date) => new Date(Math.floor(d.getTime() / 1000) * 1000);

// Filas afectadas de un UPDATE con mysql2 (Drizzle devuelve [ResultSetHeader, ...]).
const afectadas = (r: unknown) => ((r as [{ affectedRows?: number }])[0]?.affectedRows ?? 0);

export class DrizzleTokenApiRepository implements TokenApiRepository {
  constructor(private readonly db: DbClient) {}

  private consulta() {
    return this.db
      .select({
        id: proveedorApiToken.id,
        nombre: proveedorApiToken.nombre,
        prefijo: proveedorApiToken.prefijo,
        creadoEn: proveedorApiToken.creadoEn,
        creadoPor: usuario.nombre,
        ultimoUsoEn: proveedorApiToken.ultimoUsoEn,
        revocadoEn: proveedorApiToken.revocadoEn
      })
      .from(proveedorApiToken)
      .leftJoin(usuario, eq(usuario.id, proveedorApiToken.creadoPor));
  }

  private static aDto(f: Omit<TokenApiDto, "estado">): TokenApiDto {
    return { ...f, estado: f.revocadoEn ? "revocado" : "activo" };
  }

  async crear(t: NuevoTokenApi, auditoria: RegistroAuditoria): Promise<TokenApiDto> {
    const id = await this.db.transaction(async (tx) => {
      const [{ id }] = await tx.insert(proveedorApiToken).values(t).$returningId();
      await tx.insert(auditoriaLog).values({ ...auditoria, entidadId: id });
      return id;
    });
    const [f] = await this.consulta().where(eq(proveedorApiToken.id, id)).limit(1);
    return DrizzleTokenApiRepository.aDto(f!);
  }

  async listar(organizacionId: number): Promise<TokenApiDto[]> {
    const filas = await this.consulta()
      .where(eq(proveedorApiToken.organizacionId, organizacionId))
      .orderBy(desc(proveedorApiToken.creadoEn), desc(proveedorApiToken.id));
    return filas.map(DrizzleTokenApiRepository.aDto);
  }

  async contarActivos(organizacionId: number): Promise<number> {
    const [{ n }] = await this.db
      .select({ n: count() })
      .from(proveedorApiToken)
      .where(and(eq(proveedorApiToken.organizacionId, organizacionId), isNull(proveedorApiToken.revocadoEn)));
    return n;
  }

  async revocar(organizacionId: number, id: number, revocadoPor: number, auditoria: RegistroAuditoria): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const r = await tx
        .update(proveedorApiToken)
        .set({ revocadoEn: new Date(), revocadoPor })
        .where(and(eq(proveedorApiToken.id, id), eq(proveedorApiToken.organizacionId, organizacionId), isNull(proveedorApiToken.revocadoEn)));
      if (afectadas(r) !== 1) return false;
      await tx.insert(auditoriaLog).values(auditoria);
      return true;
    });
  }

  async buscarPorHash(tokenHash: string): Promise<TokenApiAutenticable | null> {
    const [f] = await this.db
      .select({
        id: proveedorApiToken.id,
        organizacionId: proveedorApiToken.organizacionId,
        nombre: proveedorApiToken.nombre,
        prefijo: proveedorApiToken.prefijo,
        creadoPor: proveedorApiToken.creadoPor,
        revocadoEn: proveedorApiToken.revocadoEn,
        tipo: organizacion.tipo,
        estado: organizacion.estado
      })
      .from(proveedorApiToken)
      .innerJoin(organizacion, eq(organizacion.id, proveedorApiToken.organizacionId))
      .where(eq(proveedorApiToken.tokenHash, tokenHash))
      .limit(1);
    if (!f) return null;
    const { tipo, estado, ...t } = f;
    return { ...t, organizacion: { tipo, estado } };
  }

  async marcarUso(id: number): Promise<void> {
    const ahora = new Date();
    await this.db
      .update(proveedorApiToken)
      .set({ ultimoUsoEn: ahora })
      .where(
        and(
          eq(proveedorApiToken.id, id),
          or(isNull(proveedorApiToken.ultimoUsoEn), lt(proveedorApiToken.ultimoUsoEn, new Date(ahora.getTime() - INTERVALO_MARCA_USO_MS)))
        )
      );
  }
}

export class DrizzleWebhookProveedorRepository implements WebhookProveedorRepository {
  constructor(private readonly db: DbClient) {}

  private static aConfigurado(f: typeof proveedorWebhook.$inferSelect): WebhookConfigurado {
    return { organizacionId: f.organizacionId, url: f.url, secreto: f.secreto, activo: f.activo === 1, actualizadoEn: f.actualizadoEn };
  }

  async obtener(organizacionId: number): Promise<WebhookConfigurado | null> {
    const [f] = await this.db.select().from(proveedorWebhook).where(eq(proveedorWebhook.organizacionId, organizacionId)).limit(1);
    return f ? DrizzleWebhookProveedorRepository.aConfigurado(f) : null;
  }

  async guardar(
    organizacionId: number,
    datos: { url: string; secreto: string; activo: boolean },
    usuarioId: number,
    auditoria: RegistroAuditoria
  ): Promise<WebhookConfigurado> {
    await this.db.transaction(async (tx) => {
      const valores = { url: datos.url, secreto: datos.secreto, activo: datos.activo ? 1 : 0, actualizadoPor: usuarioId, actualizadoEn: new Date() };
      await tx
        .insert(proveedorWebhook)
        .values({ organizacionId, ...valores })
        .onDuplicateKeyUpdate({ set: valores });
      const [w] = await tx.select({ id: proveedorWebhook.id }).from(proveedorWebhook).where(eq(proveedorWebhook.organizacionId, organizacionId));
      await tx.insert(auditoriaLog).values({ ...auditoria, entidadId: w!.id });
    });
    return (await this.obtener(organizacionId)) as WebhookConfigurado;
  }

  async activosDe(organizacionIds: number[]): Promise<WebhookConfigurado[]> {
    if (!organizacionIds.length) return [];
    const filas = await this.db
      .select()
      .from(proveedorWebhook)
      .where(and(inArray(proveedorWebhook.organizacionId, organizacionIds), eq(proveedorWebhook.activo, 1)));
    return filas.map(DrizzleWebhookProveedorRepository.aConfigurado);
  }

  // Un envio por proveedor (sin los cancelados), con la comuna de despacho o
  // del punto de retiro y las lineas con el SKU y EAN del producto.
  async datosVentaPagada(ordenId: number): Promise<DatosVentaPagada | null> {
    const [o] = await this.db
      .select({ id: orden.id, codigo: orden.codigo, pagadoEn: orden.pagadoEn, creadaEn: orden.creadaEn, estadoPago: orden.estadoPago })
      .from(orden)
      .where(eq(orden.id, ordenId))
      .limit(1);
    if (!o || o.estadoPago !== "pagado") return null;

    const comunaEntrega = alias(comuna, "comuna_entrega");
    const comunaRetiro = alias(comuna, "comuna_retiro");
    const dirEntrega = alias(direccion, "dir_entrega");
    const dirRetiro = alias(direccion, "dir_retiro");
    const envios = await this.db
      .select({
        envioId: ordenEnvio.id,
        proveedorId: ordenEnvio.proveedorId,
        modalidad: ordenEnvio.modalidad,
        plazoHoras: ordenEnvio.plazoHoras,
        costoDespacho: ordenEnvio.costoDespacho,
        subtotal: ordenEnvio.subtotal,
        comunaEntrega: comunaEntrega.nombre,
        regionEntrega: comunaEntrega.regionNombre,
        comunaRetiro: comunaRetiro.nombre,
        regionRetiro: comunaRetiro.regionNombre
      })
      .from(ordenEnvio)
      .leftJoin(dirEntrega, eq(dirEntrega.id, ordenEnvio.direccionEntregaId))
      .leftJoin(comunaEntrega, eq(comunaEntrega.id, dirEntrega.comunaId))
      .leftJoin(puntoRetiro, eq(puntoRetiro.id, ordenEnvio.puntoRetiroId))
      .leftJoin(dirRetiro, eq(dirRetiro.id, puntoRetiro.direccionId))
      .leftJoin(comunaRetiro, eq(comunaRetiro.id, dirRetiro.comunaId))
      .where(and(eq(ordenEnvio.ordenId, ordenId), ne(ordenEnvio.estado, "cancelado")))
      .orderBy(asc(ordenEnvio.id));
    if (!envios.length) return { ordenId: o.id, folio: o.codigo, pagadaEn: o.pagadoEn ?? o.creadaEn, envios: [] };

    const lineas = await this.db
      .select({
        envioId: ordenLinea.ordenEnvioId,
        productoId: ordenLinea.productoId,
        sku: producto.sku,
        ean: producto.ean,
        producto: ordenLinea.nombreProducto,
        formato: ordenLinea.formato,
        ofertaId: ordenLinea.ofertaId,
        cajas: ordenLinea.cantidad,
        precioPorCaja: ordenLinea.precioUnitario,
        total: ordenLinea.totalLinea
      })
      .from(ordenLinea)
      .innerJoin(producto, eq(producto.id, ordenLinea.productoId))
      .where(inArray(ordenLinea.ordenEnvioId, envios.map((e) => e.envioId)))
      .orderBy(asc(ordenLinea.id));

    return {
      ordenId: o.id,
      folio: o.codigo,
      pagadaEn: o.pagadoEn ?? o.creadaEn,
      envios: envios.map((e) => {
        const despacho = e.modalidad === "despacho";
        return {
          envioId: e.envioId,
          proveedorId: e.proveedorId,
          modalidad: e.modalidad,
          comuna: (despacho ? e.comunaEntrega : e.comunaRetiro) ?? null,
          region: (despacho ? e.regionEntrega : e.regionRetiro) ?? null,
          plazoHoras: e.plazoHoras,
          costoDespacho: e.costoDespacho ?? 0,
          subtotal: e.subtotal,
          lineas: lineas.filter((l) => l.envioId === e.envioId).map(({ envioId: _e, ...l }) => l)
        };
      })
    };
  }

  async encolar(entregas: NuevaEntregaWebhook[]): Promise<number[]> {
    const ids: number[] = [];
    const ahora = alSegundo(new Date());
    for (const e of entregas) {
      // INSERT IGNORE: el unique (organizacion, evento, orden) descarta la venta ya encolada.
      const r = await this.db
        .insert(proveedorWebhookEntrega)
        .ignore()
        .values({ ...e, estado: "pendiente", intentos: 0, proximoIntentoEn: ahora });
      const h = (r as unknown as [{ affectedRows: number; insertId: number }])[0];
      if (h.affectedRows === 1) ids.push(Number(h.insertId));
    }
    return ids;
  }

  async pendientes(ahora: Date, limite: number): Promise<number[]> {
    const filas = await this.db
      .select({ id: proveedorWebhookEntrega.id })
      .from(proveedorWebhookEntrega)
      .where(
        or(
          and(eq(proveedorWebhookEntrega.estado, "pendiente"), lte(proveedorWebhookEntrega.proximoIntentoEn, ahora)),
          // "enviando" abandonada (el proceso murio a mitad): se retoma al vencer su proximo intento.
          and(eq(proveedorWebhookEntrega.estado, "enviando"), lte(proveedorWebhookEntrega.proximoIntentoEn, ahora))
        )
      )
      .orderBy(asc(proveedorWebhookEntrega.proximoIntentoEn), asc(proveedorWebhookEntrega.id))
      .limit(limite);
    return filas.map((f) => f.id);
  }

  async tomar(id: number, ahora: Date, abandonoMs: number): Promise<EntregaPorEnviar | null> {
    // La toma es un UPDATE condicional: solo un proceso ve affectedRows = 1.
    // proximo_intento_en pasa a ahora + abandonoMs: si el proceso muere sin
    // registrar el resultado, la entrega vuelve a estar lista al vencer.
    const r = await this.db
      .update(proveedorWebhookEntrega)
      .set({ estado: "enviando", ultimoIntentoEn: alSegundo(ahora), proximoIntentoEn: alSegundo(new Date(ahora.getTime() + abandonoMs)) })
      .where(
        and(
          eq(proveedorWebhookEntrega.id, id),
          or(eq(proveedorWebhookEntrega.estado, "pendiente"), eq(proveedorWebhookEntrega.estado, "enviando")),
          lte(proveedorWebhookEntrega.proximoIntentoEn, ahora)
        )
      );
    if (afectadas(r) !== 1) return null;
    const [f] = await this.db
      .select({
        id: proveedorWebhookEntrega.id,
        organizacionId: proveedorWebhookEntrega.organizacionId,
        evento: proveedorWebhookEntrega.evento,
        payload: proveedorWebhookEntrega.payload,
        intentos: proveedorWebhookEntrega.intentos,
        url: proveedorWebhook.url,
        secreto: proveedorWebhook.secreto,
        activo: proveedorWebhook.activo
      })
      .from(proveedorWebhookEntrega)
      .leftJoin(proveedorWebhook, eq(proveedorWebhook.organizacionId, proveedorWebhookEntrega.organizacionId))
      .where(eq(proveedorWebhookEntrega.id, id))
      .limit(1);
    if (!f) return null;
    const { url, secreto, activo, ...e } = f;
    return { ...e, evento: e.evento as EventoWebhook, webhook: url && secreto && activo === 1 ? { url, secreto } : null };
  }

  async registrarResultado(id: number, r: ResultadoEntregaWebhook): Promise<void> {
    await this.db
      .update(proveedorWebhookEntrega)
      .set({
        estado: r.estado,
        intentos: r.intentos,
        proximoIntentoEn: r.proximoIntentoEn && alSegundo(r.proximoIntentoEn),
        ultimoCodigoHttp: r.codigoHttp,
        ultimoError: r.error === null ? null : r.error.slice(0, 300),
        entregadaEn: r.entregadaEn
      })
      .where(eq(proveedorWebhookEntrega.id, id));
  }

  async contarPorEstado(): Promise<Partial<Record<"pendiente" | "enviando" | "entregada" | "fallida", number>>> {
    const filas = await this.db
      .select({ estado: proveedorWebhookEntrega.estado, n: count() })
      .from(proveedorWebhookEntrega)
      .groupBy(proveedorWebhookEntrega.estado);
    return Object.fromEntries(filas.map((f) => [f.estado, Number(f.n)]));
  }

  async ultimas(organizacionId: number, limite: number): Promise<EntregaWebhookDto[]> {
    const filas = await this.db
      .select({
        id: proveedorWebhookEntrega.id,
        evento: proveedorWebhookEntrega.evento,
        ordenId: proveedorWebhookEntrega.ordenId,
        estado: proveedorWebhookEntrega.estado,
        intentos: proveedorWebhookEntrega.intentos,
        proximoIntentoEn: proveedorWebhookEntrega.proximoIntentoEn,
        ultimoCodigoHttp: proveedorWebhookEntrega.ultimoCodigoHttp,
        ultimoError: proveedorWebhookEntrega.ultimoError,
        entregadaEn: proveedorWebhookEntrega.entregadaEn,
        creadaEn: proveedorWebhookEntrega.creadaEn
      })
      .from(proveedorWebhookEntrega)
      .where(eq(proveedorWebhookEntrega.organizacionId, organizacionId))
      .orderBy(desc(proveedorWebhookEntrega.creadaEn), desc(proveedorWebhookEntrega.id))
      .limit(limite);
    return filas.map((f) => ({ ...f, evento: f.evento as EventoWebhook, proximoIntentoEn: f.estado === "pendiente" ? f.proximoIntentoEn : null }));
  }
}
