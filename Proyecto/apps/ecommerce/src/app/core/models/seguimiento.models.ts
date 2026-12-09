/** Estado del envio en el courier (KAN-215). */
export type EstadoCourier = "creado" | "retirado" | "en_transito" | "en_reparto" | "entregado" | "incidencia" | "desconocido";

/** GET /ordenes/envios/:id/seguimiento. */
export interface SeguimientoEnvio {
  envioId: number;
  ordenId: number;
  courier: string;
  codigoSeguimiento: string;
  etiquetaUrl: string | null;
  creadoEn: string;
  estado: EstadoCourier;
  detalle: string | null;
  actualizadoEn: string | null;
}

export const ETIQUETAS_COURIER: Record<EstadoCourier, string> = {
  creado: "Envío creado",
  retirado: "Retirado en bodega",
  en_transito: "En tránsito",
  en_reparto: "En reparto",
  entregado: "Entregado",
  incidencia: "Con incidencia",
  desconocido: "Sin información"
};
