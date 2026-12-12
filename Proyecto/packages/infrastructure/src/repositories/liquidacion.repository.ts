import { and, asc, count, desc, eq, gte, inArray, isNull, lt, sql, type SQL } from "drizzle-orm";
import { rol } from "../db/schema/rol.schema.js";
import { usuario } from "../db/schema/usuario.schema.js";
import { liquidacionSolicitud } from "../db/schema/liquidacion-solicitud.schema.js";
import type {
  CalculoLiquidacion,
  CalculoSolicitudAnticipo,
  FiltrosSolicitudesAnticipo,
  ResultadoAprobarSolicitud,
  ResultadoCerrarSolicitud,
  ResultadoCrearSolicitud,
  SolicitudAnticipo,
  CorridaLiquidacion,
  FilaNominaPago,
  LiquidacionTipo,
  NuevaCorrida,
  EnvioLiquidado,
  EnvioPendiente,
  EstadoEnvioProveedor,
  FiltrosLiquidaciones,
  Liquidacion,
  LiquidacionConProveedor,
  LiquidacionRepository,
  OrdenEnvio,
  RangoLiquidacion,
  ResultadoPago
} from "@cotizapp/domain";
import type { DbClient } from "../db/client.js";
import { auditoriaLog } from "../db/schema/auditoria-log.schema.js";
import { liquidacion } from "../db/schema/liquidacion.schema.js";
import { liquidacionCorrida } from "../db/schema/liquidacion-corrida.schema.js";
import { orden } from "../db/schema/orden.schema.js";
import { ordenEnvio } from "../db/schema/orden-envio.schema.js";
import { organizacion } from "../db/schema/organizacion.schema.js";

type Tx = Parameters<Parameters<DbClient["transaction"]>[0]>[0];
type Conexion = DbClient | Tx;

const toLiquidacion = (f: typeof liquidacion.$inferSelect): Liquidacion => ({ ...f });
const toSolicitud = (f: typeof liquidacionSolicitud.$inferSelect, proveedorNombre: string): SolicitudAnticipo => ({
  ...f,
  proveedorNombre,
  envios: (f.envios ?? []).map((e) => ({ ...e, entregadoEn: new Date(e.entregadoEn) }))
});
// No se toca la fecha de cierre de la entrega al reservarla, liberarla o liquidarla.
const conservarFecha = { actualizadoEn: sql`${ordenEnvio.actualizadoEn}` };
const toCorrida = (f: typeof liquidacionCorrida.$inferSelect): CorridaLiquidacion => ({ ...f });

export class DrizzleLiquidacionRepository implements LiquidacionRepository {
  constructor(private readonly db: DbClient) {}

  // Entregado, sin liquidar y sin reservar por una solicitud de anticipo pendiente (2026-12-12).
  private pendientes(rango: RangoLiquidacion): SQL[] {
    return [
      eq(ordenEnvio.estado, "entregado"),
      isNull(ordenEnvio.liquidacionId),
      isNull(ordenEnvio.solicitudAnticipoId),
      gte(ordenEnvio.actualizadoEn, rango.desde),
      lt(ordenEnvio.actualizadoEn, rango.hasta)
    ];
  }

  /** Inserta la liquidacion, liquida cada envio (conservando su fecha) y audita. Dentro de una transaccion. */
  private async insertarLiquidacion(
    tx: Tx,
    d: { proveedorId: number; periodoDesde: string; periodoHasta: string; tipo: LiquidacionTipo; actorId: number | null; c: CalculoLiquidacion; solicitudId?: number }
  ): Promise<Liquidacion> {
    const { c } = d;
    const [res] = await tx.insert(liquidacion).values({
      proveedorId: d.proveedorId,
      periodoDesde: d.periodoDesde,
      periodoHasta: d.periodoHasta,
      montoBruto: c.montoBruto,
      comision: c.comision,
      montoNeto: c.montoNeto,
      estado: "pendiente",
      tipo: d.tipo,
      comisionAnticipo: c.comisionAnticipo ?? 0
    });
    const id = Number(res.insertId);
    for (const e of c.envios) {
      await tx
        .update(ordenEnvio)
        .set({ liquidacionId: id, montoBrutoLiquidado: e.montoBruto, comisionLiquidada: e.comision, montoNetoLiquidado: e.montoNeto, ...conservarFecha })
        .where(and(eq(ordenEnvio.id, e.envioId), isNull(ordenEnvio.liquidacionId)));
    }
    const [fila] = await tx.select().from(liquidacion).where(eq(liquidacion.id, id));
    await tx.insert(auditoriaLog).values({
      usuarioId: d.actorId,
      entidad: "liquidacion",
      entidadId: id,
      accion: "crear",
      datosAntes: null,
      datosDespues: {
        proveedorId: d.proveedorId,
        periodoDesde: d.periodoDesde,
        periodoHasta: d.periodoHasta,
        montoBruto: c.montoBruto,
        comision: c.comision,
        comisionAnticipo: c.comisionAnticipo ?? 0,
        montoNeto: c.montoNeto,
        tipo: d.tipo,
        envios: c.envios.map((e) => e.envioId),
        origen: d.actorId === null ? "job" : d.tipo === "anticipada" ? "proveedor" : "manual",
        ...(d.solicitudId ? { solicitudId: d.solicitudId } : {})
      }
    });
    return toLiquidacion(fila!);
  }

