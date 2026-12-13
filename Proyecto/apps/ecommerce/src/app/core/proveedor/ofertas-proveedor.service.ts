import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../api/api.client";

// Ofertas del proveedor de la sesion (API de KAN-146): "Asignarme un
// producto" (KAN-102) y, despues, "Mis productos" (KAN-103).

export interface ProductoDisponible {
  id: number;
  sku: string;
  nombre: string;
  marca: string | null;
  formato: string | null;
  unidad: "kg" | "L" | "unidad";
  contenido: number | null;
  categoriaId: number;
  precioReferencia: number | null;
  topeSobreReferenciaPct: number | null;
}

export type ModalidadEntrega = "despacho" | "retiro" | "ambos";

export interface NuevaOferta {
  productoId: number;
  /** Precio de una caja (KAN-212). */
  precioUnitario: number;
  unidadesPorCaja: number;
  cajasDisponibles: number;
  /** En cajas. */
  minimoCompra?: number;
  plazoHoras?: number;
  modalidadEntrega: ModalidadEntrega;
  notasCliente?: string;
  estado: "publicada" | "borrador";
}

export interface OfertaCreada {
  oferta: { id: number; productoId: number; precioUnitario: number; estado: string };
  /** precioReferencia y precioMaximo son por unidad; precioMaximoPorCaja, el maximo llevado a la caja (KAN-212). */
  revisionPrecio: { casoId: number; precioReferencia: number; topePct: number; precioMaximo: number; precioPorUnidad?: number; precioMaximoPorCaja?: number } | null;
}

export type EstadoOferta = "borrador" | "publicada" | "pausada";

/** GET /ofertas: una oferta del proveedor con su producto. */
export interface OfertaProveedor {
  id: number;
  productoId: number;
  /** Precio de una caja (KAN-212). */
  precioUnitario: number;
  unidadesPorCaja: number | null;
  cajasDisponibles: number | null;
  cajasIniciales: number | null;
  minimoCompra: number | null;
  plazoHoras: number | null;
  modalidadEntrega: ModalidadEntrega;
  notasCliente: string | null;
  estado: EstadoOferta;
  actualizadaEn: string;
  producto: {
    id: number;
    sku: string;
    nombre: string;
    formato: string | null;
    unidad: "kg" | "L" | "unidad";
    contenido: number | null;
    precioReferencia: number | null;
    topeSobreReferenciaPct: number | null;
  };
}

export interface CambioOferta {
  id: number;
  precioAnterior: number | null;
  precioNuevo: number | null;
  cajasAnteriores: number | null;
  cajasNuevas: number | null;
  motivo: string | null;
  cambiadoPor: string | null;
  cambiadoEn: string;
}

/** Maximo que acepta GET /ofertas por pagina (oferta.dto.ts). */
export const TAMANO_PAGINA_OFERTAS = 100;
/** Tope de paginas al cargar todas: 5.000 ofertas. */
export const MAX_PAGINAS_OFERTAS = 50;

/** GET /ofertas/comparacion (KAN-104). */
export interface ComparacionOferta {
  ofertaId: number;
  productoId: number;
  producto: string;
  formato: string | null;
  /** Precio de mi caja. */
  miPrecio: number;
  /** Por precio por unidad: las cajas pueden ser de distinto tamano (KAN-212). */
  posicion: number;
  total: number;
  /** El precio por unidad mas bajo llevado a mi caja. */
  precioMasBajo: number;
  diferencia: number;
  unidadesPorCaja: number;
  miPrecioPorUnidad: number;
  precioMasBajoPorUnidad: number;
  diferenciaPorUnidad: number;
  /** KAN-213: si supera al mas barato por mas del umbral (mayor entre $1.000 y 5 %, por unidad). */
  alerta?: { umbral: number; diferenciaPct: number } | null;
}

export interface CambiosOferta {
  /** Precio de una caja. */
  precioUnitario?: number;
  unidadesPorCaja?: number;
  cajasDisponibles?: number;
  estado?: "publicada" | "pausada";
  motivo?: string;
}

/** POST /ofertas/importar (KAN-227): resultado de una fila de la planilla. */
export type AccionImportacionOferta = "crear" | "actualizar" | "sin_cambios" | "error";

