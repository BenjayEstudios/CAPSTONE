import type { OrganizacionEstado } from "../entities/organizacion.entity.js";
import type { UsuarioEstado } from "../entities/usuario.entity.js";
import type { PerfilCuentaDto } from "../dtos/perfil.dto.js";
import type { RegistroAuditoria } from "./proveedor.repository.js";

// Datos de una cuenta nueva: organizacion + su primer usuario, que se crean
// juntos en una transaccion (registro de comprador o proveedor).
export interface NuevaCuenta {
  organizacion: {
    tipo: "cliente" | "proveedor";
    razonSocial: string;
    rut: string;
    nombreFantasia: string | null;
    giro: string | null;
    emailContacto: string;
    telefono: string | null;
    estado: OrganizacionEstado;
  };
  usuario: {
    nombre: string;
    email: string;
    rut: string | null;
    telefono: string | null;
    hashClave: string;
    estado: UsuarioEstado;
  };
  /** Codigo del rol del usuario (ej. "comprador", "proveedor"). */
  rolCodigo: string;
}

/** Cambios ya validados de "Mi perfil" (solo lo que cambia). */
export interface CambiosPerfilCuenta {
  usuario?: { nombre?: string; telefono?: string | null };
  organizacion?: {
    razonSocial?: string;
    rut?: string;
    nombreFantasia?: string | null;
    giro?: string | null;
    telefono?: string | null;
  };
  /** Direccion principal nueva: se inserta una fila (nunca pisa la anterior). */
  direccion?: { comunaId: number; calle: string; numero: string | null; complemento: string | null; referencia: string | null };
}

export type ResultadoCrearCuenta =
  | { ok: true; usuarioId: number; organizacionId: number }
  | { ok: false; conflicto: "email" | "rut" | "rol_inexistente" };

// Puerto de alta de cuentas y cambio de clave. Implementacion en
// @cotizapp/infrastructure (DrizzleCuentaRepository).
export interface CuentaRepository {
  /** Crea organizacion + usuario en una transaccion. Si el email o el RUT ya existen, no crea nada. */
  crear(cuenta: NuevaCuenta): Promise<ResultadoCrearCuenta>;
  /** Cambia la clave; si viene auditoria, la fila de auditoria_log va en la misma transaccion. */
  actualizarClave(usuarioId: number, hashClave: string, auditoria?: RegistroAuditoria): Promise<void>;
  /** Fila suelta de auditoria_log (ej. solicitud de recuperacion de clave). */
  registrarAuditoria(auditoria: RegistroAuditoria): Promise<void>;
  /** "Mi perfil": usuario, su organizacion y sus direcciones (principal primero). null si no existe. */
  perfil(usuarioId: number): Promise<PerfilCuentaDto | null>;
  /**
   * Aplica los cambios del perfil y sus filas de auditoria en una
   * transaccion. conflicto "rut": otra organizacion ya tiene ese RUT.
   */
  actualizarPerfil(
    usuarioId: number,
    organizacionId: number,
    cambios: CambiosPerfilCuenta,
    auditorias: RegistroAuditoria[]
  ): Promise<{ ok: true } | { ok: false; conflicto: "rut" }>;
  /** Inicio del enrolamiento: guarda el secreto TOTP cifrado con mfa_estado = pendiente. */
  guardarSecretoMfaPendiente(usuarioId: number, secretoCifrado: string): Promise<void>;
  /** Fin del enrolamiento (el primer codigo calzo): mfa_estado = activo. */
  activarMfa(usuarioId: number): Promise<void>;
}
