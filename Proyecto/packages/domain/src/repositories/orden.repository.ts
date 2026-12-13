import type { Orden, OrdenEstado, PagoMedio } from "../entities/orden.entity.js";
import type { OrdenEnvio, OrdenEnvioEstado, OrdenEnvioModalidad } from "../entities/orden-envio.entity.js";
import type { MotivoAnulacion, OrdenLinea } from "../entities/orden-linea.entity.js";
import type { RegistroAuditoria } from "./proveedor.repository.js";
import { PASARELAS_PAGO, type CodigoPasarela } from "../services/pasarela-pago.js";

export type AlcanceOrdenes =
  | { tipo: "todas" }
  | { tipo: "cliente"; usuarioId: number }
  | { tipo: "proveedor"; proveedorId: number };

/** Punto de retiro de un envio con modalidad retiro (detalle de la orden, KAN-96). */
export interface PuntoRetiroInfo {
  id: number;
  nombre: string;
  horario: string | null;
  direccion: string;
}

export interface EnvioConLineas extends OrdenEnvio {
  proveedorNombre: string;
  lineas: OrdenLinea[];
  /** Solo en el detalle (con lineas) y si el envio es retiro; si no, null o ausente. */
  puntoRetiro?: PuntoRetiroInfo | null;
  /** Solo en el detalle: la calificacion que el comprador dejo al envio (KAN-99). */
  calificacion?: { puntaje: number; comentario: string | null; creadaEn: Date } | null;
  /**
   * Solo en el detalle: el envio creado en el courier al despacharlo (KAN-215),
   * o null si no se despacho por courier. Asi el cliente sabe si tiene sentido
   * pedir GET /ordenes/envios/:id/seguimiento.
   */
  courier?: { courier: string; codigoSeguimiento: string } | null;
}

export interface DireccionEntregaInfo {
  calle: string;
  numero: string | null;
  complemento: string | null;
  referencia: string | null;
  comunaNombre: string;
  regionNombre: string;
}

export const PASARELAS_ORDEN = PASARELAS_PAGO;
export type PasarelaOrden = CodigoPasarela;

/**
 * Pasarela con la que se pago o se inicio el pago de la orden (para nombrar el
 * medio de pago: "Tarjeta (Webpay)", "Tarjeta (PayPal)", "Tarjeta (pago de
 * prueba)"). Primero la que quedo registrada al confirmar o anular
 * (auditoria_log, datosDespues.pasarela); si no hay, se deduce de la forma de
 * referencia_pasarela: token de 64 hex = Webpay, id de 17 caracteres = PayPal,
 * "sim-<uuid>" = la pasarela simulada (PasarelaSimulada). null si el medio no
 * es tarjeta (transferencia, linea de credito), si no hay pago o si la
 * referencia no se reconoce (ej. "SIM-CM-10009" de datos antiguos). Nunca se
 * usa la pasarela configurada hoy como respaldo: una orden vieja no se pago
 * necesariamente con ella, y los clientes ya muestran "Tarjeta de credito o
 * debito" cuando no hay dato.
 */
export function pasarelaDeOrden(
  orden: Pick<Orden, "medioPago" | "referenciaPasarela">,
  registrada: string | null
): PasarelaOrden | null {
  if (orden.medioPago !== null && orden.medioPago !== "tarjeta") return null;
  if (registrada && (PASARELAS_ORDEN as readonly string[]).includes(registrada)) return registrada as PasarelaOrden;
  const ref = orden.referenciaPasarela;
  if (!ref) return null;
  if (/^sim-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(ref)) return "simulada";
  if (/^[0-9a-f]{64}$/i.test(ref)) return "webpay";
  if (/^[0-9A-Z]{17}$/.test(ref)) return "paypal";
  return null;
}

export interface OrdenCompleta {
  orden: Orden;
  /** Ver pasarelaDeOrden. */
  pasarela: PasarelaOrden | null;
  /** Solo los envios dentro del alcance (proveedor: los suyos). */
  envios: EnvioConLineas[];
  clienteNombre: string;
  organizacionNombre: string;
  direccionEntrega: DireccionEntregaInfo | null;
}

export interface FiltrosOrdenes {
  alcance: AlcanceOrdenes;
  /** Estado de la orden (cliente/todas) o del envio (proveedor). */
  estado?: string;
  pagina: number;
  tamano: number;
}

export interface EntregadoProveedor {
  /** Inicio del plazo: orden.pagado_en, o creada_en si aun no hay fecha de pago. */
  inicio: Date;
  fin: Date;
  plazoHoras: number | null;
}

