// Plantilla de un correo transaccional (KAN-234). Ver DataBase/dbDiagram.sql
// -> Table plantilla_correo. Una fila por evento del sistema (clave unica);
// el asunto y los cuerpos usan variables {{nombre_variable}}.

/** Variable que el sistema entrega al armar el correo de un evento. */
export interface VariablePlantillaCorreo {
  nombre: string;
  descripcion: string;
  /** Valor ficticio para la vista previa y el correo de prueba. */
  ejemplo: string;
  /**
   * Bloque del sistema (tabla, boton, recuadro): lo arma el codigo con los
   * datos del evento y va tal cual en el HTML (sus valores ya vienen
   * escapados); en el texto plano va su version de texto y en el asunto queda
   * vacio. Ausente = variable de texto comun (se escapa en el HTML).
   */
  bloque?: boolean;
}

/** Fila guardada en plantilla_correo. */
export interface PlantillaCorreo {
  id: number;
  clave: string;
  nombre: string;
  descripcion: string | null;
  asunto: string;
  cuerpoHtml: string;
  /** Texto alternativo; null = se deriva del HTML. */
  cuerpoTexto: string | null;
  activa: boolean;
  variables: VariablePlantillaCorreo[];
  actualizadoPor: number | null;
  /** Nombre de quien la edito por ultima vez (null si nadie o si fue el seed). */
  actualizadoPorNombre: string | null;
  actualizadoEn: Date;
}
