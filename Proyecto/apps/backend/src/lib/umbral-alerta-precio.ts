import { UMBRAL_ALERTA_PRECIO_CLP, UMBRAL_ALERTA_PRECIO_PCT, type UmbralAlertaPrecio } from "@cotizapp/application";

// Umbral de la alerta de precio sobre la competencia (KAN-213). Por defecto
// el de la decision ($1.000 o 5 % del mas barato, por unidad); se puede
// cambiar sin tocar codigo con ALERTA_PRECIO_UMBRAL_CLP y
// ALERTA_PRECIO_UMBRAL_PCT (ver config/env.ts). Un valor vacio o invalido
// vuelve al default.
const numero = (v: string | undefined, def: number) => {
  const n = Number(v);
  return v !== undefined && v.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : def;
};

export function umbralAlertaPrecio(env: NodeJS.ProcessEnv = process.env): UmbralAlertaPrecio {
  return {
    clp: numero(env.ALERTA_PRECIO_UMBRAL_CLP, UMBRAL_ALERTA_PRECIO_CLP),
    pct: numero(env.ALERTA_PRECIO_UMBRAL_PCT, UMBRAL_ALERTA_PRECIO_PCT)
  };
}
