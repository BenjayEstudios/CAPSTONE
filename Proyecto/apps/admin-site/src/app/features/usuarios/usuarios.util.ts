import { EstadoUsuario, MfaEstado, OrdenUsuarios } from "../../core/models/usuarios.models";
import { mensajeRut, mensajeTelefono } from "../../shared/validacion/validadores";

export const TAMANOS_PAGINA = [10, 20, 50, 100] as const;
export const TAMANO_POR_DEFECTO = 20;

export const ETIQUETA_ORDEN: Record<OrdenUsuarios, string> = {
  reciente: "Más recientes",
  antiguo: "Más antiguos",
  nombre_asc: "Nombre (A → Z)",
  nombre_desc: "Nombre (Z → A)"
};
export const ORDENES = Object.keys(ETIQUETA_ORDEN) as OrdenUsuarios[];

/** Valores de la URL son entrada del usuario: cualquier cosa fuera de lo permitido vuelve al valor por defecto. */
export function leerOrden(v: string | null): OrdenUsuarios {
  return ORDENES.includes(v as OrdenUsuarios) ? (v as OrdenUsuarios) : "reciente";
}
export function leerTamano(v: string | null): number {
  const n = Number(v);
  return (TAMANOS_PAGINA as readonly number[]).includes(n) ? n : TAMANO_POR_DEFECTO;
}
export function leerPagina(v: string | null): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 100_000) : 1;
}

/** Click repetido en la cabecera "Usuario": A→Z, luego Z→A, luego vuelve a "más recientes". */
export function siguienteOrdenPorNombre(actual: OrdenUsuarios): OrdenUsuarios {
  if (actual === "nombre_asc") return "nombre_desc";
  if (actual === "nombre_desc") return "reciente";
  return "nombre_asc";
}

const numero = (n: number) => n.toLocaleString("es-CL");

/** "Mostrando 21–40 de 1.234" | "… de más de 10.000" (conteo acotado) | "Sin resultados". */
export function resumenResultados(r: { pagina: number; tamano: number; cantidad: number; total: number; totalExacto: boolean }): string {
  if (r.cantidad === 0) return "Sin resultados";
  const desde = (r.pagina - 1) * r.tamano + 1;
  const hasta = desde + r.cantidad - 1;
  const total = r.totalExacto ? numero(r.total) : `más de ${numero(r.total)}`;
  return `Mostrando ${numero(desde)}–${numero(hasta)} de ${total}`;
}

export const ETIQUETA_ESTADO: Record<EstadoUsuario, string> = { invitado: "Invitado", activo: "Activo", suspendido: "Suspendido" };
export const ETIQUETA_MFA: Record<MfaEstado, string> = {
  inactivo: "Desactivado", opcional: "Opcional", pendiente: "Obligatorio (pendiente)", activo: "Activo"
};

export function mensajeErrorUsuario(e: unknown, defecto: string): string {
  const err = e as { status?: number; error?: { error?: { message?: string } } };
  if (err?.status === 0) return "No hay conexión con el servidor.";
  return err?.error?.error?.message ?? defecto;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface CamposUsuario {
  nombre: string;
  email: string;
  rolId: string;
  organizacionId: string;
  /** Solo al crear (el backend no permite cambiar el RUT despues). */
  rut?: string;
  telefono?: string;
}
export type CampoUsuario = keyof CamposUsuario;
export type ErroresUsuario = Partial<Record<CampoUsuario, string>>;

/**
 * Error de cada campo del formulario crear/editar (vacio = valido). RUT y
 * telefono usan las mismas reglas que el backend (@cotizapp/reglas-cuenta):
 * RUT con digito verificador y telefono chileno de 9 digitos, ambos opcionales.
 */
export function erroresFormulario(v: CamposUsuario, conEmail: boolean): ErroresUsuario {
  const e: ErroresUsuario = {};
  if (!v.nombre.trim()) e.nombre = "El nombre es obligatorio.";
  if (conEmail) {
    if (!v.email.trim()) e.email = "El email es obligatorio.";
    else if (!EMAIL.test(v.email.trim())) e.email = "Ingresa un email válido.";
  }
  if (!v.rolId) e.rolId = "Selecciona un rol.";
  if (!v.organizacionId) e.organizacionId = "Selecciona una organización.";
  const rut = conEmail ? mensajeRut(v.rut ?? "") : null;
  if (rut) e.rut = rut;
  const telefono = mensajeTelefono(v.telefono ?? "");
  if (telefono) e.telefono = telefono;
  return e;
}

/** Primer error del formulario, en el orden de los campos (null = valido). */
export function validarFormulario(v: CamposUsuario, conEmail: boolean): string | null {
  return Object.values(erroresFormulario(v, conEmail))[0] ?? null;
}
