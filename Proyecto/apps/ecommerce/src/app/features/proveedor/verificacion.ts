import { AlertasProveedor } from "../../core/proveedor/panel-proveedor.service";

export interface Verificacion {
  texto: string;
  tono: "ok" | "aviso";
}

/**
 * Estado real de la cuenta para la insignia del panel y del perfil: "Cuenta
 * verificada" solo si la cuenta esta activa y los tres documentos exigidos
 * estan aprobados y vigentes. Antes decia "verificada" siempre, aunque los
 * documentos estuvieran en revision.
 */
export function verificacionCuenta(
  estadoCuenta: "activa" | "en_revision" | "suspendida",
  documentos: AlertasProveedor["documentos"] | null
): Verificacion {
  if (estadoCuenta === "en_revision") return { texto: "Cuenta en revisión", tono: "aviso" };
  if (estadoCuenta === "suspendida") return { texto: "Cuenta suspendida", tono: "aviso" };
  if (documentos === null) return { texto: "Cuenta activa", tono: "ok" };
  if (documentos.some((d) => d.estado === "falta" || d.estado === "vencido" || d.revision === "rechazado")) {
    return { texto: "Cuenta activa · documentos por regularizar", tono: "aviso" };
  }
  if (documentos.some((d) => d.revision !== "aprobado")) return { texto: "Cuenta activa · documentos en revisión", tono: "aviso" };
  return { texto: "Cuenta verificada", tono: "ok" };
}
