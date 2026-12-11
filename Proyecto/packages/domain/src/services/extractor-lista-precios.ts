// Puerto del extractor de listas de precios con IA (KAN-236). Recibe la lista
// tal como la tiene el proveedor (foto, PDF o texto pegado) y devuelve sus
// filas como datos. No sabe nada del catalogo ni de las ofertas: asociar cada
// fila a un producto y aplicar las reglas es trabajo del caso de uso.
// Adaptadores en @cotizapp/infrastructure: ExtractorListaPreciosClaude (API de
// Anthropic) y ExtractorListaPreciosFalso (determinista, tests y demo sin clave).

/** Formatos binarios que acepta el extractor (la imagen y el PDF van como vision). */
export const TIPOS_ARCHIVO_LISTA = ["image/jpeg", "image/png", "application/pdf"] as const;
export type TipoArchivoLista = (typeof TIPOS_ARCHIVO_LISTA)[number];

/** Lo que se le entrega al extractor. Nunca se guarda: vive solo durante la solicitud. */
export type ArchivoListaPrecios =
  | { tipo: TipoArchivoLista; datos: Uint8Array; nombre?: string }
  /** Texto o CSV pegado (o un .txt/.csv subido). */
  | { tipo: "text/plain"; texto: string; nombre?: string };

/** Limites de una carga con IA: tamano del archivo, largo del texto y filas que se procesan. */
export const LIMITES_LISTA_IA = {
  /** 5 MB: el limite de la API para una imagen; tambien vale para el PDF. */
  maxBytes: 5 * 1024 * 1024,
  maxCaracteresTexto: 60_000,
  maxFilas: 200
} as const;

export const NIVELES_CONFIANZA = ["alta", "media", "baja"] as const;
export type NivelConfianza = (typeof NIVELES_CONFIANZA)[number];

/** Una fila de la lista, tal como la leyo el extractor. Montos en CLP enteros. */
export interface FilaListaExtraida {
  nombre: string;
  marca: string | null;
  formato: string | null;
  /** Precio de UNA caja (o del bulto de venta). */
  precioCaja: number;
  unidadesPorCaja: number | null;
  cajasDisponibles: number | null;
  sku: string | null;
  ean: string | null;
  /** Que tan seguro esta el extractor de haber leido bien la fila. */
  confianza: NivelConfianza;
  /** Observacion corta del extractor (ej. "precio por unidad convertido a caja"). */
  nota: string | null;
}

export interface ExtraccionListaPrecios {
  filas: FilaListaExtraida[];
  /** Quien extrajo: el modelo de IA o "falso". */
  modelo: string;
}

export type CodigoErrorExtractor =
  /** El modelo declino procesar el archivo. */
  | "IA_RECHAZO"
  /** La respuesta no se pudo leer o vino cortada. */
  | "IA_RESPUESTA_INVALIDA"
  /** No se pudo hablar con el servicio (timeout, red, credenciales, sobrecarga). */
  | "IA_NO_DISPONIBLE";

/** Unico error que lanza un extractor; el caso de uso lo traduce a HTTP. */
export class ErrorExtractorLista extends Error {
  constructor(
    readonly codigo: CodigoErrorExtractor,
    message: string
  ) {
    super(message);
    this.name = "ErrorExtractorLista";
  }
}

export interface ExtractorListaPrecios {
  /** Lanza solo ErrorExtractorLista. */
  extraer(archivo: ArchivoListaPrecios): Promise<ExtraccionListaPrecios>;
}
