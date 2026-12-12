import type { CorreoSaliente, ServicioCorreo } from "@cotizapp/domain";

// KAN-234, para demos y QA: envia TODOS los correos a las casillas de
// MAIL_REDIRIGIR_A y antepone al asunto el destinatario original, ej.
// "[para: compras@elfogon.test] Confirmacion de compra CM-10042". Las cuentas
// de prueba son @cotizapp.test y no reciben correo; asi se ven igual.
//
// Varias casillas (2026-12-11, para que el equipo completo verifique los
// correos): UN solo envio con todas en "Para" ("a@x.cl, b@y.cl"), no un envio
// por casilla ni con copia oculta. Asi cada uno ve a quien mas le llego, el
// puerto ServicioCorreo no cambia (para ya es un string que nodemailer acepta
// como lista) y un SMTP que falla falla una sola vez, como antes. Con una sola
// casilla el correo sale exactamente igual que siempre.
export class CorreoRedirigido implements ServicioCorreo {
  private readonly casillas: string[];

  constructor(
    private readonly destino: ServicioCorreo,
    casillas: string | readonly string[]
  ) {
    this.casillas = typeof casillas === "string" ? [casillas] : [...casillas];
    if (this.casillas.length === 0) throw new Error("CorreoRedirigido necesita al menos una casilla");
  }

  async enviar(correo: CorreoSaliente): Promise<void> {
    await this.destino.enviar({ ...correo, para: this.casillas.join(", "), asunto: `[para: ${correo.para}] ${correo.asunto}` });
  }
}
