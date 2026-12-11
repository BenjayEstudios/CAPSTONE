// Contrato de /auth/* (apps/backend, KAN-144). Ver apps/backend/README.md.

export type NivelPermiso = "ninguno" | "parcial" | "total";
export type TipoOrganizacion = "cliente" | "proveedor" | "interna";
export type EstadoOrganizacion = "activa" | "en_revision" | "suspendida";

export interface OrganizacionSesion {
  id: number;
  nombre: string;
  tipo: TipoOrganizacion;
  /**
   * KAN-259: un proveedor "en_revision" entra con el panel restringido
   * (documentos y perfil). Una sesion guardada antes de KAN-259 no lo trae:
   * se trata como activa hasta que GET /auth/me la refresca.
   */
  estado: EstadoOrganizacion;
}

export interface UsuarioSesion {
  id: number;
  nombre: string;
  email: string;
  organizacionId: number;
  rol: string;
  permisos: Record<string, NivelPermiso>;
  organizacion: OrganizacionSesion;
}

export interface LoginResponse {
  token: string;
  usuario: UsuarioSesion;
}

// Solo los internos con 2FA reciben esto; el ecommerce no los deja entrar.
export interface MfaRequeridoResponse {
  mfaRequerido: true;
  enrolar: boolean;
  desafio: string;
}

export interface EmpresaRegistro {
  razonSocial: string;
  rut: string;
  nombreFantasia?: string;
  giro?: string;
}

export interface RegistroCompradorRequest {
  nombre: string;
  email: string;
  clave: string;
  rut: string;
  telefono?: string;
  empresa?: EmpresaRegistro;
}

// POST /auth/registro/proveedor (KAN-100): el proveedor siempre es empresa.
export interface RegistroProveedorRequest {
  nombre: string;
  email: string;
  clave: string;
  rut?: string;
  telefono?: string;
  empresa: EmpresaRegistro & { telefono?: string };
}

export interface RegistroProveedorResponse {
  organizacionId: number;
  estado: "en_revision";
  mensaje: string;
}

// GET /auth/me: desde KAN-259 trae la organizacion con su estado; un backend
// anterior la omitia (entonces se conserva la guardada).
export type MeResponse = Omit<UsuarioSesion, "organizacion"> & { organizacion?: OrganizacionSesion };

export interface ApiErrorBody {
  error?: { code?: string; message?: string };
}
