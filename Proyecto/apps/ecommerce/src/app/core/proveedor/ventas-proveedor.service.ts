import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../api/api.client";
import { DireccionEntrega } from "../models/checkout.models";

// Ordenes de venta del proveedor (KAN-105): sus envios (su tramo de cada
// orden pagada) y el cambio de estado de cada uno. Tus clientes (KAN-106).

export type EstadoEnvio = "por_despachar" | "en_preparacion" | "listo_retiro" | "despachado" | "entregado" | "cancelado";

/** GET /proveedor/ventas: un envio del proveedor. */
export interface VentaProveedor {
  envioId: number;
  ordenId: number;
  folio: string;
  /** Organizacion compradora (filtro "cliente"). Opcional: antes del 12-12 no venia. */
  clienteId?: number;
  cliente: string;
  modalidad: "despacho" | "retiro";
  comuna: string | null;
  fecha: string;
  /** Lineas y cajas vigentes (sin las anuladas). */
  lineas: number;
  cajas: number;
  /** Lineas anuladas por el proveedor (2026-12-12). */
  lineasAnuladas?: number;
  monto: number;
  estado: EstadoEnvio;
  ordenEstado: string;
  /** Siguiente paso hacia la entrega; null si ya termino. */
  siguiente: EstadoEnvio | null;
}

/** Filtros de Ordenes de venta (2026-12-12); todos opcionales. Fechas AAAA-MM-DD. */
export interface FiltrosVentas {
  estado?: EstadoEnvio | null;
  desde?: string | null;
  hasta?: string | null;
  cliente?: number | null;
  comuna?: string | null;
  folio?: string | null;
  q?: string | null;
}

export interface PaginaVentas {
  items: VentaProveedor[];
  conteo: Partial<Record<EstadoEnvio, number>>;
  /** Opciones de los filtros de cliente y comuna. */
  facetas?: { clientes: Array<{ id: number; nombre: string }>; comunas: string[] };
  pagina: number;
  tamano: number;
  total: number;
  totalPaginas: number;
}

/** GET /proveedor/ventas/resumen: badge y aviso de nueva orden. */
export interface ResumenVentas {
  porDespachar: number;
  enPreparacion: number;
  pendientes: number;
  ultima: { envioId: number; ordenId: number; folio: string; cliente: string; fecha: string } | null;
}

export type MotivoAnulacion = "sin_stock" | "producto_danado" | "error_precio" | "otro";

export interface LineaVenta {
  id: number;
  ofertaId: number;
  productoId: number;
  nombreProducto: string;
  formato: string | null;
  precioUnitario: number;
  cantidad: number;
  totalLinea: number;
  anulada: { en: string; motivo: MotivoAnulacion; motivoTexto: string; detalle: string | null } | null;
}

export interface EventoVenta {
  fecha: string;
  tipo: "creada" | "pagada" | "estado" | "anulacion" | "courier" | "correo" | "calificacion";
  estado?: EstadoEnvio;
  texto: string;
  usuario: string | null;
}

/** GET /proveedor/ventas/:envioId (2026-12-12): el detalle completo de la parte del proveedor. */
export interface DetalleVenta {
  envioId: number;
  ordenId: number;
  folio: string;
  estado: EstadoEnvio;
  ordenEstado: string;
  estadoPago: string;
  modalidad: "despacho" | "retiro";
  plazoHoras: number | null;
  creadaEn: string;
  pagadoEn: string | null;
  actualizadoEn: string;
  requiereFactura: boolean;
  siguiente: EstadoEnvio | null;
  puedeAnular: boolean;
  cliente: {
    organizacionId: number;
    nombre: string;
    razonSocial: string;
    rut: string;
    email: string | null;
    telefono: string | null;
    contacto: { nombre: string; email: string; telefono: string | null };
  };
  direccionEntrega: DireccionEntrega | null;
  puntoRetiro: { id: number; nombre: string; horario: string | null; direccion: string } | null;
  courier: { courier: string; codigoSeguimiento: string } | null;
  lineas: LineaVenta[];
  montos: {
    productos: number;
    anulado: number;
    despacho: number;
    despachoDevuelto: number;
    comisionPct: string | number | null;
    comision: number;
    recibes: number;
    liquidacion: { id: number; estado: string } | null;
  };
  documentos: Array<{ id: number; tipoDte: number; tipoNombre: string; folio: number; total: number | null; emitidoEn: string; pdfUrl: string | null }>;
  historial: EventoVenta[];
  calificacion: { puntaje: number; comentario: string | null; creadaEn: string } | null;
}