export interface FilaImportacionOferta {
  fila: number;
  sku: string | null;
  ean: string | null;
  producto?: string;
  accion: AccionImportacionOferta;
  ofertaId?: number;
  estado?: EstadoOferta;
  /** "precio $12.990 -> $12.490", "cajas 40 -> sin cifra". */
  cambios?: string[];
  aviso?: string;
  /** El precio por unidad supera el tope de la ficha: queda (o quedaria) en revision. */
  revisionPrecio?: boolean;
  error?: { codigo: string; mensaje: string };
}

export interface ResultadoImportacionOfertas {
  /** true = solo se valido; no se guardo nada. */
  simulacion: boolean;
  totalFilas: number;
  resumen: { creadas: number; actualizadas: number; sinCambios: number; errores: number };
  filas: FilaImportacionOferta[];
}

/** POST /ofertas/importar-ia (KAN-236): carga de la lista de precios con IA. */
export type NivelConfianza = "alta" | "media" | "baja";

/** Una fila de la lista tal como la leyo la IA. Montos en CLP. */
export interface FilaListaExtraida {
  nombre: string;
  marca: string | null;
  formato: string | null;
  precioCaja: number;
  unidadesPorCaja: number | null;
  cajasDisponibles: number | null;
  sku: string | null;
  ean: string | null;
  confianza: NivelConfianza;
  nota: string | null;
}

export type AccionFilaIA = AccionImportacionOferta | "no_encontrado";

export interface FilaImportacionIA extends Omit<FilaImportacionOferta, "accion"> {
  accion: AccionFilaIA;
  extraida: FilaListaExtraida;
  productoAsociado: { id: number; sku: string; ean: string | null; nombre: string; marca: string | null; formato: string | null } | null;
  asociacion: { via: "ean" | "sku" | "nombre" | "confirmada"; confianza: NivelConfianza } | null;
  /** La menor entre la de lectura y la de asociacion. */
  confianza: NivelConfianza | null;
}

export interface ResultadoImportacionIA {
  simulacion: boolean;
  totalFilas: number;
  resumen: { creadas: number; actualizadas: number; sinCambios: number; errores: number; noEncontradas: number };
  filas: FilaImportacionIA[];
  /** Quien leyo la lista; null si se aplicaron filas confirmadas. */
  modelo: string | null;
}

/** Lo que se reenvia para aplicar sin volver a llamar a la IA. */
export interface FilaConfirmadaIA {
  fila: number;
  productoId: number;
  extraida: FilaListaExtraida;
  confianza: NivelConfianza | null;
}

/** GET /proveedor/cobertura: valen para todas las ofertas del proveedor. */
export interface CondicionesEntrega {
  horaCorte: string | null;
  despachoGratisDesde: number | null;
  plazoEstandarHoras: number | null;
  ofreceDespacho: boolean;
  ofreceRetiro: boolean;
  zonas: Array<{ comunaId: number | null; comuna: string | null; regionCodigo: string; region: string; costoDespacho: number; plazoHoras: number | null }>;
}

@Injectable({ providedIn: "root" })
export class OfertasProveedorService {
  private readonly api = inject(ApiClient);

  productosDisponibles(q: string, tamano = 20): Promise<{ items: ProductoDisponible[]; total: number }> {
    const p = new URLSearchParams({ tamano: String(tamano) });
    if (q.trim()) p.set("q", q.trim());
    return firstValueFrom(this.api.get<{ items: ProductoDisponible[]; total: number }>(`/ofertas/productos-disponibles?${p}`));
  }

  crear(oferta: NuevaOferta): Promise<OfertaCreada> {
    return firstValueFrom(this.api.post<OfertaCreada>("/ofertas", oferta));
  }

  /** Mis ofertas (KAN-103), filtradas por estado o texto. */
  listar(f: { estado?: EstadoOferta | null; q?: string; pagina?: number; tamano?: number } = {}): Promise<{ items: OfertaProveedor[]; total: number }> {
    const p = new URLSearchParams({ pagina: String(f.pagina ?? 1), tamano: String(f.tamano ?? 100) });
    if (f.estado) p.set("estado", f.estado);
    if (f.q?.trim()) p.set("q", f.q.trim());
    return firstValueFrom(this.api.get<{ items: OfertaProveedor[]; total: number }>(`/ofertas?${p}`));
  }

