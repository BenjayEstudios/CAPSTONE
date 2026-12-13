// Puerto de correo transaccional. Adaptadores en @cotizapp/infrastructure:
// CorreoConsola (dev), CorreoSmtp (nodemailer), CorreoRedirigido (demo) y
// CorreoEnMemoria (tests).
/**
 * Bloque de un correo que arma el sistema (detalle de la compra, boton,
 * recuadro): HTML con estilos en linea y valores ya escapados, y su version
 * en texto plano. Se inserta donde la plantilla dice {{nombre_del_bloque}}.
 */
export interface BloqueCorreo {
  html: string;
  texto: string;
}

/** Archivo adjunto (ej. el Excel de la nomina de pago). */
export interface AdjuntoCorreo {
  nombre: string;
  tipo: string;
  contenido: Uint8Array;
}

export interface CorreoSaliente {
  para: string;
  asunto: string;
  texto: string;
  html?: string;
  /** Adjuntos: pasan intactos por plantillas y redireccion. */
  adjuntos?: AdjuntoCorreo[];
  /**
   * KAN-234: evento y variables del correo. Si viene y hay una plantilla
   * activa con esa clave en plantilla_correo, asunto/texto/html se arman con
   * ella (application: conPlantillasCorreo); si no, se envia asunto/texto tal
   * cual (el texto del codigo es el respaldo).
   * `bloques` (opcional, retrocompatible): los bloques del sistema de ese
   * evento; un bloque que no venga queda vacio.
   */
  plantilla?: { clave: string; variables: Record<string, string>; bloques?: Record<string, BloqueCorreo> };
}

export interface ServicioCorreo {
  /** Lanza si el envio falla; quien llama decide si es fatal. */
  enviar(correo: CorreoSaliente): Promise<void>;
}
