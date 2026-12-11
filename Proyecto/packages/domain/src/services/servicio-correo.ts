// Puerto de correo transaccional. Adaptadores en @cotizapp/infrastructure:
// CorreoConsola (dev), CorreoSmtp (nodemailer), CorreoRedirigido (demo) y
// CorreoEnMemoria (tests).
export interface CorreoSaliente {
  para: string;
  asunto: string;
  texto: string;
  html?: string;
  /**
   * KAN-234: evento y variables del correo. Si viene y hay una plantilla
   * activa con esa clave en plantilla_correo, asunto/texto/html se arman con
   * ella (application: conPlantillasCorreo); si no, se envia asunto/texto tal
   * cual (el texto del codigo es el respaldo).
   */
  plantilla?: { clave: string; variables: Record<string, string> };
}

export interface ServicioCorreo {
  /** Lanza si el envio falla; quien llama decide si es fatal. */
  enviar(correo: CorreoSaliente): Promise<void>;
}
