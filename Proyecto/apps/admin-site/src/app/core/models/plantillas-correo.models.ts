// Plantillas de correo (KAN-234). Forma de las respuestas de
// GET/PUT/POST /plantillas-correo del backend.
export interface VariablePlantilla {
  nombre: string;
  descripcion: string;
  ejemplo: string;
  /** Bloque que arma el sistema (detalle, boton): va tal cual en el correo. */
  bloque?: boolean;
}

export interface PlantillaCorreo {
  id: number | null;
  clave: string;
  nombre: string;
  descripcion: string;
  asunto: string;
  cuerpoHtml: string;
  cuerpoTexto: string | null;
  activa: boolean;
  variables: VariablePlantilla[];
  /** false = aun no se guarda: el backend muestra el contenido original. */
  guardada: boolean;
  /** Difiere del contenido original del sistema. */
  modificada: boolean;
  actualizadoPor: { id: number; nombre: string | null } | null;
  actualizadoEn: string | null;
}

export interface PlantillasRespuesta {
  plantillas: PlantillaCorreo[];
}

export interface BorradorPlantilla {
  asunto: string;
  cuerpoHtml: string;
  cuerpoTexto: string | null;
  activa: boolean;
}

export interface VistaPreviaCorreo {
  asunto: string;
  /** Documento HTML completo, con el diseno de Cotizapp (lo mismo que se envia). */
  html: string;
  texto: string;
  variablesDesconocidas: string[];
}

export interface ResultadoGuardadoPlantilla {
  plantilla: PlantillaCorreo;
  cambiado: boolean;
}

export interface ResultadoPruebaCorreo {
  enviado: boolean;
  /** Los destinatarios unidos por ", ". */
  para: string;
  destinatarios: string[];
  asunto: string;
}
