import type { EventoOrigen, EventoTipo } from "../entities/evento-analitico.entity.js";

export interface NuevoEventoAnalitico {
  tipoEvento: EventoTipo;
  sesionId: string;
  usuarioId: number | null;
  productoId: number | null;
  ofertaId: number | null;
  comunaId: number | null;
  origen: EventoOrigen | null;
  convirtio: boolean | null;
  termino: string | null;
  resultados: number | null;
}

/** desde inclusivo, hastaExclusivo exclusivo (instantes; la aplicacion los arma con medianoche de Chile). */
export interface RangoFechas {
  desde: Date;
  hastaExclusivo: Date;
}

// Los conteos vienen por hora UTC ('AAAA-MM-DDTHH', inicio de la hora) y la
// aplicacion los agrupa por dia de Chile (America/Santiago): MySQL no tiene las
// zonas horarias cargadas en todas las bases, y Chile cambia de hora en horas enteras.
export interface ConteoDia {
  hora: string;
  tipo: EventoTipo;
  total: number;
}
export interface ConteoOfertaDia {
  ofertaId: number;
  productoId: number;
  producto: string;
  hora: string;
  tipo: "vista_producto" | "click_oferta";
  total: number;
}
export interface ConteoComuna {
  comunaId: number;
  comuna: string;
  vistas: number;
  clicks: number;
  /** El proveedor tiene proveedor_cobertura para la comuna o para toda su region. */
  cubre: boolean;
}

// Puerto de eventos analiticos: escritura liviana + agregaciones de solo lectura.
// Nunca expone sesion_id ni usuario_id en las lecturas.
export interface EventoAnaliticoRepository {
  registrar(eventos: NuevoEventoAnalitico[]): Promise<void>;
  conteoPorDia(r: RangoFechas): Promise<ConteoDia[]>;
  topProductosVistos(r: RangoFechas, limite: number): Promise<Array<{ productoId: number; nombre: string; vistas: number }>>;
  topTerminos(r: RangoFechas, limite: number): Promise<Array<{ termino: string; busquedas: number }>>;
  /** Vistas (del producto de la oferta) y clicks (de la oferta) SOLO de las ofertas del proveedor. */
  conteoPorOfertaDia(r: RangoFechas, proveedorId: number): Promise<ConteoOfertaDia[]>;
  /** Las mismas vistas y clicks, agrupados por comuna_id del evento (sin los NULL), por vistas desc. */
  conteoPorComuna(r: RangoFechas, proveedorId: number): Promise<ConteoComuna[]>;
}
