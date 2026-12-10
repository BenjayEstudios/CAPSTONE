import type { DevolucionPasarela, PagoIniciado, PasarelaPago, SolicitudDevolucionPasarela, SolicitudPago, TransaccionPago } from "@cotizapp/domain";

// PasarelaPago para tests: guarda las solicitudes y responde lo que se le
// indique por token (por defecto, aprobado por el monto solicitado).
export class PasarelaEnMemoria implements PasarelaPago {
  readonly nombre = "memoria";
  readonly solicitudes: SolicitudPago[] = [];
  readonly confirmados: string[] = [];
  readonly devoluciones: SolicitudDevolucionPasarela[] = [];
  /** Si se define, devolver lanza este error (para probar una devolucion fallida). */
  falloDevolucion: Error | null = null;
  private readonly respuestas = new Map<string, Partial<TransaccionPago> | Error>();
  private siguiente = 1;

  responder(token: string, r: Partial<TransaccionPago> | Error): void {
    this.respuestas.set(token, r);
  }

  async iniciar(s: SolicitudPago): Promise<PagoIniciado> {
    this.solicitudes.push(s);
    const token = `tok-${this.siguiente++}`;
    return { token, url: "https://pasarela.test/pagar" };
  }

  async devolver(s: SolicitudDevolucionPasarela): Promise<DevolucionPasarela> {
    if (this.falloDevolucion) throw this.falloDevolucion;
    this.devoluciones.push(s);
    return { referencia: `dev-${this.devoluciones.length}`, tipo: "NULLIFIED" };
  }

  urlFormulario(): string {
    return "https://pasarela.test/pagar";
  }

  async confirmar(token: string): Promise<TransaccionPago> {
    this.confirmados.push(token);
    const r = this.respuestas.get(token);
    if (r instanceof Error) throw r;
    const s = this.solicitudes[Number(token.replace("tok-", "")) - 1];
    return {
      aprobado: true,
      ordenCompra: s?.ordenCompra ?? "",
      sesionId: s?.sesionId ?? "",
      monto: s?.monto ?? 0,
      codigoAutorizacion: "1213",
      codigoRespuesta: 0,
      tipoTarjeta: "credito",
      ultimosDigitos: "6623",
      cuotas: 0,
      ...r
    };
  }
}
