import { and, asc, desc, eq, sql } from "drizzle-orm";
import type {
  DatosEnvioCourier,
  DespachoRepository,
  EnvioCourierRegistrado,
  LugarCourier,
  RegistroAuditoria
} from "@cotizapp/domain";
import { consultar, type DbClient } from "../db/client.js";
import { auditoriaLog } from "../db/schema/auditoria-log.schema.js";
import { comuna } from "../db/schema/comuna.schema.js";
import { direccion } from "../db/schema/direccion.schema.js";
import { organizacion } from "../db/schema/organizacion.schema.js";
import { puntoRetiro } from "../db/schema/punto-retiro.schema.js";

const lugarCampos = { comunaId: comuna.id, comuna: comuna.nombre, comunaCodigo: comuna.codigo, regionCodigo: comuna.regionCodigo };
const aLugar = (f: { comunaId: number; comuna: string; comunaCodigo: string; regionCodigo: string }): LugarCourier => ({
  comunaId: Number(f.comunaId),
  comuna: f.comuna,
  comunaCodigo: f.comunaCodigo,
  regionCodigo: f.regionCodigo
});

/** Operacion de auditoria_log con la que se guarda un envio creado en el courier (KAN-215, sin tabla propia). */
export const OPERACION_ENVIO_COURIER = "crear_envio_courier";

export class DrizzleDespachoRepository implements DespachoRepository {
  constructor(private readonly db: DbClient) {}

  async comuna(id: number): Promise<LugarCourier | null> {
    const [f] = await this.db.select(lugarCampos).from(comuna).where(eq(comuna.id, id)).limit(1);
    return f ? aLugar(f) : null;
  }

  // Bodega del proveedor: la direccion de la organizacion o, si no tiene, su
  // primer punto de retiro activo.
  async origenProveedor(proveedorId: number): Promise<LugarCourier | null> {
    const [org] = await this.db
      .select(lugarCampos)
      .from(organizacion)
      .innerJoin(direccion, eq(direccion.id, organizacion.direccionId))
      .innerJoin(comuna, eq(comuna.id, direccion.comunaId))
      .where(and(eq(organizacion.id, proveedorId), eq(organizacion.tipo, "proveedor")))
      .limit(1);
    if (org) return aLugar(org);
    const [punto] = await this.db
      .select(lugarCampos)
      .from(puntoRetiro)
      .innerJoin(organizacion, eq(organizacion.id, puntoRetiro.proveedorId))
      .innerJoin(direccion, eq(direccion.id, puntoRetiro.direccionId))
      .innerJoin(comuna, eq(comuna.id, direccion.comunaId))
      .where(and(eq(puntoRetiro.proveedorId, proveedorId), eq(puntoRetiro.activo, 1), eq(organizacion.tipo, "proveedor")))
      .orderBy(asc(puntoRetiro.id))
      .limit(1);
    return punto ? aLugar(punto) : null;
  }

  async datosEnvio(envioId: number): Promise<DatosEnvioCourier | null> {
    const [f] = await consultar<{
      envioId: number; ordenId: number; ordenCodigo: string; proveedorId: number; modalidad: "despacho" | "retiro"; subtotal: number;
      cajas: string | number; comunaId: number | null; comuna: string | null; comunaCodigo: string | null; regionCodigo: string | null;
      calle: string | null; numero: string | null; complemento: string | null; referencia: string | null;
      nombreOrg: string; email: string | null; telefono: string | null; telefonoOrg: string | null; emailOrg: string | null;
    }>(
      this.db,
      sql`SELECT e.id AS envioId, o.id AS ordenId, o.codigo AS ordenCodigo, e.proveedor_id AS proveedorId, e.modalidad, e.subtotal,
                 (SELECT COALESCE(SUM(l.cantidad), 0) FROM orden_linea l WHERE l.orden_envio_id = e.id) AS cajas,
                 c.id AS comunaId, c.nombre AS comuna, c.codigo AS comunaCodigo, c.region_codigo AS regionCodigo,
                 d.calle, d.numero, d.complemento, d.referencia,
                 COALESCE(org.nombre_fantasia, org.razon_social) AS nombreOrg, u.email, u.telefono,
                 org.telefono AS telefonoOrg, org.email_contacto AS emailOrg
          FROM orden_envio e
          JOIN orden o ON o.id = e.orden_id
          JOIN organizacion org ON org.id = o.organizacion_id
          JOIN usuario u ON u.id = o.usuario_id
          LEFT JOIN direccion d ON d.id = e.direccion_entrega_id
          LEFT JOIN comuna c ON c.id = d.comuna_id
          WHERE e.id = ${envioId}`
    );
    if (!f) return null;
    const destino =
      f.comunaId !== null && f.comuna && f.comunaCodigo && f.regionCodigo
        ? aLugar({ comunaId: f.comunaId, comuna: f.comuna, comunaCodigo: f.comunaCodigo, regionCodigo: f.regionCodigo })
        : null;
    return {
      envioId: Number(f.envioId),
      ordenId: Number(f.ordenId),
      ordenCodigo: f.ordenCodigo,
      proveedorId: Number(f.proveedorId),
      modalidad: f.modalidad,
      origen: await this.origenProveedor(Number(f.proveedorId)),
      destino,
      destinatario: destino
        ? {
            nombre: f.nombreOrg,
            email: f.email ?? f.emailOrg,
            telefono: f.telefono ?? f.telefonoOrg,
            direccion: [[f.calle, f.numero].filter(Boolean).join(" "), f.complemento].filter(Boolean).join(", "),
            referencia: f.referencia
          }
        : null,
      cajas: Number(f.cajas),
      subtotal: Number(f.subtotal)
    };
  }

  async envioCourier(envioId: number): Promise<EnvioCourierRegistrado | null> {
    const filas = await this.db
      .select()
      .from(auditoriaLog)
      .where(and(eq(auditoriaLog.entidad, "orden_envio"), eq(auditoriaLog.entidadId, envioId), eq(auditoriaLog.accion, "editar")))
      .orderBy(desc(auditoriaLog.id));
    for (const a of filas) {
      const d = (a.datosDespues ?? {}) as Record<string, unknown>;
      if (d.operacion !== OPERACION_ENVIO_COURIER || typeof d.codigoSeguimiento !== "string") continue;
      return {
        envioId,
        courier: typeof d.courier === "string" ? d.courier : "",
        codigoSeguimiento: d.codigoSeguimiento,
        idExterno: typeof d.idExterno === "string" ? d.idExterno : d.codigoSeguimiento,
        etiquetaUrl: typeof d.etiquetaUrl === "string" ? d.etiquetaUrl : null,
        creadoEn: a.creadoEn
      };
    }
    return null;
  }

  async registrarEnvioCourier(registro: RegistroAuditoria): Promise<void> {
    await this.db.insert(auditoriaLog).values(registro);
  }
}
