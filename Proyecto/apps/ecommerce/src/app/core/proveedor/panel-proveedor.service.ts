import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../api/api.client";

// Datos del panel del proveedor (KAN-101). Mismas formas que el contrato de
// la app movil (GET /estadisticas/proveedor/ventas y GET /alertas/proveedor).

export interface VentaSemana {
  semana: string; // lunes, AAAA-MM-DD
  envios: number;
  ventas: number;
  despacho: number;
  comision: number;
  neto: number;
}

export interface VentasProveedor {
  desde: string;
  hasta: string;
  totales: Omit<VentaSemana, "semana">;
  semanas: VentaSemana[];
  /** unidades = cajas vendidas. */
  productos: Array<{ productoId: number; nombre: string; unidades: number; ventas: number }>;
}

export interface AlertasProveedor {
  documentos: Array<{
    tipo: "carpeta_tributaria" | "resolucion_sanitaria" | "vigencia";
    venceEn: string | null;
    revision: "pendiente" | "aprobado" | "rechazado" | null;
    estado: "al_dia" | "por_vencer" | "vencido" | "falta";
    diasParaVencer: number | null;
  }>;
  stockBajo: Array<{ ofertaId: number; productoId: number; producto: string; cajasDisponibles: number; cajasIniciales: number | null }>;
  porCobrar: { entregadoSinLiquidar: number; liquidacionesPendientes: number; total: number; proximaLiquidacion: string };
  enviosPorDespachar: number;
  ofertas: { publicadas: number; borradores: number };
  /** KAN-213: ofertas con el precio por unidad sobre el mas barato por mas del umbral. Opcional con un backend anterior. */
  preciosSobreCompetencia?: PrecioSobreCompetencia[];
}

/** Una oferta mia cuyo precio por unidad supera al mas barato por mas del umbral (no dice quien es el mas barato). */
export interface PrecioSobreCompetencia {
  ofertaId: number;
  productoId: number;
  producto: string;
  formato: string | null;
  unidadesPorCaja: number;
  miPrecio: number;
  miPrecioPorUnidad: number;
  precioMasBajoPorUnidad: number;
  diferenciaPorUnidad: number;
  diferenciaPct: number;
  umbral: number;
  posicion: number;
  total: number;
}

/** GET /proveedor/demanda (KAN-107). */
export interface DemandaProveedor {
  desde: string;
  hasta: string;
  inicioMes: string;
  productos: Array<{ ofertaId: number; productoId: number; producto: string; formato: string | null; vistas: number; clicks: number; conversion: number | null; cajasVendidas: number }>;
  restantes: Array<{ ofertaId: number; productoId: number; producto: string; formato: string | null; cajas: number; cajasInicioMes: number | null; porcentaje: number | null }>;
  potenciales: Array<{ comunaId: number; comuna: string; region: string; clientes: number; cubre: boolean }>;
}

/**
 * GET /proveedor/demanda/busquedas-sin-resultado (KAN-241): lo que buscaron
 * compradores de mis comunas y no encontraron, relacionado con lo que vendo.
 */
export interface BusquedasSinResultadoProveedor {
  desde: string;
  hasta: string;
  /** Busquedas sin resultado de las comunas que cubro (todas las categorias). */
  totalEnCobertura: number;
  /** De esas, las relacionadas con las categorias que vendo. */
  enMisCategorias: number;
  terminos: Array<{ termino: string; veces: number; categoria: string; comunas: string[]; otrasComunas: number }>;
}

export interface DireccionPerfil {
  calle: string;
  numero: string | null;
  complemento: string | null;
  comunaId: number;
  comuna: string;
  region: string;
}

/** GET /proveedor/perfil (KAN-108). */
export interface PerfilProveedor {
  id: number;
  razonSocial: string;
  rut: string;
  nombreFantasia: string | null;
  giro: string | null;
  emailContacto: string | null;
  telefono: string | null;
  direccion: DireccionPerfil | null;
  bodega: { id: number; nombre: string; horario: string | null; direccion: DireccionPerfil } | null;
  plazoEstandarHoras: number | null;
  plazoFueraRegionHoras: number | null;
  horaCorte: string | null;
  despachoGratisDesde: number | null;
  ofreceDespacho: boolean;
  ofreceRetiro: boolean;
  banco: string | null;
  cuentaBancaria: string | null;
  estado: "activa" | "en_revision" | "suspendida";
  comisionPct: number | null;
  entregasATiempoPct: number | null;
  creadaEn: string;
  regiones: string[];
  equipo: Array<{ nombre: string; email: string; telefono: string | null }>;
}

