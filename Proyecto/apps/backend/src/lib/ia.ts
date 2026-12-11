import type { ExtractorListaPrecios } from "@cotizapp/domain";
import { ExtractorListaPreciosClaude, ExtractorListaPreciosFalso } from "@cotizapp/infrastructure";
import type { Env } from "../config/env.js";

type EnvIA = Partial<Pick<Env, "IA_EXTRACTOR" | "ANTHROPIC_API_KEY" | "IA_MODELO" | "IA_TIMEOUT_MS">>;

// Selector del extractor de listas de precios (KAN-236), como crearServicioCourier.
//  - IA_EXTRACTOR=claude (default): la API de Anthropic con ANTHROPIC_API_KEY.
//    Sin clave devuelve null y POST /ofertas/importar-ia responde 503
//    IA_NO_CONFIGURADA (el resto del backend funciona igual).
//  - IA_EXTRACTOR=falso: determinista y sin red, para la demo local sin clave
//    (env.ts lo prohibe con NODE_ENV=production).
// La clave nunca se escribe en logs.
export function crearExtractorListaPrecios(env: EnvIA, avisar: (mensaje: string) => void = () => {}): ExtractorListaPrecios | null {
  if (env.IA_EXTRACTOR === "falso") {
    avisar("IA_EXTRACTOR=falso: la carga con IA usa el extractor de prueba (sin IA real)");
    return new ExtractorListaPreciosFalso();
  }
  if (!env.ANTHROPIC_API_KEY) return null;
  return new ExtractorListaPreciosClaude({ apiKey: env.ANTHROPIC_API_KEY, modelo: env.IA_MODELO, timeoutMs: env.IA_TIMEOUT_MS });
}
