import { and, asc, count, countDistinct, desc, eq, inArray, isNull, like, ne, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import type {
  AlcanceOrdenes,
  ClienteDeProveedor,
  FiltrosOrdenes,
  FiltrosVentas,
  OrdenEnvioEstado,
  VentaProveedor,
  Orden,
  OrdenCompleta,
  OrdenEnvio,
  OrdenLinea,
  OrdenRepository,
  EnvioConLineas,
  ContextoCambioEnvio,
  PlanCambioEnvio,
  ContextoAnulacion,
  PlanAnulacion,
  FacetasVentas,
  ResumenVentasProveedor,
  ExtrasVentaProveedor,
  RegistroAuditoria,
  ResultadoPagoOrden
} from "@cotizapp/domain";
import { pasarelaDeOrden } from "@cotizapp/domain";
import type { DbClient } from "../db/client.js";
import { marcarConversionesDeOrden } from "./conversiones.js";
import { auditoriaLog } from "../db/schema/auditoria-log.schema.js";
import { calificacion } from "../db/schema/calificacion.schema.js";
import { comuna } from "../db/schema/comuna.schema.js";
import { direccion } from "../db/schema/direccion.schema.js";
import { documentoTributario } from "../db/schema/documento-tributario.schema.js";
import { liquidacion } from "../db/schema/liquidacion.schema.js";
import { orden } from "../db/schema/orden.schema.js";
import { ordenEnvio } from "../db/schema/orden-envio.schema.js";
import { ordenLinea } from "../db/schema/orden-linea.schema.js";
import { organizacion } from "../db/schema/organizacion.schema.js";
import { puntoRetiro } from "../db/schema/punto-retiro.schema.js";
import { usuario } from "../db/schema/usuario.schema.js";

type Lector = Pick<DbClient, "select">;

const toOrden = (f: typeof orden.$inferSelect): Orden => ({ ...f, requiereFactura: f.requiereFactura === 1 });
const toEnvio = (f: typeof ordenEnvio.$inferSelect): OrdenEnvio => ({ ...f });
const toLinea = (f: typeof ordenLinea.$inferSelect): OrdenLinea => ({ ...f });

export class DrizzleOrdenRepository implements OrdenRepository {
  constructor(private readonly db: DbClient) {}

  private async completar(db: Lector, ordenes: Array<typeof orden.$inferSelect>, alcance: AlcanceOrdenes, conLineas: boolean) {
    if (ordenes.length === 0) return [] as OrdenCompleta[];
    const ids = ordenes.map((o) => o.id);
    const filtroEnvio = [inArray(ordenEnvio.ordenId, ids)];
    if (alcance.tipo === "proveedor") filtroEnvio.push(eq(ordenEnvio.proveedorId, alcance.proveedorId));
    // Nombre visible del proveedor: el de fantasia, o la razon social si no
    // tiene (igual que el catalogo).
    const envios = await db
      .select({ e: ordenEnvio, proveedorNombre: sql<string>`COALESCE(${organizacion.nombreFantasia}, ${organizacion.razonSocial})` })
      .from(ordenEnvio)
      .innerJoin(organizacion, eq(organizacion.id, ordenEnvio.proveedorId))
      .where(and(...filtroEnvio))
      .orderBy(ordenEnvio.id);
    const lineas = conLineas && envios.length
      ? await db.select().from(ordenLinea).where(inArray(ordenLinea.ordenEnvioId, envios.map((x) => x.e.id))).orderBy(ordenLinea.id)
      : [];
    // Puntos de retiro de los envios con retiro (solo en el detalle, KAN-96).
    const puntoIds = conLineas ? [...new Set(envios.map((x) => x.e.puntoRetiroId).filter((x): x is number => x !== null))] : [];
    const puntos = puntoIds.length
      ? await db
          .select({ id: puntoRetiro.id, nombre: puntoRetiro.nombre, horario: puntoRetiro.horario, calle: direccion.calle, numero: direccion.numero, complemento: direccion.complemento, comuna: comuna.nombre })
          .from(puntoRetiro)
          .innerJoin(direccion, eq(direccion.id, puntoRetiro.direccionId))
          .innerJoin(comuna, eq(comuna.id, direccion.comunaId))
          .where(inArray(puntoRetiro.id, puntoIds))
      : [];
    const puntoDe = (id: number | null) => {
      const p = puntos.find((x) => x.id === id);
      if (!p) return null;
      const direccionTexto = [[p.calle, p.numero].filter(Boolean).join(" "), p.complemento, p.comuna].filter(Boolean).join(", ");
      return { id: p.id, nombre: p.nombre, horario: p.horario, direccion: direccionTexto };
    };
    // Calificaciones de los envios (solo en el detalle, KAN-99).
    const calificaciones = conLineas && envios.length
      ? await db
          .select({ ordenEnvioId: calificacion.ordenEnvioId, puntaje: calificacion.puntaje, comentario: calificacion.comentario, creadaEn: calificacion.creadaEn })
          .from(calificacion)
          .where(inArray(calificacion.ordenEnvioId, envios.map((x) => x.e.id)))
      : [];
    // Envios creados en el courier (KAN-215): se guardan en auditoria_log
    // (operacion crear_envio_courier, ver DrizzleDespachoRepository). Solo en el detalle.
    const enviosCourier = conLineas && envios.length
      ? await db
          .select({ entidadId: auditoriaLog.entidadId, datos: auditoriaLog.datosDespues })
          .from(auditoriaLog)
          .where(and(eq(auditoriaLog.entidad, "orden_envio"), eq(auditoriaLog.accion, "editar"), inArray(auditoriaLog.entidadId, envios.map((x) => x.e.id))))
          .orderBy(desc(auditoriaLog.id))
      : [];
    const courierDe = (envioId: number) => {
      for (const a of enviosCourier) {
        const d = (a.datos ?? {}) as { operacion?: unknown; courier?: unknown; codigoSeguimiento?: unknown };
        if (Number(a.entidadId) === envioId && d.operacion === "crear_envio_courier" && typeof d.codigoSeguimiento === "string") {
          return { courier: typeof d.courier === "string" ? d.courier : "", codigoSeguimiento: d.codigoSeguimiento };
        }
      }
      return null;
    };
    const calificacionDe = (envioId: number) => {
      const c = calificaciones.find((x) => x.ordenEnvioId === envioId);
      return c ? { puntaje: c.puntaje, comentario: c.comentario, creadaEn: c.creadaEn } : null;
    };
    const clientes = await db
      .select({ ordenId: orden.id, clienteNombre: usuario.nombre, organizacionNombre: organizacion.razonSocial })
      .from(orden)
      .innerJoin(usuario, eq(usuario.id, orden.usuarioId))
      .innerJoin(organizacion, eq(organizacion.id, orden.organizacionId))
      .where(inArray(orden.id, ids));
    const dirIds = ordenes.map((o) => o.direccionEntregaId).filter((x): x is number => x !== null);
    const direcciones = dirIds.length
      ? await db
          .select({ id: direccion.id, calle: direccion.calle, numero: direccion.numero, complemento: direccion.complemento, referencia: direccion.referencia, comunaNombre: comuna.nombre, regionNombre: comuna.regionNombre })
          .from(direccion)
          .innerJoin(comuna, eq(comuna.id, direccion.comunaId))
          .where(inArray(direccion.id, dirIds))
      : [];

    // Pasarela registrada al confirmar o anular el pago (la ultima), para pasarelaDeOrden.
    const pagos = await db
      .select({ ordenId: auditoriaLog.entidadId, datos: auditoriaLog.datosDespues })
      .from(auditoriaLog)
      .where(and(eq(auditoriaLog.entidad, "orden"), eq(auditoriaLog.accion, "editar"), inArray(auditoriaLog.entidadId, ids)))
      .orderBy(desc(auditoriaLog.id));
    const pasarelaRegistrada = (ordenId: number): string | null => {
      for (const p of pagos) {
        const d = (p.datos ?? {}) as { pasarela?: unknown };
        if (Number(p.ordenId) === ordenId && typeof d.pasarela === "string") return d.pasarela;
      }
      return null;
    };

    return ordenes.map((o): OrdenCompleta => {
      const cli = clientes.find((c) => c.ordenId === o.id);
      const dir = direcciones.find((d) => d.id === o.direccionEntregaId);
      return {
        orden: toOrden(o),
        pasarela: pasarelaDeOrden(o, pasarelaRegistrada(o.id)),
        envios: envios
          .filter((x) => x.e.ordenId === o.id)
          .map((x): EnvioConLineas => ({
            ...toEnvio(x.e),
            proveedorNombre: x.proveedorNombre,
            lineas: lineas.filter((l) => l.ordenEnvioId === x.e.id).map(toLinea),
            ...(conLineas ? { puntoRetiro: puntoDe(x.e.puntoRetiroId), calificacion: calificacionDe(x.e.id), courier: courierDe(x.e.id) } : {})
          })),
        clienteNombre: cli?.clienteNombre ?? "",
        organizacionNombre: cli?.organizacionNombre ?? "",
        direccionEntrega: dir
          ? { calle: dir.calle, numero: dir.numero, complemento: dir.complemento, referencia: dir.referencia, comunaNombre: dir.comunaNombre, regionNombre: dir.regionNombre }
          : null
      };
    });
  }

  async listar(f: FiltrosOrdenes) {
    const condiciones: SQL[] = [];
    const a = f.alcance;
    if (a.tipo === "cliente") condiciones.push(eq(orden.usuarioId, a.usuarioId));
    if (a.tipo === "proveedor") {
      condiciones.push(eq(ordenEnvio.proveedorId, a.proveedorId));
      if (f.estado) condiciones.push(eq(ordenEnvio.estado, f.estado as OrdenEnvio["estado"]));
    } else if (f.estado) {
      condiciones.push(eq(orden.estado, f.estado as Orden["estado"]));
    }
    const where = condiciones.length ? and(...condiciones) : undefined;

    const porProveedor = a.tipo === "proveedor";
    // Mas recientes primero; id desempata las creadas en el mismo segundo.
    const masRecientes = [desc(orden.creadaEn), desc(orden.id)];
    const [{ total }] = porProveedor
      ? await this.db.select({ total: count() }).from(orden).innerJoin(ordenEnvio, eq(ordenEnvio.ordenId, orden.id)).where(where)
      : await this.db.select({ total: count() }).from(orden).where(where);
    const filas = porProveedor
      ? await this.db
          .select({ o: orden })
          .from(orden)
          .innerJoin(ordenEnvio, eq(ordenEnvio.ordenId, orden.id))
          .where(where)
          .orderBy(...masRecientes)
          .limit(f.tamano)
          .offset((f.pagina - 1) * f.tamano)
      : await this.db
          .select({ o: orden })
          .from(orden)
          .where(where)
          .orderBy(...masRecientes)
          .limit(f.tamano)
          .offset((f.pagina - 1) * f.tamano);
    return { items: await this.completar(this.db, filas.map((x) => x.o), a, false), total };
  }

  // Ordenes de venta del proveedor (KAN-105). Entra por
  // ix_orden_envio_proveedor_estado; lineas y cajas salen de orden_linea por
  // su FK (orden_envio_id). La comuna es la de la direccion de entrega o la
  // del punto de retiro, segun la modalidad. Filtros del 2026-12-12: fecha de
  // pago, cliente, comuna, folio y busqueda (folio, cliente o producto); el
  // conteo por estado respeta todos menos el de estado.
  async ventasDeProveedor(f: FiltrosVentas) {
    const comunaEntrega = alias(comuna, "comuna_entrega");
    const comunaRetiro = alias(comuna, "comuna_retiro");
    const dirEntrega = alias(direccion, "dir_entrega");
    const dirRetiro = alias(direccion, "dir_retiro");
    const fecha = sql`COALESCE(${orden.pagadoEn}, ${orden.creadaEn})`;
    const nombreCliente = sql`COALESCE(${organizacion.nombreFantasia}, ${organizacion.razonSocial})`;
    const condiciones: SQL[] = [eq(ordenEnvio.proveedorId, f.proveedorId), ne(orden.estado, "pendiente_pago")];
    // Un Date en sql`` lo formatea mysql2 en hora local; los datetime estan en UTC: se pasa como texto UTC.
    if (f.desde) condiciones.push(sql`${fecha} >= ${utc(f.desde)}`);
    if (f.hastaExclusivo) condiciones.push(sql`${fecha} < ${utc(f.hastaExclusivo)}`);
    if (f.clienteId) condiciones.push(eq(orden.organizacionId, f.clienteId));
    if (f.comuna) {
      condiciones.push(
        sql`(CASE WHEN ${ordenEnvio.modalidad} = 'despacho' THEN ${comunaEntrega.nombre} ELSE ${comunaRetiro.nombre} END) = ${f.comuna}`
      );
    }
    if (f.folio) condiciones.push(like(orden.codigo, `%${escaparLike(f.folio)}%`));
    if (f.q) {
      const patron = `%${escaparLike(f.q)}%`;
      condiciones.push(
        or(
          like(orden.codigo, patron),
          sql`${nombreCliente} LIKE ${patron}`,
          sql`EXISTS (SELECT 1 FROM orden_linea lq WHERE lq.orden_envio_id = ${ordenEnvio.id} AND lq.nombre_producto LIKE ${patron})`
        ) as SQL
      );
    }
    const base = and(...condiciones);
    const where = f.estado ? and(base, eq(ordenEnvio.estado, f.estado)) : base;
    const desde = () =>
      this.db
        .select({
          envioId: ordenEnvio.id,
          ordenId: orden.id,
          folio: orden.codigo,
          clienteId: orden.organizacionId,
          cliente: sql<string>`${nombreCliente}`,
          modalidad: ordenEnvio.modalidad,
          comunaEntrega: comunaEntrega.nombre,
          comunaRetiro: comunaRetiro.nombre,
          pagadoEn: orden.pagadoEn,
          creadaEn: orden.creadaEn,
          lineas: sql<number>`(SELECT COUNT(*) FROM orden_linea l WHERE l.orden_envio_id = ${ordenEnvio.id} AND l.anulada_en IS NULL)`.mapWith(Number),
          cajas: sql<number>`(SELECT COALESCE(SUM(l.cantidad), 0) FROM orden_linea l WHERE l.orden_envio_id = ${ordenEnvio.id} AND l.anulada_en IS NULL)`.mapWith(Number),
          lineasAnuladas: sql<number>`(SELECT COUNT(*) FROM orden_linea l WHERE l.orden_envio_id = ${ordenEnvio.id} AND l.anulada_en IS NOT NULL)`.mapWith(Number),
          subtotal: ordenEnvio.subtotal,
          costoDespacho: ordenEnvio.costoDespacho,
          estado: ordenEnvio.estado,
          ordenEstado: orden.estado
        })
        .from(ordenEnvio)
        .innerJoin(orden, eq(orden.id, ordenEnvio.ordenId))
        .innerJoin(organizacion, eq(organizacion.id, orden.organizacionId))
        .leftJoin(dirEntrega, eq(dirEntrega.id, ordenEnvio.direccionEntregaId))
        .leftJoin(comunaEntrega, eq(comunaEntrega.id, dirEntrega.comunaId))
        .leftJoin(puntoRetiro, eq(puntoRetiro.id, ordenEnvio.puntoRetiroId))
        .leftJoin(dirRetiro, eq(dirRetiro.id, puntoRetiro.direccionId))
        .leftJoin(comunaRetiro, eq(comunaRetiro.id, dirRetiro.comunaId));

    const filas = await desde()
      .where(where)
      .orderBy(desc(orden.id), desc(ordenEnvio.id))
      .limit(f.tamano)
      .offset((f.pagina - 1) * f.tamano);

    const porEstado = await this.db
      .select({ estado: ordenEnvio.estado, n: count() })
      .from(ordenEnvio)
      .innerJoin(orden, eq(orden.id, ordenEnvio.ordenId))
      .innerJoin(organizacion, eq(organizacion.id, orden.organizacionId))
      .leftJoin(dirEntrega, eq(dirEntrega.id, ordenEnvio.direccionEntregaId))
      .leftJoin(comunaEntrega, eq(comunaEntrega.id, dirEntrega.comunaId))
      .leftJoin(puntoRetiro, eq(puntoRetiro.id, ordenEnvio.puntoRetiroId))
      .leftJoin(dirRetiro, eq(dirRetiro.id, puntoRetiro.direccionId))
      .leftJoin(comunaRetiro, eq(comunaRetiro.id, dirRetiro.comunaId))
      .where(base)
      .groupBy(ordenEnvio.estado);
    const conteo: Partial<Record<OrdenEnvioEstado, number>> = {};
    for (const c of porEstado) conteo[c.estado] = c.n;

    const items = filas.map(
      (v): VentaProveedor => ({
        envioId: v.envioId,
        ordenId: v.ordenId,
        folio: v.folio,
        clienteId: v.clienteId,
        cliente: v.cliente,
        modalidad: v.modalidad,
        comuna: (v.modalidad === "despacho" ? v.comunaEntrega : v.comunaRetiro) ?? null,
        fecha: v.pagadoEn ?? v.creadaEn,
        lineas: v.lineas,
        cajas: v.cajas,
        lineasAnuladas: v.lineasAnuladas,
        monto: v.subtotal + (v.costoDespacho ?? 0),
        estado: v.estado,
        ordenEstado: v.ordenEstado
      })
    );
    const total = f.estado ? (conteo[f.estado] ?? 0) : Object.values(conteo).reduce((t, n) => t + n, 0);
    return { items, total, conteo };
  }

  // Opciones de los filtros (2026-12-12): clientes y comunas de las ventas pagadas del proveedor.
  async facetasVentas(proveedorId: number): Promise<FacetasVentas> {
    const base = and(eq(ordenEnvio.proveedorId, proveedorId), ne(orden.estado, "pendiente_pago"));
    const clientes = await this.db
      .selectDistinct({ id: organizacion.id, nombre: sql<string>`COALESCE(${organizacion.nombreFantasia}, ${organizacion.razonSocial})` })
      .from(ordenEnvio)
      .innerJoin(orden, eq(orden.id, ordenEnvio.ordenId))
      .innerJoin(organizacion, eq(organizacion.id, orden.organizacionId))
      .where(base)
      .limit(500);
    const comunas = await this.db.execute(sql`
      SELECT DISTINCT c.nombre AS nombre
      FROM orden_envio e
      JOIN orden o ON o.id = e.orden_id
      LEFT JOIN direccion de ON de.id = e.direccion_entrega_id
      LEFT JOIN punto_retiro pr ON pr.id = e.punto_retiro_id
      LEFT JOIN direccion dr ON dr.id = pr.direccion_id
      JOIN comuna c ON c.id = CASE WHEN e.modalidad = 'despacho' THEN de.comuna_id ELSE dr.comuna_id END
      WHERE e.proveedor_id = ${proveedorId} AND o.estado <> 'pendiente_pago'
      LIMIT 500`);
    const filasComunas = (comunas as unknown as [Array<{ nombre: string }>])[0] ?? [];
    const orden_ = (a: string, b: string) => a.localeCompare(b, "es");
    return {
      clientes: clientes.sort((a, b) => orden_(a.nombre, b.nombre)),
      comunas: filasComunas.map((c) => c.nombre).sort(orden_)
    };
  }

  // Badge y aviso de nueva orden (2026-12-12): dos conteos por el indice
  // (proveedor_id, estado) y la venta pagada mas reciente.
  async resumenVentas(proveedorId: number): Promise<ResumenVentasProveedor> {
    const base = and(eq(ordenEnvio.proveedorId, proveedorId), ne(orden.estado, "pendiente_pago"), ne(orden.estado, "reembolsada"));
    const conteos = await this.db
      .select({ estado: ordenEnvio.estado, n: count() })
      .from(ordenEnvio)
      .innerJoin(orden, eq(orden.id, ordenEnvio.ordenId))
      .where(and(base, inArray(ordenEnvio.estado, ["por_despachar", "en_preparacion"])))
      .groupBy(ordenEnvio.estado);
    const [ultima] = await this.db
      .select({
        envioId: ordenEnvio.id,
        ordenId: orden.id,
        folio: orden.codigo,
        cliente: sql<string>`COALESCE(${organizacion.nombreFantasia}, ${organizacion.razonSocial})`,
        pagadoEn: orden.pagadoEn,
        creadaEn: orden.creadaEn
      })
      .from(ordenEnvio)
      .innerJoin(orden, eq(orden.id, ordenEnvio.ordenId))
      .innerJoin(organizacion, eq(organizacion.id, orden.organizacionId))
      .where(and(eq(ordenEnvio.proveedorId, proveedorId), ne(orden.estado, "pendiente_pago")))
      .orderBy(desc(ordenEnvio.id))
      .limit(1);
    return {
      porDespachar: conteos.find((c) => c.estado === "por_despachar")?.n ?? 0,
      enPreparacion: conteos.find((c) => c.estado === "en_preparacion")?.n ?? 0,
      ultima: ultima
        ? { envioId: ultima.envioId, ordenId: ultima.ordenId, folio: ultima.folio, cliente: ultima.cliente, fecha: ultima.pagadoEn ?? ultima.creadaEn }
        : null
    };
  }

  // Detalle de una venta (2026-12-12): contacto del comprador, auditoria del
  // envio, documentos de la orden y liquidacion.
  async extrasVenta(envioId: number): Promise<ExtrasVentaProveedor> {
    const [fila] = await this.db
      .select({
        ordenId: orden.id,
        organizacionId: organizacion.id,
        nombre: sql<string>`COALESCE(${organizacion.nombreFantasia}, ${organizacion.razonSocial})`,
        razonSocial: organizacion.razonSocial,
        rut: organizacion.rut,
        email: organizacion.emailContacto,
        telefono: organizacion.telefono,
        contactoNombre: usuario.nombre,
        contactoEmail: usuario.email,
        contactoTelefono: usuario.telefono,
        liquidacionId: ordenEnvio.liquidacionId
      })
      .from(ordenEnvio)
      .innerJoin(orden, eq(orden.id, ordenEnvio.ordenId))
      .innerJoin(organizacion, eq(organizacion.id, orden.organizacionId))
      .innerJoin(usuario, eq(usuario.id, orden.usuarioId))
      .where(eq(ordenEnvio.id, envioId));
    if (!fila) throw new Error(`Envio ${envioId} no encontrado`);
    const eventos = await this.db
      .select({ creadoEn: auditoriaLog.creadoEn, usuarioNombre: usuario.nombre, datosAntes: auditoriaLog.datosAntes, datosDespues: auditoriaLog.datosDespues })
      .from(auditoriaLog)
      .leftJoin(usuario, eq(usuario.id, auditoriaLog.usuarioId))
      .where(and(eq(auditoriaLog.entidad, "orden_envio"), eq(auditoriaLog.entidadId, envioId)))
      .orderBy(asc(auditoriaLog.id))
      .limit(200);
    const documentos = await this.db
      .select({
        id: documentoTributario.id,
        tipoDte: documentoTributario.tipoDte,
        folio: documentoTributario.folio,
        total: documentoTributario.total,
        ordenEnvioId: documentoTributario.ordenEnvioId,
        emitidoEn: documentoTributario.emitidoEn
      })
      .from(documentoTributario)
      .where(
        and(
          eq(documentoTributario.ordenId, fila.ordenId),
          or(eq(documentoTributario.ordenEnvioId, envioId), and(isNull(documentoTributario.ordenEnvioId), inArray(documentoTributario.tipoDte, [33, 39])))
        )
      )
      .orderBy(asc(documentoTributario.id));
    const [{ n }] = await this.db.select({ n: count() }).from(ordenEnvio).where(eq(ordenEnvio.ordenId, fila.ordenId));
    const [liq] = fila.liquidacionId
      ? await this.db.select({ id: liquidacion.id, estado: liquidacion.estado }).from(liquidacion).where(eq(liquidacion.id, fila.liquidacionId))
      : [];
    return {
      cliente: {
        organizacionId: fila.organizacionId,
        nombre: fila.nombre,
        razonSocial: fila.razonSocial,
        rut: fila.rut,
        email: fila.email,
        telefono: fila.telefono,
        contactoNombre: fila.contactoNombre,
        contactoEmail: fila.contactoEmail,
        contactoTelefono: fila.contactoTelefono
      },
      eventos,
      documentos: documentos.map((d) => ({ ...d, tipoDte: Number(d.tipoDte) })),
      enviosEnOrden: n,
      liquidacion: liq ? { id: liq.id, estado: liq.estado } : null
    };
  }

  // Clientes del proveedor (KAN-106): una fila por organizacion compradora
  // con al menos una orden pagada o esperando pago en la que el proveedor
  // tenga un envio. Entra por ix_orden_envio_proveedor_estado y agrupa por
  // la organizacion de la orden.
  async clientesDeProveedor(proveedorId: number, p: { pagina: number; tamano: number }) {
    const pagada = sql`${orden.estado} NOT IN ('pendiente_pago', 'reembolsada')`;
    const esperandoPago = sql`(${orden.estado} = 'pendiente_pago' AND ${orden.estadoPago} <> 'fallido')`;
    const where = and(eq(ordenEnvio.proveedorId, proveedorId), or(pagada, esperandoPago));
    const fechaCompra = sql`CASE WHEN ${pagada} THEN COALESCE(${orden.pagadoEn}, ${orden.creadaEn}) END`;
    const monto = sql<number>`COALESCE(SUM(CASE WHEN ${pagada} AND ${ordenEnvio.estado} <> 'cancelado' THEN ${ordenEnvio.subtotal} + COALESCE(${ordenEnvio.costoDespacho}, 0) END), 0)`.mapWith(Number);

    const filas = await this.db
      .select({
        organizacionId: organizacion.id,
        nombreFantasia: organizacion.nombreFantasia,
        razonSocial: organizacion.razonSocial,
        rut: organizacion.rut,
        giro: organizacion.giro,
        email: organizacion.emailContacto,
        telefono: organizacion.telefono,
        comunaOrganizacion: comuna.nombre,
        // Si la organizacion no tiene direccion, la comuna de su ultima entrega con este proveedor.
        comunaEntrega: sql<string | null>`(
          SELECT c2.nombre FROM orden o2
          JOIN orden_envio e2 ON e2.orden_id = o2.id AND e2.proveedor_id = ${proveedorId}
          JOIN direccion d2 ON d2.id = o2.direccion_entrega_id
          JOIN comuna c2 ON c2.id = d2.comuna_id
          WHERE o2.organizacion_id = ${organizacion.id}
          ORDER BY o2.id DESC LIMIT 1)`,
        ordenes: sql<number>`COUNT(DISTINCT CASE WHEN ${pagada} THEN ${orden.id} END)`.mapWith(Number),
        pendientes: sql<number>`COUNT(DISTINCT CASE WHEN ${esperandoPago} THEN ${orden.id} END)`.mapWith(Number),
        monto,
        primeraCompra: sql<Date | null>`MIN(${fechaCompra})`.mapWith(orden.pagadoEn),
        ultimaCompra: sql<Date | null>`MAX(${fechaCompra})`.mapWith(orden.pagadoEn)
      })
      .from(ordenEnvio)
      .innerJoin(orden, eq(orden.id, ordenEnvio.ordenId))
      .innerJoin(organizacion, eq(organizacion.id, orden.organizacionId))
      .leftJoin(direccion, eq(direccion.id, organizacion.direccionId))
      .leftJoin(comuna, eq(comuna.id, direccion.comunaId))
      .where(where)
      .groupBy(organizacion.id, comuna.nombre)
      .orderBy(desc(monto), asc(organizacion.id))
      .limit(p.tamano)
      .offset((p.pagina - 1) * p.tamano);

    const [{ total }] = await this.db
      .select({ total: countDistinct(orden.organizacionId) })
      .from(ordenEnvio)
      .innerJoin(orden, eq(orden.id, ordenEnvio.ordenId))
      .where(where);

    const items = filas.map(
      ({ comunaOrganizacion, comunaEntrega, ...c }): ClienteDeProveedor => ({ ...c, comuna: comunaOrganizacion ?? comunaEntrega ?? null })
    );
    return { items, total };
  }

  async buscarPorId(id: number, alcance: AlcanceOrdenes) {
    const [o] = await this.db.select().from(orden).where(eq(orden.id, id));
    if (!o) return null;
    if (alcance.tipo === "cliente" && o.usuarioId !== alcance.usuarioId) return null;
    const [oc] = await this.completar(this.db, [o], alcance, true);
    if (alcance.tipo === "proveedor" && oc.envios.length === 0) return null;
    return oc;
  }

  async buscarPorReferenciaPasarela(referencia: string) {
    const [o] = await this.db.select().from(orden).where(eq(orden.referenciaPasarela, referencia));
    return o ? toOrden(o) : null;
  }

  async registrarInicioPago(ordenId: number, referencia: string) {
    await this.db.update(orden).set({ referenciaPasarela: referencia }).where(eq(orden.id, ordenId));
  }

  async registrarResultadoPago(ordenId: number, r: ResultadoPagoOrden, auditoria: RegistroAuditoria) {
    const aplicado = await this.db.transaction(async (tx) => {
      const [o] = await tx.select().from(orden).where(eq(orden.id, ordenId)).for("update");
      if (!o || o.estado !== "pendiente_pago") return false;
      await tx
        .update(orden)
        .set(
          r.aprobado
            ? { estado: "pagada", estadoPago: "pagado", medioPago: r.medioPago, referenciaPasarela: r.referencia, pagadoEn: new Date() }
            : { estadoPago: "fallido", medioPago: r.medioPago, referenciaPasarela: r.referencia }
        )
        .where(eq(orden.id, ordenId));
      await tx.insert(auditoriaLog).values(auditoria);
      return true;
    });
    // KAN-220: marca los clics que terminaron en esta compra. Es analitica:
    // va despues del pago confirmado y un fallo no lo revierte.
    if (aplicado && r.aprobado) await marcarConversionesDeOrden(this.db, ordenId).catch(() => 0);
    return aplicado;
  }

  async buscarEnvio(id: number) {
    const [e] = await this.db.select().from(ordenEnvio).where(eq(ordenEnvio.id, id));
    return e ? toEnvio(e) : null;
  }

  async cambiarEstadoEnvio(envioId: number, planificar: (ctx: ContextoCambioEnvio) => Promise<PlanCambioEnvio>) {
    await this.db.transaction(async (tx) => {
      const [e] = await tx.select().from(ordenEnvio).where(eq(ordenEnvio.id, envioId)).for("update");
      const [o] = await tx.select().from(orden).where(eq(orden.id, e.ordenId)).for("update");
      const hermanos = await tx.select().from(ordenEnvio).where(eq(ordenEnvio.ordenId, o.id));
      const plan = await planificar({
        envio: toEnvio(e),
        orden: toOrden(o),
        hermanos: hermanos.map(toEnvio),
        entregadosProveedor: async () => {
          const filas = await tx
            .select({ pagadoEn: orden.pagadoEn, creadaEn: orden.creadaEn, fin: ordenEnvio.actualizadoEn, plazoHoras: ordenEnvio.plazoHoras })
            .from(ordenEnvio)
            .innerJoin(orden, eq(orden.id, ordenEnvio.ordenId))
            .where(and(eq(ordenEnvio.proveedorId, e.proveedorId), eq(ordenEnvio.estado, "entregado"), ne(ordenEnvio.id, e.id)));
          return filas.map((r) => ({ inicio: r.pagadoEn ?? r.creadaEn, fin: r.fin, plazoHoras: r.plazoHoras }));
        }
      });
      await tx.update(ordenEnvio).set({ estado: plan.estadoEnvio, actualizadoEn: new Date() }).where(eq(ordenEnvio.id, envioId));
      if (plan.estadoOrden !== o.estado) await tx.update(orden).set({ estado: plan.estadoOrden }).where(eq(orden.id, o.id));
      if (plan.entregasATiempoPct !== null) {
        await tx
          .update(organizacion)
          .set({ entregasATiempoPct: plan.entregasATiempoPct.toFixed(2) })
          .where(eq(organizacion.id, e.proveedorId));
      }
      if (plan.auditoria.length) await tx.insert(auditoriaLog).values(plan.auditoria);
    });
  }

  // Anulacion de lineas por el proveedor (2026-12-12). Bloquea envio y orden
  // como cambiarEstadoEnvio; el plan lo arma el caso de uso.
  async anularLineas(envioId: number, planificar: (ctx: ContextoAnulacion) => Promise<PlanAnulacion>) {
    await this.db.transaction(async (tx) => {
      const [e] = await tx.select().from(ordenEnvio).where(eq(ordenEnvio.id, envioId)).for("update");
      const [o] = await tx.select().from(orden).where(eq(orden.id, e.ordenId)).for("update");
      const lineas = await tx.select().from(ordenLinea).where(eq(ordenLinea.ordenEnvioId, envioId)).orderBy(ordenLinea.id).for("update");
      const hermanos = await tx.select().from(ordenEnvio).where(eq(ordenEnvio.ordenId, o.id));
      const plan = await planificar({ envio: toEnvio(e), orden: toOrden(o), lineas: lineas.map(toLinea), hermanos: hermanos.map(toEnvio) });
      const ahora = new Date();
      await tx
        .update(ordenLinea)
        .set({ anuladaEn: ahora, motivoAnulacion: plan.motivo, detalleAnulacion: plan.detalle })
        .where(and(eq(ordenLinea.ordenEnvioId, envioId), inArray(ordenLinea.id, plan.lineasIds), isNull(ordenLinea.anuladaEn)));
      await tx
        .update(ordenEnvio)
        .set({ subtotal: plan.subtotal, comisionMonto: plan.comisionMonto, estado: plan.estadoEnvio, actualizadoEn: ahora })
        .where(eq(ordenEnvio.id, envioId));
      await tx
        .update(orden)
        .set({ estado: plan.estadoOrden, comisionTotal: Math.max(0, o.comisionTotal - plan.comisionRestada) })
        .where(eq(orden.id, o.id));
      if (plan.auditoria.length) await tx.insert(auditoriaLog).values(plan.auditoria);
    });
  }

  async registrarAuditoria(registro: RegistroAuditoria) {
    await this.db.insert(auditoriaLog).values(registro);
  }
}

const utc = (d: Date): string => d.toISOString().slice(0, 19).replace("T", " ");

/** Escapa % y _ para usar el texto tal cual en un LIKE. */
function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}