  /**
   * Todas mis ofertas (KAN-250): la API entrega como mucho 100 por pagina, asi
   * que pide las paginas siguientes mientras falten (items < total). Se corta
   * si una pagina llega vacia o tras MAX_PAGINAS_OFERTAS, para no quedar en un
   * bucle si el total cambia mientras se carga.
   */
  async listarTodas(): Promise<{ items: OfertaProveedor[]; total: number }> {
    const primera = await this.listar({ pagina: 1, tamano: TAMANO_PAGINA_OFERTAS });
    const items = [...primera.items];
    let total = primera.total;
    for (let pagina = 2; items.length < total && pagina <= MAX_PAGINAS_OFERTAS; pagina++) {
      const r = await this.listar({ pagina, tamano: TAMANO_PAGINA_OFERTAS });
      if (!r.items.length) break;
      items.push(...r.items);
      total = r.total;
    }
    // Una oferta puede repetirse si otra se borro o se creo entre paginas.
    const unicas = [...new Map(items.map((o) => [o.id, o])).values()];
    return { items: unicas, total };
  }

  /** Editar precio o stock, pausar o reactivar. El backend deja cada cambio de precio o stock en el historial. */
  actualizar(id: number, cambios: CambiosOferta): Promise<OfertaCreada & { oferta: OfertaProveedor }> {
    return firstValueFrom(this.api.patch<OfertaCreada & { oferta: OfertaProveedor }>(`/ofertas/${id}`, cambios));
  }

  /** Solo borradores sin ventas. */
  eliminar(id: number): Promise<void> {
    return firstValueFrom(this.api.delete(`/ofertas/${id}`)).then(() => undefined);
  }

  /** Posicion de cada oferta publicada frente a las demas del mismo producto. */
  comparacion(): Promise<ComparacionOferta[]> {
    return firstValueFrom(this.api.get<{ items: ComparacionOferta[] }>("/ofertas/comparacion")).then((r) => r.items);
  }

  historial(id: number): Promise<CambioOferta[]> {
    return firstValueFrom(this.api.get<{ items: CambioOferta[] }>(`/ofertas/${id}/historial`)).then((r) => r.items);
  }

  /** Plantilla .xlsx de la importacion de ofertas (KAN-227). */
  plantillaImportacion(): Promise<Blob> {
    return firstValueFrom(this.api.getBlob("/ofertas/importar/plantilla"));
  }

  /** simular=true solo valida; false aplica (crea la oferta del producto o actualiza la que ya existe). */
  importar(archivo: File, simular: boolean): Promise<ResultadoImportacionOfertas> {
    const fd = new FormData();
    fd.append("archivo", archivo);
    return firstValueFrom(this.api.post<ResultadoImportacionOfertas>(`/ofertas/importar?simular=${simular}`, fd));
  }

  /** Lee la lista con IA (foto, PDF, .txt/.csv o texto pegado) y simula: no guarda nada ni guarda el archivo (KAN-236). */
  leerListaConIA(entrada: { archivo: File } | { texto: string }): Promise<ResultadoImportacionIA> {
    if ("texto" in entrada) return firstValueFrom(this.api.post<ResultadoImportacionIA>("/ofertas/importar-ia?simular=true", { texto: entrada.texto }));
    const fd = new FormData();
    fd.append("archivo", entrada.archivo);
    return firstValueFrom(this.api.post<ResultadoImportacionIA>("/ofertas/importar-ia?simular=true", fd));
  }

  /** Aplica solo las filas marcadas de la simulacion, sin volver a llamar a la IA. */
  aplicarListaConIA(filas: FilaConfirmadaIA[]): Promise<ResultadoImportacionIA> {
    return firstValueFrom(this.api.post<ResultadoImportacionIA>("/ofertas/importar-ia?simular=false", { filas }));
  }

  condicionesEntrega(): Promise<CondicionesEntrega> {
    return firstValueFrom(this.api.get<CondicionesEntrega>("/proveedor/cobertura"));
  }
}

/**
 * Tope de publicacion POR UNIDAD: referencia x (1 + tope%), igual que
 * precioMaximoSinRevision del backend. La referencia es por unidad, asi que se
 * compara con el precio de la caja dividido por sus unidades (KAN-212).
 */
export function precioMaximo(p: Pick<ProductoDisponible, "precioReferencia" | "topeSobreReferenciaPct">): number | null {
  if (p.precioReferencia === null || p.topeSobreReferenciaPct === null) return null;
  return Math.floor((p.precioReferencia * (100 + p.topeSobreReferenciaPct)) / 100);
}