export interface ContextoCambioEnvio {
  envio: OrdenEnvio;
  orden: Orden;
  /** Todos los envios de la orden (incluido el que cambia). */
  hermanos: OrdenEnvio[];
  /** Envios ya entregados del proveedor (sin el actual), para recalcular entregas_a_tiempo_pct. */
  entregadosProveedor: () => Promise<EntregadoProveedor[]>;
}

export interface PlanCambioEnvio {
  estadoEnvio: OrdenEnvioEstado;
  estadoOrden: OrdenEstado;
  /** null = no tocar organizacion.entregas_a_tiempo_pct. */
  entregasATiempoPct: number | null;
  auditoria: RegistroAuditoria[];
}

/**
 * Un envio del proveedor visto como orden de venta (KAN-105): solo su tramo
 * (sus lineas y su monto), nunca el resto de la orden.
 */
export interface VentaProveedor {
  envioId: number;
  ordenId: number;
  folio: string;
  /** Organizacion compradora (filtro "cliente"). */
  clienteId: number;
  /** Nombre de fantasia de la organizacion compradora (o su razon social). */
  cliente: string;
  modalidad: OrdenEnvioModalidad;
  /** Comuna de la direccion de entrega (despacho) o del punto de retiro. */
  comuna: string | null;
  /** Fecha de pago de la orden (o de creacion si no la tiene). */
  fecha: Date;
  /** Lineas vigentes (sin las anuladas). */
  lineas: number;
  /** Cajas de las lineas vigentes. */
  cajas: number;
  /** Lineas anuladas por el proveedor. */
  lineasAnuladas: number;
  /** Subtotal del envio + su costo de despacho. */
  monto: number;
  estado: OrdenEnvioEstado;
  ordenEstado: OrdenEstado;
}

export interface FiltrosVentas {
  proveedorId: number;
  estado?: OrdenEnvioEstado;
  /** Fecha de pago (o creacion) >= desde. */
  desde?: Date;
  /** Fecha de pago (o creacion) < hastaExclusivo. */
  hastaExclusivo?: Date;
  clienteId?: number;
  comuna?: string;
  folio?: string;
  /** Folio, cliente o nombre de un producto del envio. */
  q?: string;
  pagina: number;
  tamano: number;
}

/** Opciones de los filtros de Ordenes de venta: clientes y comunas con ventas del proveedor. */
export interface FacetasVentas {
  clientes: Array<{ id: number; nombre: string }>;
  comunas: string[];
}

/** Badge y aviso de nueva orden del panel del proveedor (2026-12-12). */
export interface ResumenVentasProveedor {
  porDespachar: number;
  enPreparacion: number;
  /** La venta pagada mas reciente (el mayor envio), para avisar que llego una nueva. */
  ultima: { envioId: number; ordenId: number; folio: string; cliente: string; fecha: Date } | null;
}

/** Fila de auditoria_log de un envio, para el historial del detalle. */
export interface EventoEnvio {
  creadoEn: Date;
  usuarioNombre: string | null;
  datosAntes: unknown;
  datosDespues: unknown;
}

/** Documento tributario de la orden visto desde un envio. */
export interface DocumentoDeVenta {
  id: number;
  tipoDte: number;
  folio: number;
  total: number;
  ordenEnvioId: number | null;
  emitidoEn: Date;
}

/** Lo que el detalle de una venta agrega a la orden (2026-12-12). */
export interface ExtrasVentaProveedor {
  cliente: {
    organizacionId: number;
    nombre: string;
    razonSocial: string;
    rut: string;
    email: string | null;
    telefono: string | null;
    /** Usuario que hizo la compra. */
    contactoNombre: string;
    contactoEmail: string;
    contactoTelefono: string | null;
  };
  /** Auditoria del envio (cambios de estado, anulaciones, courier, correos), del mas antiguo al mas nuevo. */
  eventos: EventoEnvio[];
  /** Documentos de la orden: los del envio y los de la orden completa (boleta o factura). */
  documentos: DocumentoDeVenta[];
  /** Cuantos envios tiene la orden (si hay mas de uno, el total de la boleta no es del proveedor). */
  enviosEnOrden: number;
  liquidacion: { id: number; estado: string } | null;
}

export interface ContextoAnulacion {
  envio: OrdenEnvio;
  orden: Orden;
  lineas: OrdenLinea[];
  hermanos: OrdenEnvio[];
}

export interface PlanAnulacion {
  lineasIds: number[];
  motivo: MotivoAnulacion;
  detalle: string | null;
  subtotal: number;
  comisionMonto: number;
  /** Diferencia de comision que se resta de orden.comision_total. */
  comisionRestada: number;
  estadoEnvio: OrdenEnvioEstado;
  estadoOrden: OrdenEstado;
  auditoria: RegistroAuditoria[];
}