  async proveedoresConPendientes(rango: RangoLiquidacion) {
    const filas = await this.db.selectDistinct({ id: ordenEnvio.proveedorId }).from(ordenEnvio).where(and(...this.pendientes(rango))).orderBy(ordenEnvio.proveedorId);
    return filas.map((f) => f.id);
  }

  async liquidarProveedor(
    proveedorId: number,
    rango: RangoLiquidacion,
    calcular: (envios: OrdenEnvio[]) => CalculoLiquidacion,
    actorId: number | null,
    opciones: { tipo?: LiquidacionTipo; envioIds?: number[] } = {}
  ) {
    const tipo = opciones.tipo ?? "semanal";
    // Deposito anticipado con seleccion: solo esos envios (una lista vacia no liquida nada).
    if (opciones.envioIds && opciones.envioIds.length === 0) return null;
    const seleccion = opciones.envioIds ? [inArray(ordenEnvio.id, opciones.envioIds)] : [];
    return this.db.transaction(async (tx) => {
      const envios = await tx
        .select()
        .from(ordenEnvio)
        .where(and(eq(ordenEnvio.proveedorId, proveedorId), ...this.pendientes(rango), ...seleccion))
        .orderBy(ordenEnvio.id)
        .for("update");
      if (envios.length === 0) return null;
      const c = calcular(envios);
      return this.insertarLiquidacion(tx, { proveedorId, periodoDesde: rango.periodoDesde, periodoHasta: rango.periodoHasta, tipo, actorId, c });
    });
  }

  async listar(f: FiltrosLiquidaciones) {
    const w: SQL[] = [];
    if (f.proveedorId !== undefined) w.push(eq(liquidacion.proveedorId, f.proveedorId));
    if (f.estado) w.push(eq(liquidacion.estado, f.estado));
    if (f.tipo) w.push(eq(liquidacion.tipo, f.tipo));
    if (f.desde) w.push(gte(liquidacion.periodoDesde, f.desde));
    if (f.hasta) w.push(sql`${liquidacion.periodoHasta} <= ${f.hasta}`);
    const where = w.length ? and(...w) : undefined;
    const [{ total }] = await this.db.select({ total: count() }).from(liquidacion).where(where);
    const filas = await this.db
      .select({ l: liquidacion, proveedorNombre: organizacion.razonSocial })
      .from(liquidacion)
      .innerJoin(organizacion, eq(organizacion.id, liquidacion.proveedorId))
      .where(where)
      .orderBy(desc(liquidacion.periodoDesde), desc(liquidacion.id))
      .limit(f.tamano)
      .offset((f.pagina - 1) * f.tamano);
    const items: LiquidacionConProveedor[] = filas.map((r) => ({ ...toLiquidacion(r.l), proveedorNombre: r.proveedorNombre }));
    return { items, total: Number(total) };
  }

  async buscarPorId(id: number) {
    const [r] = await this.db
      .select({ l: liquidacion, proveedorNombre: organizacion.razonSocial })
      .from(liquidacion)
      .innerJoin(organizacion, eq(organizacion.id, liquidacion.proveedorId))
      .where(eq(liquidacion.id, id));
    if (!r) return null;
    const filas = await this.db
      .select({ e: ordenEnvio, ordenCodigo: orden.codigo })
      .from(ordenEnvio)
      .innerJoin(orden, eq(orden.id, ordenEnvio.ordenId))
      .where(eq(ordenEnvio.liquidacionId, id))
      .orderBy(ordenEnvio.id);
    const envios: EnvioLiquidado[] = filas.map((x) => ({
      envioId: x.e.id,
      ordenId: x.e.ordenId,
      ordenCodigo: x.ordenCodigo,
      entregadoEn: x.e.actualizadoEn,
      montoBruto: x.e.montoBrutoLiquidado ?? 0,
      comision: x.e.comisionLiquidada ?? 0,
      montoNeto: x.e.montoNetoLiquidado ?? 0
    }));
    return { liquidacion: { ...toLiquidacion(r.l), proveedorNombre: r.proveedorNombre }, envios };
  }

