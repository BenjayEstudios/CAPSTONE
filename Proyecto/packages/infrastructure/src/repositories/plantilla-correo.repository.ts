import { eq } from "drizzle-orm";
import type {
  AuditoriaPlantillaCorreo,
  DatosPlantillaCorreo,
  PlantillaCorreo,
  PlantillaCorreoRepository,
  RegistroAuditoria,
  VariablePlantillaCorreo
} from "@cotizapp/domain";
import type { DbClient } from "../db/client.js";
import { auditoriaLog } from "../db/schema/auditoria-log.schema.js";
import { plantillaCorreo } from "../db/schema/plantilla-correo.schema.js";
import { usuario } from "../db/schema/usuario.schema.js";

type Fila = typeof plantillaCorreo.$inferSelect;

function toPlantilla(f: Fila, actualizadoPorNombre: string | null): PlantillaCorreo {
  return {
    id: f.id,
    clave: f.clave,
    nombre: f.nombre,
    descripcion: f.descripcion,
    asunto: f.asunto,
    cuerpoHtml: f.cuerpoHtml,
    cuerpoTexto: f.cuerpoTexto,
    activa: f.activa === 1,
    variables: (Array.isArray(f.variables) ? f.variables : []) as VariablePlantillaCorreo[],
    actualizadoPor: f.actualizadoPor,
    actualizadoPorNombre,
    actualizadoEn: f.actualizadoEn
  };
}

// Implementacion Drizzle/MySQL del puerto PlantillaCorreoRepository (KAN-234).
export class DrizzlePlantillaCorreoRepository implements PlantillaCorreoRepository {
  constructor(private readonly db: DbClient) {}

  private consulta() {
    return this.db
      .select({ p: plantillaCorreo, nombre: usuario.nombre })
      .from(plantillaCorreo)
      .leftJoin(usuario, eq(plantillaCorreo.actualizadoPor, usuario.id));
  }

  async listar(): Promise<PlantillaCorreo[]> {
    const filas = await this.consulta().orderBy(plantillaCorreo.id);
    return filas.map((f) => toPlantilla(f.p, f.nombre ?? null));
  }

  async buscarPorClave(clave: string): Promise<PlantillaCorreo | null> {
    const [f] = await this.consulta().where(eq(plantillaCorreo.clave, clave)).limit(1);
    return f ? toPlantilla(f.p, f.nombre ?? null) : null;
  }

  async guardar(datos: DatosPlantillaCorreo, usuarioId: number, auditoria: AuditoriaPlantillaCorreo): Promise<PlantillaCorreo> {
    const valores = {
      nombre: datos.nombre,
      descripcion: datos.descripcion,
      asunto: datos.asunto,
      cuerpoHtml: datos.cuerpoHtml,
      cuerpoTexto: datos.cuerpoTexto,
      activa: datos.activa ? 1 : 0,
      variables: datos.variables,
      actualizadoPor: usuarioId,
      actualizadoEn: new Date()
    };
    await this.db.transaction(async (tx) => {
      await tx
        .insert(plantillaCorreo)
        .values({ clave: datos.clave, ...valores })
        .onDuplicateKeyUpdate({ set: valores });
      const [fila] = await tx.select({ id: plantillaCorreo.id }).from(plantillaCorreo).where(eq(plantillaCorreo.clave, datos.clave)).limit(1);
      await tx.insert(auditoriaLog).values({ ...auditoria, entidadId: fila!.id });
    });
    return (await this.buscarPorClave(datos.clave)) as PlantillaCorreo;
  }

  async registrarAuditoria(auditoria: RegistroAuditoria): Promise<void> {
    await this.db.insert(auditoriaLog).values(auditoria);
  }
}
