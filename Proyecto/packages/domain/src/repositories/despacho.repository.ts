import type { DestinatarioCourier, EnvioCourier, LugarCourier } from "../services/servicio-courier.js";
import type { RegistroAuditoria } from "./proveedor.repository.js";

/** Lo que hace falta para crear un envio de despacho en el courier (KAN-215). */
export interface DatosEnvioCourier {
  envioId: number;
  ordenId: number;
  ordenCodigo: string;
  proveedorId: number;
  modalidad: "despacho" | "retiro";
  /** Bodega del proveedor (su direccion, o su primer punto de retiro activo). null si no tiene. */
  origen: LugarCourier | null;
  /** Direccion de entrega del envio; null si es retiro. */
  destino: LugarCourier | null;
  destinatario: DestinatarioCourier | null;
  /** Suma de cajas de las lineas del envio. */
  cajas: number;
  /** subtotal del envio (valor declarado). */
  subtotal: number;
}

/** Envio creado en el courier, guardado en auditoria_log (sin tabla propia: sin migracion). */
export interface EnvioCourierRegistrado extends EnvioCourier {
  envioId: number;
  creadoEn: Date;
}

// Lecturas para el courier y registro de los envios creados. Los envios del
// courier se guardan como filas de auditoria_log (entidad "orden_envio",
// accion "editar", datosDespues.operacion = "crear_envio_courier") mientras
// no haya columnas propias.
export interface DespachoRepository {
  /** Comuna por id; null si no existe. */
  comuna(id: number): Promise<LugarCourier | null>;
  /** Comuna de la bodega del proveedor (ver DatosEnvioCourier.origen); null si no es proveedor o no tiene direccion. */
  origenProveedor(proveedorId: number): Promise<LugarCourier | null>;
  datosEnvio(envioId: number): Promise<DatosEnvioCourier | null>;
  /** El ultimo envio de courier registrado para ese envio; null si no hay. */
  envioCourier(envioId: number): Promise<EnvioCourierRegistrado | null>;
  registrarEnvioCourier(registro: RegistroAuditoria): Promise<void>;
}