  async enviosPendientes(proveedorId: number): Promise<EnvioPendiente[]> {
    const filas = await this.db
      .select({ e: ordenEnvio, ordenCodigo: orden.codigo, cliente: organizacion.razonSocial })
      .from(ordenEnvio)
      .innerJoin(orden, eq(orden.id, ordenEnvio.ordenId))
      .innerJoin(organizacion, eq(organizacion.id, orden.organizacionId))
      .where(and(eq(ordenEnvio.proveedorId, proveedorId), ...this.elegibles()))
      .orderBy(asc(ordenEnvio.actualizadoEn), asc(ordenEnvio.id));
    return filas.map((f) => ({ ...f.e, ordenCodigo: f.ordenCodigo, cliente: f.cliente }));
  }

  // Elegible para un anticipo: entregado, sin liquidar y sin reservar.
  private elegibles(): SQL[] {
    return [eq(ordenEnvio.estado, "entregado"), isNull(ordenEnvio.liquidacionId), isNull(ordenEnvio.solicitudAnticipoId)];
  }

  async estadoEnvios(proveedorId: number, ids: number[]): Promise<EstadoEnvioProveedor[]> {
    if (!ids.length) return [];
    return this.db
      .select({ id: ordenEnvio.id, estado: ordenEnvio.estado, liquidacionId: ordenEnvio.liquidacionId, solicitudAnticipoId: ordenEnvio.solicitudAnticipoId })
      .from(ordenEnvio)
      .where(and(eq(ordenEnvio.proveedorId, proveedorId), inArray(ordenEnvio.id, ids)));
  }

  async anticipoAbierto(proveedorId: number) {
    const [f] = await this.db
      .select()
      .from(liquidacion)
      .where(and(eq(liquidacion.proveedorId, proveedorId), eq(liquidacion.tipo, "anticipada"), eq(liquidacion.estado, "pendiente")))
      .orderBy(desc(liquidacion.id))
      .limit(1);
    return f ? toLiquidacion(f) : null;
  }

  async crearCorrida(d: NuevaCorrida) {
    return this.db.transaction(async (tx) => {
      const ids = [...new Set(d.liquidacionIds)];
      const filas = ids.length ? await tx.select().from(liquidacion).where(inArray(liquidacion.id, ids)).for("update") : [];
      const [res] = await tx.insert(liquidacionCorrida).values({
        tipo: d.tipo,
        origen: d.origen,
        periodoDesde: d.periodoDesde,
        periodoHasta: d.periodoHasta,
        cantidad: filas.length,
        montoNeto: filas.reduce((a, l) => a + l.montoNeto, 0),
        creadaPor: d.creadaPor
      });
      const id = Number(res.insertId);
      if (ids.length) await tx.update(liquidacion).set({ corridaId: id }).where(inArray(liquidacion.id, ids));
      const [fila] = await tx.select().from(liquidacionCorrida).where(eq(liquidacionCorrida.id, id));
      return toCorrida(fila!);
    });
  }

  async registrarCorreoCorrida(id: number, envio: { enviadoA: string | null; enviadoEn: Date | null; error: string | null }) {
    await this.db
      .update(liquidacionCorrida)
      .set({
        correoEnviadoA: envio.enviadoA?.slice(0, 400) ?? null,
        correoEnviadoEn: envio.enviadoEn,
        correoError: envio.error?.slice(0, 300) ?? null
      })
      .where(eq(liquidacionCorrida.id, id));
  }

  async listarCorridas(f: { pagina: number; tamano: number }) {
    const [{ total }] = await this.db.select({ total: count() }).from(liquidacionCorrida);
    const filas = await this.db
      .select()
      .from(liquidacionCorrida)
      .orderBy(desc(liquidacionCorrida.creadaEn), desc(liquidacionCorrida.id))
      .limit(f.tamano)
      .offset((f.pagina - 1) * f.tamano);
    return { items: filas.map(toCorrida), total: Number(total) };
  }

