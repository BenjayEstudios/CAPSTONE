// Puerto de courier (KAN-215): cotizar, crear el envio y seguirlo en un
// courier externo. Mismo patron que PasarelaPago: adaptadores en
// @cotizapp/infrastructure (CourierSimulado para la demo; Enviame, el
// agregador que incluye a Blue Express como carrier "BLX", listo para
// conectarse con credenciales). Ver docs/negocio/LOGISTICA-BLUE-EXPRESS.md.

/** Comuna de origen o destino. `codigo` es el codigo CUT (lo que pide Enviame como place_code). */
export interface LugarCourier {
  comunaId: number;
  comuna: string;
  comunaCodigo: string;
  regionCodigo: string;
}

export interface SolicitudCotizacionCourier {
  origen: LugarCourier;
  destino: LugarCourier;
  /** Cajas del envio (minimo 1). */
  bultos: number;
  /** Peso total en kg. */
  pesoKg: number;
}

export interface CotizacionCourier {
  /** Carrier que haria el despacho (ej. "BLX" en Enviame, "SIMULADO"). */
  courier: string;
  servicio: string;
  /** CLP, entero. */
  tarifa: number;
  plazoHoras: number;
}

export interface DestinatarioCourier {
  nombre: string;
  email: string | null;
  telefono: string | null;
  /** Calle, numero y complemento en una linea. */
  direccion: string;
  referencia: string | null;
}

export interface SolicitudEnvioCourier extends SolicitudCotizacionCourier {
  /** Referencia propia, unica por envio (ej. "CM-90012-E21"): Enviame la guarda como imported_id. */
  referencia: string;
  destinatario: DestinatarioCourier;
  /** Para el contenido declarado (ej. "Insumos de alimentos, 4 cajas"). */
  descripcion: string;
  /** Valor declarado en CLP. */
  valorDeclarado: number;
}

export interface EnvioCourier {
  courier: string;
  /** Codigo que ve el comprador (numero de seguimiento del carrier). */
  codigoSeguimiento: string;
  /** Id del envio en el courier, para consultar el seguimiento (en el simulado, el mismo codigo). */
  idExterno: string;
  etiquetaUrl: string | null;
}

export const ESTADOS_COURIER = ["creado", "retirado", "en_transito", "en_reparto", "entregado", "incidencia", "desconocido"] as const;
export type EstadoCourier = (typeof ESTADOS_COURIER)[number];

export interface SeguimientoCourier {
  estado: EstadoCourier;
  /** Texto del courier (ej. "En transito"). */
  detalle: string | null;
  actualizadoEn: Date | null;
}

export interface ServicioCourier {
  /** Nombre corto para la auditoria ("simulado", "enviame"). */
  readonly nombre: string;
  /** Cotizacion referencial. Lanza si el courier no responde o no cubre la ruta. */
  cotizar(solicitud: SolicitudCotizacionCourier): Promise<CotizacionCourier>;
  /** Crea el envio (y su etiqueta si el courier la entrega). Lanza si el courier lo rechaza. */
  crearEnvio(solicitud: SolicitudEnvioCourier): Promise<EnvioCourier>;
  /** Estado actual del envio por su idExterno. */
  seguimiento(idExterno: string): Promise<SeguimientoCourier>;
}