/**
 * Una organizacion compradora vista por un proveedor (KAN-106). Cuenta solo
 * las ordenes en las que hay un envio de ese proveedor.
 */
export interface ClienteDeProveedor {
  organizacionId: number;
  nombreFantasia: string | null;
  razonSocial: string;
  rut: string;
  giro: string | null;
  email: string | null;
  telefono: string | null;
  /** Comuna de la direccion de la organizacion, o de su ultima entrega con este proveedor. */
  comuna: string | null;
  /** Ordenes pagadas (sin pendiente_pago ni reembolsada). */
  ordenes: number;
  /** Ordenes esperando pago (pendiente_pago sin pago fallido). */
  pendientes: number;
  /** Suma de los envios no cancelados del proveedor en las ordenes pagadas. */
  monto: number;
  primeraCompra: Date | null;
  ultimaCompra: Date | null;
}

/** Resultado del pago que se persiste en la orden (KAN-95). */
export interface ResultadoPagoOrden {
  aprobado: boolean;
  medioPago: PagoMedio;
  referencia: string;
}

export interface OrdenRepository {
  /** Orden por su token de pasarela (orden.referencia_pasarela); null si no hay. */
  buscarPorReferenciaPasarela(referencia: string): Promise<Orden | null>;
  /** Guarda el token de la transaccion recien iniciada (un reintento lo reemplaza). */
  registrarInicioPago(ordenId: number, referencia: string): Promise<void>;
  /**
   * Transaccion: bloquea la orden (FOR UPDATE) y, solo si sigue
   * pendiente_pago, aplica el resultado (aprobado: estado pagada, estado_pago
   * pagado, medio, pagado_en; rechazado: estado_pago fallido) y la auditoria.
   * Devuelve false si la orden ya no estaba pendiente (retorno repetido).
   */
  registrarResultadoPago(ordenId: number, resultado: ResultadoPagoOrden, auditoria: RegistroAuditoria): Promise<boolean>;
  listar(f: FiltrosOrdenes): Promise<{ items: OrdenCompleta[]; total: number }>;
  /** null si no existe o queda fuera del alcance. */
  buscarPorId(id: number, alcance: AlcanceOrdenes): Promise<OrdenCompleta | null>;
  /**
   * Envios del proveedor de ordenes ya pagadas (sin pendiente_pago), del mas
   * reciente al mas antiguo, con el conteo por estado del envio (sin el filtro).
   */
  ventasDeProveedor(f: FiltrosVentas): Promise<{ items: VentaProveedor[]; total: number; conteo: Partial<Record<OrdenEnvioEstado, number>> }>;
  /**
   * Organizaciones que le compraron al proveedor (al menos una orden pagada o
   * esperando pago), de la que mas compro a la que menos.
   */
  clientesDeProveedor(proveedorId: number, p: { pagina: number; tamano: number }): Promise<{ items: ClienteDeProveedor[]; total: number }>;
  /** Envio (sin alcance) para validar propiedad antes de operar; null si no existe. */
  buscarEnvio(id: number): Promise<OrdenEnvio | null>;
  /**
   * Transaccion: bloquea el envio y la orden (FOR UPDATE), ejecuta `planificar` y persiste
   * estado del envio, estado de la orden, entregas_a_tiempo_pct del proveedor y auditoria.
   */
  cambiarEstadoEnvio(envioId: number, planificar: (ctx: ContextoCambioEnvio) => Promise<PlanCambioEnvio>): Promise<void>;
  /** Opciones de los filtros de Ordenes de venta (2026-12-12). */
  facetasVentas(proveedorId: number): Promise<FacetasVentas>;
  /** Conteos para el badge y la ultima venta para el aviso (2026-12-12). */
  resumenVentas(proveedorId: number): Promise<ResumenVentasProveedor>;
  /** Contacto, historial, documentos y liquidacion de un envio (2026-12-12). */
  extrasVenta(envioId: number): Promise<ExtrasVentaProveedor>;
  /**
   * Transaccion: bloquea el envio y la orden (FOR UPDATE), ejecuta `planificar`
   * y persiste las lineas anuladas, el subtotal y la comision del envio, su
   * estado, el estado y la comision total de la orden, y la auditoria.
   */
  anularLineas(envioId: number, planificar: (ctx: ContextoAnulacion) => Promise<PlanAnulacion>): Promise<void>;
  /** Una fila de auditoria_log fuera de una transaccion (correo enviado o fallido). */
  registrarAuditoria(registro: RegistroAuditoria): Promise<void>;
}
