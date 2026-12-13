import { and, asc, eq, inArray, ne } from "drizzle-orm";
import type {
  CambiosPerfilCuenta,
  CuentaRepository,
  DireccionCuentaDto,
  NuevaCuenta,
  PerfilCuentaDto,
  RegistroAuditoria,
  ResultadoCrearCuenta
} from "@cotizapp/domain";
import type { DbClient } from "../db/client.js";
import { auditoriaLog } from "../db/schema/auditoria-log.schema.js";
import { comuna } from "../db/schema/comuna.schema.js";
import { direccion } from "../db/schema/direccion.schema.js";
import { orden } from "../db/schema/orden.schema.js";
import { organizacion } from "../db/schema/organizacion.schema.js";
import { rol } from "../db/schema/rol.schema.js";
import { usuario } from "../db/schema/usuario.schema.js";

const ER_DUP_ENTRY = 1062;

// drizzle-orm >= 0.44 envuelve el error de mysql2 en DrizzleQueryError.cause.
function errorMysql(err: unknown): { errno?: number; message?: string } {
  const e = err as { errno?: number; message?: string; cause?: { errno?: number; message?: string } };
  return e.cause?.errno ? e.cause : e;
}

class Conflicto extends Error {
  constructor(readonly tipo: "email" | "rut" | "rol_inexistente") {
    super(tipo);
  }
}

// Implementacion Drizzle/MySQL del puerto CuentaRepository (KAN-144).
export class DrizzleCuentaRepository implements CuentaRepository {
  constructor(private readonly db: DbClient) {}

  async crear(c: NuevaCuenta): Promise<ResultadoCrearCuenta> {
    try {
      return await this.db.transaction(async (tx) => {
        const [r] = await tx.select({ id: rol.id }).from(rol).where(eq(rol.codigo, c.rolCodigo)).limit(1);
        if (!r) throw new Conflicto("rol_inexistente");
        // Chequeo previo para responder el conflicto correcto; el indice
        // unico cubre la carrera entre dos registros simultaneos (catch).
        const [ya] = await tx.select({ id: usuario.id }).from(usuario).where(eq(usuario.email, c.usuario.email)).limit(1);
        if (ya) throw new Conflicto("email");
        const [orgYa] = await tx.select({ id: organizacion.id }).from(organizacion).where(eq(organizacion.rut, c.organizacion.rut)).limit(1);
        if (orgYa) throw new Conflicto("rut");

        const [{ id: organizacionId }] = await tx.insert(organizacion).values(c.organizacion).$returningId();
        const [{ id: usuarioId }] = await tx
          .insert(usuario)
          .values({ ...c.usuario, organizacionId, rolId: r.id })
          .$returningId();
        return { ok: true as const, usuarioId, organizacionId };
      });
    } catch (err) {
      if (err instanceof Conflicto) return { ok: false, conflicto: err.tipo };
      const e = errorMysql(err);
      if (e.errno === ER_DUP_ENTRY) {
        // El mensaje de MySQL nombra el indice: "... for key 'usuario.email'".
        return { ok: false, conflicto: /email/i.test(e.message ?? "") ? "email" : "rut" };
      }
      throw err;
    }
  }

