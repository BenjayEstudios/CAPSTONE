import type { EstadoTrabajoFallido, NombreCola, TrabajoFallido } from "../entities/trabajo-fallido.entity.js";
import type { RegistroAuditoria } from "./proveedor.repository.js";

export interface NuevoTrabajoFallido {
  cola: NombreCola;
  nombre: string;
  datos: Record<string, unknown>;
  error: string;
  intentos: number;
}

// Puerto de persistencia de trabajo_fallido (KAN-237): los trabajos de la
// cola que agotaron sus reintentos.
export interface TrabajoFallidoRepository {
  registrar(t: NuevoTrabajoFallido, ahora: Date): Promise<number>;
  buscarPorId(id: number): Promise<TrabajoFallido | null>;
  listar(f: { estado?: EstadoTrabajoFallido; cola?: NombreCola; pagina: number; tamano: number }): Promise<{ items: TrabajoFallido[]; total: number }>;
  contarPorEstado(): Promise<Partial<Record<EstadoTrabajoFallido, number>>>;
  /**
   * Cambia el estado solo si hoy esta en uno de `desde` (UPDATE condicional:
   * dos admins no reintentan la misma fila a la vez). Con auditoria, en la
   * misma transaccion. Devuelve si cambio.
   */
  cambiarEstado(
    id: number,
    desde: EstadoTrabajoFallido[],
    cambio: { estado: EstadoTrabajoFallido; usuarioId?: number | null; sumarReintento?: boolean; ahora: Date },
    auditoria?: RegistroAuditoria
  ): Promise<boolean>;
  /** El reintento volvio a agotar sus intentos: vuelve a "pendiente" con el error nuevo. */
  fallarOtraVez(id: number, error: string, intentos: number, ahora: Date): Promise<void>;
}
