import nodemailer, { type Transporter } from "nodemailer";
import type { CorreoSaliente, ServicioCorreo } from "@cotizapp/domain";

export interface ConfigSmtp {
  host: string;
  port: number;
  user?: string;
  pass?: string;
  from: string;
  /**
   * TLS desde el inicio (puerto 465). Sin indicar: true solo con el 465. Con
   * false (587, Brevo y Gmail) nodemailer sube a TLS con STARTTLS si el
   * servidor lo ofrece.
   */
  secure?: boolean;
}

// Adaptador SMTP (nodemailer). Las credenciales vienen del entorno, nunca del repo.
export class CorreoSmtp implements ServicioCorreo {
  private readonly transporte: Transporter;

  constructor(private readonly config: ConfigSmtp) {
    this.transporte = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure ?? config.port === 465,
      auth: config.user ? { user: config.user, pass: config.pass ?? "" } : undefined,
      // Que un SMTP caido no deje colgado el retorno del pago ni la prueba del admin.
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000
    });
  }

  async enviar(correo: CorreoSaliente): Promise<void> {
    await this.transporte.sendMail({
      from: this.config.from,
      to: correo.para,
      subject: correo.asunto,
      text: correo.texto,
      html: correo.html,
      attachments: correo.adjuntos?.map((a) => ({ filename: a.nombre, content: Buffer.from(a.contenido), contentType: a.tipo }))
    });
  }
}
