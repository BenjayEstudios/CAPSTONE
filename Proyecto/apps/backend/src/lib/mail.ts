import { conPlantillasCorreo, type MarcaCorreo } from "@cotizapp/application";
import type { ServicioCorreo } from "@cotizapp/domain";
import { CorreoConsola, CorreoRedirigido, CorreoSmtp, DrizzlePlantillaCorreoRepository, type DbClient } from "@cotizapp/infrastructure";
import type { Env } from "../config/env.js";
import { logger } from "./logger.js";

type EnvCorreo = Pick<
  Env,
  "MAIL_DRIVER" | "MAIL_OUT_DIR" | "SMTP_HOST" | "SMTP_PORT" | "SMTP_USER" | "SMTP_PASS" | "SMTP_FROM" | "SMTP_SECURE" | "MAIL_REDIRIGIR_A"
> &
  Partial<Pick<Env, "ECOMMERCE_URL">>;

/** Ruta del PNG del logo para correos, servido por el ecommerce (apps/ecommerce/src/marca/). */
export const RUTA_LOGO_CORREO = "/marca/logo-correo.png";

/**
 * Lo que el diseno de los correos necesita del despliegue: la tienda
 * (ECOMMERCE_URL) y el logo PNG que ella sirve, en URL absoluta (los clientes
 * de correo no muestran SVG de forma confiable). Si la imagen no carga, el
 * encabezado muestra el alt "Cotizapp".
 */
export function marcaCorreo(env: Partial<Pick<Env, "ECOMMERCE_URL">>): MarcaCorreo {
  const urlTienda = (env.ECOMMERCE_URL || "http://localhost:4200").replace(/\/+$/, "");
  return { urlTienda, urlLogo: `${urlTienda}${RUTA_LOGO_CORREO}` };
}

// Selector del adaptador de ServicioCorreo segun MAIL_DRIVER. Las credenciales
// SMTP salen solo del entorno. En consola, el cuerpo (puede traer claves
// temporales) jamas va al log; solo se escribe a MAIL_OUT_DIR si esta definido.
function crearTransporte(env: EnvCorreo): ServicioCorreo {
  switch (env.MAIL_DRIVER) {
    case "smtp":
      return new CorreoSmtp({
        host: env.SMTP_HOST as string,
        port: env.SMTP_PORT,
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
        from: env.SMTP_FROM as string,
        secure: env.SMTP_SECURE
      });
    case "consola":
      return new CorreoConsola({ directorioSalida: env.MAIL_OUT_DIR || undefined, log: (m) => logger.info(m) });
  }
}

// Capas, de afuera hacia adentro (KAN-234):
// 1. plantillas: con `db`, arma asunto y cuerpo con la plantilla activa de
//    plantilla_correo (sin fila, inactiva o con la base caida, el contenido
//    por defecto) y los envuelve en el diseno de Cotizapp (marcaCorreo);
// 2. MAIL_REDIRIGIR_A: si esta, todo va a esas casillas (un envio con todas
//    en "Para") con "[para: ...]" en el asunto;
// 3. el transporte (consola o SMTP).
export function crearServicioCorreo(env: EnvCorreo, db?: DbClient): ServicioCorreo {
  let servicio = crearTransporte(env);
  if (env.MAIL_REDIRIGIR_A && env.MAIL_REDIRIGIR_A.length > 0) {
    const n = env.MAIL_REDIRIGIR_A.length;
    // Con una casilla, el mismo mensaje de siempre; con varias, la cuenta y la lista.
    logger.warn(`MAIL_REDIRIGIR_A activo: todos los correos se envian a ${n > 1 ? `${n} casillas: ` : ""}${env.MAIL_REDIRIGIR_A.join(", ")}`);
    servicio = new CorreoRedirigido(servicio, env.MAIL_REDIRIGIR_A);
  }
  if (!db) return servicio;
  return conPlantillasCorreo({
    servicioCorreo: servicio,
    plantillaCorreoRepository: new DrizzlePlantillaCorreoRepository(db),
    marca: marcaCorreo(env),
    log: (mensaje, error) => logger.error(mensaje, { error: error instanceof Error ? error.message : String(error) })
  });
}