export interface NuevaDireccion {
  calle: string;
  numero: string | null;
  complemento: string | null;
  comunaId: number;
}

/** PATCH /proveedor/perfil: solo lo que cambio. */
export interface CambiosPerfil {
  nombreFantasia?: string;
  giro?: string | null;
  emailContacto?: string;
  telefono?: string | null;
  direccion?: NuevaDireccion;
  bodega?: NuevaDireccion & { nombre: string; horario: string | null };
  plazoEstandarHoras?: number;
  plazoFueraRegionHoras?: number | null;
  horaCorte?: string | null;
  despachoGratisDesde?: number | null;
  ofreceDespacho?: boolean;
  ofreceRetiro?: boolean;
  banco?: string | null;
  cuentaBancaria?: string | null;
}

/** Zona de despacho (KAN-109): una comuna, o toda la region si comunaId es null. */
export interface ZonaDespacho {
  id: number;
  comunaId: number | null;
  comuna: string | null;
  regionCodigo: string;
  region: string;
  costoDespacho: number;
  plazoHoras: number | null;
}

/** GET /proveedor/cobertura */
export interface CoberturaProveedor {
  horaCorte: string | null;
  despachoGratisDesde: number | null;
  plazoEstandarHoras: number | null;
  ofreceDespacho: boolean;
  ofreceRetiro: boolean;
  zonas: ZonaDespacho[];
}

export interface RegionCobertura {
  codigo: string;
  nombre: string;
  comunas: Array<{ id: number; nombre: string }>;
}

/** GET /proveedor/puntos-retiro */
export interface PuntoRetiroProveedor {
  id: number;
  nombre: string;
  horario: string | null;
  activo: boolean;
  usado: boolean;
  direccion: DireccionPerfil;
}

export type TipoDocumento = "carpeta_tributaria" | "resolucion_sanitaria" | "vigencia";

/** El documento vigente de un tipo (el ultimo subido). */
export interface DocumentoSubido {
  id: number;
  /** Ya no se sirve publicamente (KAN-259): el archivo se abre con archivoDocumento(id). */
  url: string;
  venceEn: string | null;
  vigencia: "al_dia" | "por_vencer" | "vencido";
  diasParaVencer: number | null;
  revisionEstado: "pendiente" | "aprobado" | "rechazado";
  motivoRechazo: string | null;
  revisadoEn: string | null;
}

/** GET /proveedor/documentos (KAN-110): uno por documento exigido. */
export interface DocumentoExigido {
  tipo: TipoDocumento;
  nombre: string;
  requiereVencimiento: boolean;
  estado: "al_dia" | "por_vencer" | "vencido" | "falta";
  actual: DocumentoSubido | null;
  anteriores: number;
}

/** Una liquidacion semanal (GET /liquidaciones/mias, KAN-111). */
export interface Liquidacion {
  id: number;
  proveedorId: number;
  periodoDesde: string;
  periodoHasta: string;
  montoBruto: number;
  comision: number;
  montoNeto: number;
  estado: "pendiente" | "pagada";
  pagadaEn: string | null;
}

/** GET /liquidaciones/mias/:id: con los envios incluidos. */
export interface LiquidacionDetalle extends Liquidacion {
  envios: Array<{ envioId: number; ordenId: number; ordenCodigo: string; entregadoEn: string; montoBruto: number; comision: number; montoNeto: number }>;
}

@Injectable({ providedIn: "root" })
export class PanelProveedorService {
  private readonly api = inject(ApiClient);

  ventas(desde: string, hasta: string): Promise<VentasProveedor> {
    return firstValueFrom(this.api.get<VentasProveedor>(`/estadisticas/proveedor/ventas?desde=${desde}&hasta=${hasta}`));
  }

  /** Demanda y cobertura de los ultimos `dias` (KAN-107). */
  demanda(desde: string): Promise<DemandaProveedor> {
    return firstValueFrom(this.api.get<DemandaProveedor>(`/proveedor/demanda?desde=${desde}`));
  }

  /** Busquedas sin resultado de mis comunas y categorias desde `desde` (KAN-241). */
  busquedasSinResultado(desde: string): Promise<BusquedasSinResultadoProveedor> {
    return firstValueFrom(this.api.get<BusquedasSinResultadoProveedor>(`/proveedor/demanda/busquedas-sin-resultado?desde=${desde}`));
  }