  async buscarCorrida(id: number) {
    const [f] = await this.db.select().from(liquidacionCorrida).where(eq(liquidacionCorrida.id, id));
    return f ? toCorrida(f) : null;
  }

  async filasNomina(corridaId: number): Promise<FilaNominaPago[]> {
    const filas = await this.db
      .select({ l: liquidacion, o: organizacion })
      .from(liquidacion)
      .innerJoin(organizacion, eq(organizacion.id, liquidacion.proveedorId))
      .where(eq(liquidacion.corridaId, corridaId))
      .orderBy(asc(liquidacion.id));
    return filas.map(({ l, o }) => ({
      liquidacionId: l.id,
      proveedorId: l.proveedorId,
      rut: o.rut,
      razonSocial: o.razonSocial,
      emailContacto: o.emailContacto,
      banco: o.banco,
      tipoCuenta: o.tipoCuentaBancaria ?? null,
      numeroCuenta: o.cuentaBancaria,
      montoNeto: l.montoNeto,
      comisionAnticipo: l.comisionAnticipo,
      periodoDesde: l.periodoDesde,
      periodoHasta: l.periodoHasta,
      tipo: l.tipo
    }));
  }

  // ---- Solicitudes de deposito anticipado (2026-12-12) ----

  private async leerSolicitud(db: Conexion, id: number, bloquear = false): Promise<SolicitudAnticipo | null> {
    const q = db
      .select({ s: liquidacionSolicitud, proveedorNombre: organizacion.razonSocial })
      .from(liquidacionSolicitud)
      .innerJoin(organizacion, eq(organizacion.id, liquidacionSolicitud.proveedorId))
      .where(eq(liquidacionSolicitud.id, id));
    const [f] = bloquear ? await q.for("update") : await q;
    return f ? toSolicitud(f.s, f.proveedorNombre) : null;
  }

  async crearSolicitud(
    proveedorId: number,
    envioIds: number[] | null,
    calcular: (envios: EnvioPendiente[]) => CalculoSolicitudAnticipo,
    actorId: number
  ): Promise<ResultadoCrearSolicitud> {
    if (envioIds && envioIds.length === 0) return { resultado: "sin_envios" };
    return this.db.transaction(async (tx) => {
      // Serializa las solicitudes del mismo proveedor (una pendiente a la vez).
      await tx.select({ id: organizacion.id }).from(organizacion).where(eq(organizacion.id, proveedorId)).for("update");
      const [abierta] = await tx
        .select({ id: liquidacionSolicitud.id })
        .from(liquidacionSolicitud)
        .where(and(eq(liquidacionSolicitud.proveedorId, proveedorId), eq(liquidacionSolicitud.estado, "pendiente")))
        .limit(1);
      if (abierta) return { resultado: "pendiente_existente", solicitud: (await this.leerSolicitud(tx, abierta.id))! } as const;
      // Bloquea solo las entregas (no la orden ni el comprador); folio y cliente se leen aparte.
      const bloqueados = await tx
        .select()
        .from(ordenEnvio)
        .where(and(eq(ordenEnvio.proveedorId, proveedorId), ...this.elegibles(), ...(envioIds ? [inArray(ordenEnvio.id, envioIds)] : [])))
        .orderBy(asc(ordenEnvio.actualizadoEn), asc(ordenEnvio.id))
        .for("update");
      const datos = bloqueados.length
        ? await tx
            .select({ id: orden.id, codigo: orden.codigo, cliente: organizacion.razonSocial })
            .from(orden)
            .innerJoin(organizacion, eq(organizacion.id, orden.organizacionId))
            .where(inArray(orden.id, [...new Set(bloqueados.map((e) => e.ordenId))]))
        : [];
      const porOrden = new Map(datos.map((d) => [d.id, d]));
      const envios: EnvioPendiente[] = bloqueados.map((e) => ({ ...e, ordenCodigo: porOrden.get(e.ordenId)?.codigo ?? "", cliente: porOrden.get(e.ordenId)?.cliente ?? "" }));
      if (envioIds) {
        const ids = new Set(envios.map((e) => e.id));
        const faltan = envioIds.filter((id) => !ids.has(id));
        if (faltan.length) return { resultado: "no_elegibles", envioIds: faltan } as const;
      }
      if (!envios.length) return { resultado: "sin_envios" } as const;
      const c = calcular(envios);
      const [res] = await tx.insert(liquidacionSolicitud).values({
        proveedorId,
        estado: "pendiente",
        cantidadEnvios: envios.length,
        montoBruto: c.montoBruto,
        comision: c.comision,
        comisionAnticipo: c.comisionAnticipo,
        montoNeto: c.montoNeto,
        envios: c.envios.map((e) => ({ ...e, entregadoEn: e.entregadoEn.toISOString() })),
        solicitadaPor: actorId
      });
      const id = Number(res.insertId);
      await tx
        .update(ordenEnvio)
        .set({ solicitudAnticipoId: id, ...conservarFecha })
        .where(inArray(ordenEnvio.id, envios.map((e) => e.id)));
      await tx.insert(auditoriaLog).values({
        usuarioId: actorId,
        entidad: "liquidacion_solicitud",
        entidadId: id,
        accion: "crear",
        datosAntes: null,
        datosDespues: { proveedorId, estado: "pendiente", envios: envios.map((e) => e.id), montoBruto: c.montoBruto, comision: c.comision, comisionAnticipo: c.comisionAnticipo, montoNeto: c.montoNeto }
      });
      return { resultado: "ok", solicitud: (await this.leerSolicitud(tx, id))! } as const;
    });
  }

