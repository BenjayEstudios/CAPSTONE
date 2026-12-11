import type { PlantillaCorreo, VariablePlantillaCorreo } from "../entities/plantilla-correo.entity.js";
import type { RegistroAuditoria } from "./proveedor.repository.js";

/** Contenido que se escribe al guardar (crea la fila si no existe). */
export interface DatosPlantillaCorreo {
  clave: string;
  nombre: string;
  descripcion: string | null;
  asunto: string;
  cuerpoHtml: string;
  cuerpoTexto: string | null;
  activa: boolean;
  variables: VariablePlantillaCorreo[];
}

/** Auditoria sin entidadId: el repositorio pone el id de la fila. */
export type AuditoriaPlantillaCorreo = Omit<RegistroAuditoria, "entidadId">;

// Puerto de persistencia de las plantillas de correo (KAN-234).
export interface PlantillaCorreoRepository {
  listar(): Promise<PlantillaCorreo[]>;
  buscarPorClave(clave: string): Promise<PlantillaCorreo | null>;
  /** Inserta o reemplaza por clave y escribe la auditoria en la MISMA transaccion. */
  guardar(datos: DatosPlantillaCorreo, usuarioId: number, auditoria: AuditoriaPlantillaCorreo): Promise<PlantillaCorreo>;
  /** Auditoria de un correo de prueba (no cambia la plantilla). */
  registrarAuditoria(auditoria: RegistroAuditoria): Promise<void>;
}