  // ---- Cobertura y puntos de retiro (KAN-109)
  cobertura(): Promise<CoberturaProveedor> {
    return firstValueFrom(this.api.get<CoberturaProveedor>("/proveedor/cobertura"));
  }

  regionesCobertura(): Promise<RegionCobertura[]> {
    return firstValueFrom(this.api.get<RegionCobertura[]>("/proveedor/cobertura/regiones"));
  }

  crearZona(z: { comunaId: number | null; regionCodigo: string; costoDespacho: number; plazoHoras: number | null }): Promise<{ id: number }> {
    return firstValueFrom(this.api.post<{ id: number }>("/proveedor/cobertura/zonas", z));
  }

  actualizarZona(id: number, c: { costoDespacho?: number; plazoHoras?: number | null }): Promise<ZonaDespacho> {
    return firstValueFrom(this.api.patch<ZonaDespacho>(`/proveedor/cobertura/zonas/${id}`, c));
  }

  eliminarZona(id: number): Promise<unknown> {
    return firstValueFrom(this.api.delete(`/proveedor/cobertura/zonas/${id}`));
  }

  puntosRetiro(): Promise<{ items: PuntoRetiroProveedor[] }> {
    return firstValueFrom(this.api.get<{ items: PuntoRetiroProveedor[] }>("/proveedor/puntos-retiro"));
  }

  crearPuntoRetiro(p: { nombre: string; horario: string | null; direccion: NuevaDireccion }): Promise<{ id: number }> {
    return firstValueFrom(this.api.post<{ id: number }>("/proveedor/puntos-retiro", p));
  }

  actualizarPuntoRetiro(id: number, c: { nombre?: string; horario?: string | null; activo?: boolean; direccion?: NuevaDireccion }): Promise<PuntoRetiroProveedor> {
    return firstValueFrom(this.api.patch<PuntoRetiroProveedor>(`/proveedor/puntos-retiro/${id}`, c));
  }

  eliminarPuntoRetiro(id: number): Promise<unknown> {
    return firstValueFrom(this.api.delete(`/proveedor/puntos-retiro/${id}`));
  }

  // ---- Documentos (KAN-110)
  documentos(): Promise<{ items: DocumentoExigido[] }> {
    return firstValueFrom(this.api.get<{ items: DocumentoExigido[] }>("/proveedor/documentos"));
  }

  /** El archivo va en multipart; tipo y vencimiento en la query. */
  subirDocumento(tipo: TipoDocumento, archivo: File, venceEn: string | null): Promise<DocumentoSubido & { tipo: TipoDocumento; nombre: string }> {
    const datos = new FormData();
    datos.append("archivo", archivo, archivo.name);
    const q = new URLSearchParams({ tipo });
    if (venceEn) q.set("venceEn", venceEn);
    return firstValueFrom(this.api.post(`/proveedor/documentos?${q}`, datos));
  }

  /**
   * KAN-259: el archivo de un documento propio (PDF, JPG o PNG). Va con el
   * token, por eso se pide como blob y no se abre el campo `url` directo.
   */
  archivoDocumento(id: number): Promise<Blob> {
    return firstValueFrom(this.api.getBlob(`/proveedor/documentos/${id}/archivo`));
  }

  // ---- Liquidaciones (KAN-111)
  liquidaciones(pagina = 1, tamano = 20): Promise<{ items: Liquidacion[]; total: number; pagina: number; totalPaginas: number }> {
    return firstValueFrom(this.api.get(`/liquidaciones/mias?pagina=${pagina}&tamano=${tamano}`));
  }

  liquidacion(id: number): Promise<LiquidacionDetalle> {
    return firstValueFrom(this.api.get<LiquidacionDetalle>(`/liquidaciones/mias/${id}`));
  }

  perfil(): Promise<PerfilProveedor> {
    return firstValueFrom(this.api.get<PerfilProveedor>("/proveedor/perfil"));
  }

  actualizarPerfil(cambios: CambiosPerfil): Promise<PerfilProveedor> {
    return firstValueFrom(this.api.patch<PerfilProveedor>("/proveedor/perfil", cambios));
  }

  alertas(): Promise<AlertasProveedor> {
    return firstValueFrom(this.api.get<AlertasProveedor>("/alertas/proveedor"));
  }
}
