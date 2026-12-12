// "Mi perfil" (2026-12-12): GET/PATCH /cuenta/perfil y POST /cuenta/contrasena.
// Espejo de PerfilCuentaDto (packages/domain/src/dtos/perfil.dto.ts).

export interface DireccionCuenta {
  id: number;
  calle: string;
  numero: string | null;
  complemento: string | null;
  referencia: string | null;
  comunaId: number;
  comuna: string;
  region: string;
}

export interface PerfilCuenta {
  usuario: { id: number; nombre: string; email: string; rut: string | null; telefono: string | null };
  organizacion: {
    id: number;
    tipo: "cliente" | "proveedor" | "interna";
    estado: string;
    razonSocial: string;
    rut: string;
    nombreFantasia: string | null;
    giro: string | null;
    telefono: string | null;
    emailContacto: string | null;
    /** Solo tipo cliente: el proveedor edita su empresa en /proveedor/perfil. */
    editable: boolean;
  };
  direccion: DireccionCuenta | null;
  direcciones: Array<DireccionCuenta & { principal: boolean }>;
}

/** PATCH /cuenta/perfil: todo opcional; null borra un campo opcional. */
export interface CambiosPerfilCuenta {
  nombre?: string;
  telefono?: string | null;
  empresa?: {
    razonSocial?: string;
    rut?: string;
    nombreFantasia?: string | null;
    giro?: string | null;
    telefono?: string | null;
  };
  direccion?: { comunaId: number; calle: string; numero?: string | null; complemento?: string | null; referencia?: string | null };
}
