import type { ServicioCourier } from "@cotizapp/domain";
import { CourierSimulado, Enviame, ENVIAME_URL_PRODUCCION, ENVIAME_URL_STAGE } from "@cotizapp/infrastructure";
import type { Env } from "../config/env.js";

type EnvCourier = Partial<Pick<Env, "COURIER_DRIVER" | "ENVIAME_API_KEY" | "ENVIAME_EMPRESA_ID" | "ENVIAME_ENTORNO" | "ENVIAME_CARRIER">>;

// Selector del adaptador de ServicioCourier (KAN-215), como crearPasarelaPago.
//  - COURIER_DRIVER=simulado (default): CourierSimulado, determinista, sin red.
//  - COURIER_DRIVER=enviame: Envíame (stage o produccion). Sin ENVIAME_API_KEY
//    queda apagado y se usa el simulado (avisa con `avisar`).
export function crearServicioCourier(env: EnvCourier, avisar: (mensaje: string) => void = () => {}): ServicioCourier {
  if (env.COURIER_DRIVER === "enviame") {
    if (!env.ENVIAME_API_KEY) {
      avisar("COURIER_DRIVER=enviame sin ENVIAME_API_KEY: Envíame apagado, se usa el courier simulado");
      return new CourierSimulado();
    }
    return new Enviame({
      apiKey: env.ENVIAME_API_KEY,
      empresaId: env.ENVIAME_EMPRESA_ID,
      baseUrl: env.ENVIAME_ENTORNO === "produccion" ? ENVIAME_URL_PRODUCCION : ENVIAME_URL_STAGE,
      carrier: env.ENVIAME_CARRIER
    });
  }
  return new CourierSimulado();
}