  async aprobarSolicitud(
    id: number,
    calcular: (envios: OrdenEnvio[]) => CalculoLiquidacion & { periodoDesde: string; periodoHasta: string },
    actorId: number
  ): Promise<ResultadoAprobarSolicitud> {
    return this.db.transaction(async (tx) => {
      const s = await this.leerSolicitud(tx, id, true);
      if (!s) return { resultado: "no_existe" } as const;
      if (s.estado !== "pendiente") return { resultado: "no_pendiente", solicitud: s } as const;
      const envios = await tx
        .select()
        .from(ordenEnvio)
        .where(and(eq(ordenEnvio.solicitudAnticipoId, id), eq(ordenEnvio.estado, "entregado"), isNull(ordenEnvio.liquidacionId)))
        .orderBy(ordenEnvio.id)
        .for("update");
      const ids = new Set(envios.map((e) => e.id));
      const perdidos = s.envios.map((e) => e.envioId).filter((x) => !ids.has(x));
      if (perdidos.length) return { resultado: "envios_perdidos", envioIds: perdidos } as const;
      const c = calcular(envios);
      const l = await this.insertarLiquidacion(tx, {
        proveedorId: s.proveedorId,
        periodoDesde: c.periodoDesde,
        periodoHasta: c.periodoHasta,
        tipo: "anticipada",
        actorId,
        c,
        solicitudId: id
      });
      const ahora = new Date();
      await tx
        .update(liquidacionSolicitud)
        // Los montos quedan los liquidados (pueden diferir de la foto si el admin aprobo un monto nuevo).
        .set({
          estado: "aprobada",
          resueltaPor: actorId,
          resueltaEn: ahora,
          liquidacionId: l.id,
          montoBruto: l.montoBruto,
          comision: l.comision,
          comisionAnticipo: l.comisionAnticipo,
          montoNeto: l.montoNeto
        })
        .where(eq(liquidacionSolicitud.id, id));
      await tx.insert(auditoriaLog).values({
        usuarioId: actorId,
        entidad: "liquidacion_solicitud",
        entidadId: id,
        accion: "aprobar",
        datosAntes: { estado: "pendiente", montoNeto: s.montoNeto },
        datosDespues: { estado: "aprobada", liquidacionId: l.id, montoNeto: l.montoNeto, comisionAnticipo: l.comisionAnticipo }
      });
      return { resultado: "ok", solicitud: (await this.leerSolicitud(tx, id))!, liquidacion: l } as const;
    });
  }

  async cerrarSolicitud(
    id: number,
    cierre: { estado: "rechazada" | "cancelada"; actorId: number; motivo?: string; proveedorId?: number }
  ): Promise<ResultadoCerrarSolicitud> {
    return this.db.transaction(async (tx) => {
      const s = await this.leerSolicitud(tx, id, true);
      if (!s || (cierre.proveedorId !== undefined && s.proveedorId !== cierre.proveedorId)) return { resultado: "no_existe" } as const;
      if (s.estado !== "pendiente") return { resultado: "no_pendiente", solicitud: s } as const;
      await tx
        .update(liquidacionSolicitud)
        .set({ estado: cierre.estado, resueltaPor: cierre.actorId, resueltaEn: new Date(), motivoRechazo: cierre.motivo?.slice(0, 300) ?? null })
        .where(eq(liquidacionSolicitud.id, id));
      // Libera las entregas: vuelven a la liquidacion semanal (o a otra solicitud).
      await tx.update(ordenEnvio).set({ solicitudAnticipoId: null, ...conservarFecha }).where(eq(ordenEnvio.solicitudAnticipoId, id));
      await tx.insert(auditoriaLog).values({
        usuarioId: cierre.actorId,
        entidad: "liquidacion_solicitud",
        entidadId: id,
        accion: "editar",
        datosAntes: { estado: "pendiente" },
        datosDespues: { estado: cierre.estado, ...(cierre.motivo ? { motivo: cierre.motivo } : {}), envios: s.envios.map((e) => e.envioId) }
      });
      return { resultado: "ok", solicitud: (await this.leerSolicitud(tx, id))! } as const;
    });
  }