/** POST /proveedor/ventas/:envioId/anular. */
export interface ResultadoAnulacion {
  envioId: number;
  ordenId: number;
  folio: string;
  estado: EstadoEnvio;
  ordenEstado: string;
  lineasAnuladas: number[];
  monto: number;
  despachoDevuelto: number;
  subtotal: number;
  comision: number;
  reembolso: {
    resultado: "ok" | "error" | "omitido";
    notaCredito: { id: number; folio: number; total: number } | null;
    devolucionPasarela: "ok" | "error" | "no_integrada" | null;
    error?: string;
  };
  correo: "ok" | "error" | "omitido";
}

export type Recompra = "Por pagar" | "Primera vez" | "Semanal" | "Quincenal" | "Mensual" | "Esporádica";

/** GET /proveedor/clientes (KAN-106). contacto = null hasta la primera orden pagada. */
export interface ClienteProveedor {
  organizacionId: number;
  nombre: string;
  tipo: "Empresa" | "Persona" | "Institución";
  comuna: string | null;
  ordenes: number;
  pendientes: number;
  monto: number;
  ultimaCompra: string | null;
  recompra: Recompra;
  contacto: { razonSocial: string; rut: string; email: string | null; telefono: string | null } | null;
}

@Injectable({ providedIn: "root" })
export class VentasProveedorService {
  private readonly api = inject(ApiClient);

  listar(f: FiltrosVentas & { pagina?: number; tamano?: number } = {}): Promise<PaginaVentas> {
    const p = new URLSearchParams({ pagina: String(f.pagina ?? 1), tamano: String(f.tamano ?? 50) });
    if (f.estado) p.set("estado", f.estado);
    if (f.desde) p.set("desde", f.desde);
    if (f.hasta) p.set("hasta", f.hasta);
    if (f.cliente) p.set("cliente", String(f.cliente));
    if (f.comuna) p.set("comuna", f.comuna);
    if (f.folio?.trim()) p.set("folio", f.folio.trim());
    if (f.q?.trim()) p.set("q", f.q.trim());
    return firstValueFrom(this.api.get<PaginaVentas>(`/proveedor/ventas?${p}`));
  }

  /** Badge de Ordenes y aviso de nueva orden (2026-12-12). */
  resumen(): Promise<ResumenVentas> {
    return firstValueFrom(this.api.get<ResumenVentas>("/proveedor/ventas/resumen"));
  }

  /** Detalle completo de la parte del proveedor en una orden (2026-12-12). */
  detalleVenta(envioId: number): Promise<DetalleVenta> {
    return firstValueFrom(this.api.get<DetalleVenta>(`/proveedor/ventas/${envioId}`));
  }

  /** Anula lineas antes de despachar; reembolsa al comprador y le avisa (2026-12-12). */
  anular(envioId: number, cuerpo: { lineas: number[]; motivo: MotivoAnulacion; detalle?: string }): Promise<ResultadoAnulacion> {
    return firstValueFrom(this.api.post<ResultadoAnulacion>(`/proveedor/ventas/${envioId}/anular`, cuerpo));
  }

  /** Quien le compro al proveedor (KAN-106), de quien mas compro a quien menos. */
  clientes(pagina = 1, tamano = 50): Promise<{ items: ClienteProveedor[]; total: number; pagina: number; totalPaginas: number }> {
    return firstValueFrom(this.api.get(`/proveedor/clientes?pagina=${pagina}&tamano=${tamano}`));
  }

  /** PATCH /ordenes/envios/:id/estado (la maquina de estados la valida el backend). */
  /**
   * Al pasar a "despachado" la respuesta trae envioCourier (KAN-215): el envio
   * creado en el courier con su codigo de seguimiento, o null si el courier fallo.
   */
  cambiarEstado(envioId: number, estado: EstadoEnvio): Promise<{
    id: number;
    ordenId: number;
    estado: EstadoEnvio;
    ordenEstado: string;
    envioCourier?: { integracion: string; courier: string; codigoSeguimiento: string; etiquetaUrl: string | null } | null;
  }> {
    return firstValueFrom(this.api.patch(`/ordenes/envios/${envioId}/estado`, { estado }));
  }
}
