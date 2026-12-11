import type { CorreoSaliente, ServicioCorreo } from "@cotizapp/domain";

// KAN-234, para demos y QA: envia TODOS los correos a una sola casilla
// (MAIL_REDIRIGIR_A) y antepone al asunto el destinatario original, ej.
// "[para: compras@elfogon.test] Confirmacion de compra CM-10042". Las cuentas
// de prueba son @cotizapp.test y no reciben correo; asi se ven igual.
export class CorreoRedirigido implements ServicioCorreo {
  constructor(
    private readonly destino: ServicioCorreo,
    private readonly casilla: string
  ) {}

  async enviar(correo: CorreoSaliente): Promise<void> {
    await this.destino.enviar({ ...correo, para: this.casilla, asunto: `[para: ${correo.para}] ${correo.asunto}` });
  }
}