  async actualizarClave(usuarioId: number, hashClave: string, auditoria?: RegistroAuditoria): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.update(usuario).set({ hashClave }).where(eq(usuario.id, usuarioId));
      if (auditoria) await tx.insert(auditoriaLog).values(auditoria);
    });
  }

  async registrarAuditoria(auditoria: RegistroAuditoria): Promise<void> {
    await this.db.insert(auditoriaLog).values(auditoria);
  }

  // "Mi perfil": direcciones = la principal de la organizacion y las usadas
  // en sus ordenes (las mismas que ofrece el checkout), la principal primero.
  async perfil(usuarioId: number): Promise<PerfilCuentaDto | null> {
    const [f] = await this.db
      .select({
        id: usuario.id,
        nombre: usuario.nombre,
        email: usuario.email,
        rut: usuario.rut,
        telefono: usuario.telefono,
        org: {
          id: organizacion.id,
          tipo: organizacion.tipo,
          estado: organizacion.estado,
          razonSocial: organizacion.razonSocial,
          rut: organizacion.rut,
          nombreFantasia: organizacion.nombreFantasia,
          giro: organizacion.giro,
          telefono: organizacion.telefono,
          emailContacto: organizacion.emailContacto,
          direccionId: organizacion.direccionId
        }
      })
      .from(usuario)
      .innerJoin(organizacion, eq(organizacion.id, usuario.organizacionId))
      .where(eq(usuario.id, usuarioId))
      .limit(1);
    if (!f) return null;

    const usadas = await this.db
      .selectDistinct({ id: orden.direccionEntregaId })
      .from(orden)
      .where(eq(orden.organizacionId, f.org.id));
    const principalId = f.org.direccionId;
    const ids = [...new Set([principalId, ...usadas.map((u) => u.id)].filter((id): id is number => id !== null))];
    const filas: DireccionCuentaDto[] = ids.length
      ? await this.db
          .select({
            id: direccion.id,
            calle: direccion.calle,
            numero: direccion.numero,
            complemento: direccion.complemento,
            referencia: direccion.referencia,
            comunaId: direccion.comunaId,
            comuna: comuna.nombre,
            region: comuna.regionNombre
          })
          .from(direccion)
          .innerJoin(comuna, eq(comuna.id, direccion.comunaId))
          .where(inArray(direccion.id, ids))
          .orderBy(asc(direccion.id))
      : [];
    const principal = filas.find((d) => d.id === principalId) ?? null;
    const { direccionId: _, ...org } = f.org;
    return {
      usuario: { id: f.id, nombre: f.nombre, email: f.email, rut: f.rut, telefono: f.telefono },
      organizacion: { ...org, editable: org.tipo === "cliente" },
      direccion: principal,
      direcciones: [
        ...(principal ? [{ ...principal, principal: true }] : []),
        ...filas.filter((d) => d.id !== principalId).map((d) => ({ ...d, principal: false }))
      ]
    };
  }

  async actualizarPerfil(
    usuarioId: number,
    organizacionId: number,
    cambios: CambiosPerfilCuenta,
    auditorias: RegistroAuditoria[]
  ): Promise<{ ok: true } | { ok: false; conflicto: "rut" }> {
    try {
      return await this.db.transaction(async (tx) => {
        if (cambios.organizacion?.rut) {
          const [otra] = await tx
            .select({ id: organizacion.id })
            .from(organizacion)
            .where(and(eq(organizacion.rut, cambios.organizacion.rut), ne(organizacion.id, organizacionId)))
            .limit(1);
          if (otra) throw new Conflicto("rut");
        }
        if (cambios.usuario && Object.keys(cambios.usuario).length) {
          await tx.update(usuario).set(cambios.usuario).where(eq(usuario.id, usuarioId));
        }
        const setOrg: Partial<typeof organizacion.$inferInsert> = { ...(cambios.organizacion ?? {}) };
        // Una direccion nueva nunca pisa la anterior: la citan ordenes pasadas.
        if (cambios.direccion) {
          const [r] = await tx.insert(direccion).values(cambios.direccion).$returningId();
          setOrg.direccionId = r!.id;
        }
        if (Object.keys(setOrg).length) await tx.update(organizacion).set(setOrg).where(eq(organizacion.id, organizacionId));
        for (const a of auditorias) await tx.insert(auditoriaLog).values(a);
        return { ok: true as const };
      });
    } catch (err) {
      if (err instanceof Conflicto && err.tipo === "rut") return { ok: false, conflicto: "rut" };
      const e = errorMysql(err);
      if (e.errno === ER_DUP_ENTRY && /rut/i.test(e.message ?? "")) return { ok: false, conflicto: "rut" };
      throw err;
    }
  }

  async guardarSecretoMfaPendiente(usuarioId: number, secretoCifrado: string): Promise<void> {
    await this.db.update(usuario).set({ mfaSecreto: secretoCifrado, mfaEstado: "pendiente" }).where(eq(usuario.id, usuarioId));
  }

  async activarMfa(usuarioId: number): Promise<void> {
    await this.db.update(usuario).set({ mfaEstado: "activo" }).where(eq(usuario.id, usuarioId));
  }
}