  async buscarSolicitud(id: number) {
    return this.leerSolicitud(this.db, id);
  }

  async listarSolicitudes(f: FiltrosSolicitudesAnticipo) {
    const w: SQL[] = [];
    if (f.estado) w.push(eq(liquidacionSolicitud.estado, f.estado));
    if (f.proveedorId !== undefined) w.push(eq(liquidacionSolicitud.proveedorId, f.proveedorId));
    if (f.desde) w.push(gte(liquidacionSolicitud.solicitadaEn, f.desde));
    if (f.hasta) w.push(lt(liquidacionSolicitud.solicitadaEn, f.hasta));
    const where = w.length ? and(...w) : undefined;
    const [{ total }] = await this.db.select({ total: count() }).from(liquidacionSolicitud).where(where);
    const filas = await this.db
      .select({ s: liquidacionSolicitud, proveedorNombre: organizacion.razonSocial })
      .from(liquidacionSolicitud)
      .innerJoin(organizacion, eq(organizacion.id, liquidacionSolicitud.proveedorId))
      .where(where)
      .orderBy(desc(liquidacionSolicitud.solicitadaEn), desc(liquidacionSolicitud.id))
      .limit(f.tamano)
      .offset((f.pagina - 1) * f.tamano);
    return { items: filas.map((r) => toSolicitud(r.s, r.proveedorNombre)), total: Number(total) };
  }

  async solicitudesDelProveedor(proveedorId: number, limite: number) {
    return (await this.listarSolicitudes({ proveedorId, pagina: 1, tamano: limite })).items;
  }

  async contactoProveedor(proveedorId: number) {
    const [o] = await this.db
      .select({ razonSocial: organizacion.razonSocial, nombreFantasia: organizacion.nombreFantasia, email: organizacion.emailContacto })
      .from(organizacion)
      .where(eq(organizacion.id, proveedorId));
    return o ? { nombre: o.nombreFantasia || o.razonSocial, email: o.email } : null;
  }

  async correosAprobadores() {
    const filas = await this.db
      .select({ email: usuario.email })
      .from(usuario)
      .innerJoin(organizacion, eq(organizacion.id, usuario.organizacionId))
      .innerJoin(rol, eq(rol.id, usuario.rolId))
      .where(
        and(
          eq(usuario.estado, "activo"),
          eq(organizacion.tipo, "interna"),
          sql`JSON_UNQUOTE(JSON_EXTRACT(${rol.permisos}, '$.liquidar_proveedor')) = 'total'`
        )
      )
      .orderBy(usuario.id);
    return [...new Set(filas.map((f) => f.email))];
  }

  async marcarPagada(id: number, pagadaEn: Date, actorId: number): Promise<ResultadoPago> {
    return this.db.transaction(async (tx) => {
      const [antes] = await tx.select().from(liquidacion).where(eq(liquidacion.id, id)).for("update");
      if (!antes) return { resultado: "no_existe" } as const;
      if (antes.estado === "pagada") return { resultado: "ya_pagada" } as const;
      await tx.update(liquidacion).set({ estado: "pagada", pagadaEn }).where(eq(liquidacion.id, id));
      const [despues] = await tx.select().from(liquidacion).where(eq(liquidacion.id, id));
      await tx.insert(auditoriaLog).values({
        usuarioId: actorId,
        entidad: "liquidacion",
        entidadId: id,
        accion: "editar",
        datosAntes: { estado: "pendiente", pagadaEn: null },
        datosDespues: { estado: "pagada", pagadaEn: pagadaEn.toISOString() }
      });
      return { resultado: "ok", liquidacion: toLiquidacion(despues!) } as const;
    });
  }
}
