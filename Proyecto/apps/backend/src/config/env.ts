import { z } from "zod";
import { PASARELAS_PAGO, type CodigoPasarela } from "@cotizapp/domain";
import { NIVELES_LOG } from "../lib/logger.js";

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default("0.0.0.0"),
  DATABASE_URL: z.string().min(1),
  // Uno o varios origenes separados por coma (ej. "http://a,http://b").
  CORS_ORIGIN: z
    .string()
    .default("http://localhost:4200,http://localhost:4300")
    .transform((v) => v.split(",").map((o) => o.trim()).filter(Boolean)),
  JWT_SECRET: z.string().min(1),
  // Almacenamiento de archivos. Hoy solo "local"; "spaces" (DigitalOcean
  // Spaces) es el punto de extension para produccion (ver lib/storage.ts).
  STORAGE_DRIVER: z.enum(["local"]).default("local"),
  UPLOADS_DIR: z.string().min(1).default("./uploads"),
  UPLOADS_MAX_MB: z.coerce.number().positive().default(5),
  // Base absoluta con la que se arman las URL publicas de los archivos.
  PUBLIC_BASE_URL: z.string().url().default("http://localhost:8000"),
  // Ingesta publica POST /eventos: solicitudes maximas por IP en la ventana (leido en routes/eventos).
  EVENTOS_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(60),
  EVENTOS_RATE_LIMIT_WINDOW_SEC: z.coerce.number().int().positive().default(60),
  // KAN-213: alerta al proveedor cuando su precio por unidad supera al mas barato por
  // mas del mayor entre estos CLP y este % del mas barato (leido en lib/umbral-alerta-precio.ts).
  ALERTA_PRECIO_UMBRAL_CLP: z.coerce.number().min(0).default(1000),
  ALERTA_PRECIO_UMBRAL_PCT: z.coerce.number().min(0).default(5),
  // Detras de Nginx/balanceador: "true" hace que request.ip sea la IP real del cliente
  // (X-Forwarded-For) y no la del proxy; sin eso el rate limit cuenta a todos como uno solo.
  // Solo activarlo si el backend NO es alcanzable directo desde internet (el header se puede falsificar).
  FASTIFY_TRUST_PROXY: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  // Cabeceras de seguridad HTTP con @fastify/helmet (KAN-224, src/plugins/seguridad.ts).
  // Activadas por defecto; "false" solo para depurar en local.
  SECURITY_HEADERS: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
  // Correo transaccional. "consola" (default, dev) no envia nada; "smtp" usa nodemailer.
  MAIL_DRIVER: z.enum(["consola", "smtp"]).default("consola"),
  // Solo consola: directorio donde se escribe el cuerpo de cada correo (vacio = no escribir).
  MAIL_OUT_DIR: z.string().optional(),
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().min(1).optional(),
  SMTP_PASS: z.string().min(1).optional(),
  SMTP_FROM: z.string().min(1).optional(),
  // TLS desde el inicio. Vacio = automatico (true solo con el puerto 465); con
  // 587 (Brevo, Gmail) queda false y nodemailer sube a TLS con STARTTLS.
  SMTP_SECURE: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
  // KAN-234, solo demo/QA: si se define, TODOS los correos van a esta casilla
  // y el asunto lleva el destinatario original ("[para: x@y.test] ...").
  MAIL_REDIRIGIR_A: z.string().email("MAIL_REDIRIGIR_A debe ser un correo").optional(),
  // URL del panel administrativo que se incluye en las invitaciones.
  ADMIN_SITE_URL: z.string().url().default("http://localhost:4300"),
  // URL del ecommerce: base de los enlaces de recuperacion de clave de compradores y proveedores.
  ECOMMERCE_URL: z.string().url().default("http://localhost:4200"),
  // Pasarela de pago (KAN-95): Webpay Plus. En "integracion" (default) usa
  // las credenciales publicas de prueba de Transbank si no se indican otras;
  // en "produccion" el codigo de comercio y la API key son obligatorios.
  // La URL de retorno es PUBLIC_BASE_URL + /pagos/webpay/retorno.
  WEBPAY_ENTORNO: z.enum(["integracion", "produccion"]).default("integracion"),
  // KAN-164: "simulada" aprueba todo pago sin Transbank, para las pruebas
  // end-to-end (Newman en el CI) y demos. Prohibida en produccion.
  // "paypal": sandbox de PayPal mientras no haya cuenta empresa de Webpay.
  PASARELA: z.enum(PASARELAS_PAGO).default("webpay"),
  // KAN-233: varias pasarelas a la vez, separadas por coma, en orden de
  // preferencia (la primera es la por defecto), ej. "webpay,paypal". El
  // comprador elige una al pagar. Si se define, manda sobre PASARELA; sin
  // ella, la unica pasarela es PASARELA (como antes).
  PASARELAS: z
    .string()
    .optional()
    .transform((v) => (v === undefined ? undefined : v.split(",").map((x) => x.trim()).filter(Boolean)))
    .pipe(z.array(z.enum(PASARELAS_PAGO)).min(1, "PASARELAS no puede quedar vacia").optional()),
  PAYPAL_ENTORNO: z.enum(["sandbox", "produccion"]).default("sandbox"),
  PAYPAL_CLIENT_ID: z.string().min(1).optional(),
  PAYPAL_CLIENT_SECRET: z.string().min(1).optional(),
  // PayPal no acepta CLP: se cobra en USD con esta tasa (pesos por dolar).
  PAYPAL_CLP_POR_USD: z.coerce.number().positive().default(950),
  // Courier (KAN-215): "simulado" (default, la demo) o "enviame" (agregador
  // que incluye Blue Express). Sin ENVIAME_API_KEY, "enviame" queda apagado y
  // se usa el simulado (lib/courier.ts).
  COURIER_DRIVER: z.enum(["simulado", "enviame"]).default("simulado"),
  ENVIAME_API_KEY: z.string().min(1).optional(),
  // id_seller de la empresa en Envíame: obligatorio para crear envios.
  ENVIAME_EMPRESA_ID: z.string().min(1).optional(),
  ENVIAME_ENTORNO: z.enum(["stage", "produccion"]).default("stage"),
  // Carrier de Envíame (Blue Express = BLX).
  ENVIAME_CARRIER: z.string().min(1).default("BLX"),
  // Crear el envio en el courier al pasar un envio a "despachado".
  COURIER_CREAR_AL_DESPACHAR: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
  // API para proveedores (KAN-228). Solicitudes maximas por token en la ventana
  // (leido en routes/integracion) y timeout de cada envio del webhook.
  INTEGRACION_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
  INTEGRACION_RATE_LIMIT_WINDOW_SEC: z.coerce.number().int().positive().default(60),
  WEBHOOK_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
  // Solo desarrollo: acepta webhooks http:// y hacia la red local (un receptor en
  // el mismo computador). Prohibido en produccion: abriria la puerta a SSRF.
  WEBHOOK_PERMITIR_RED_LOCAL: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  // Carga de la lista de precios con IA (KAN-236, lib/ia.ts). "claude" usa la
  // API de Anthropic y sin ANTHROPIC_API_KEY queda apagada (503 IA_NO_CONFIGURADA);
  // "falso" lee texto sin IA y devuelve una lista de ejemplo para fotos y PDF
  // (demo local sin clave; prohibido en produccion).
  IA_EXTRACTOR: z.enum(["claude", "falso"]).default("claude"),
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  // Vacio = el modelo por defecto del adaptador (MODELO_IA_POR_DEFECTO).
  IA_MODELO: z.string().min(1).optional(),
  // Bajo los 60 s con que Nginx corta una solicitud.
  IA_TIMEOUT_MS: z.coerce.number().int().positive().default(55_000),
  // Lecturas con IA maximas por usuario en la ventana (leido en routes/ofertas/importar-ia.ts).
  IA_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  IA_RATE_LIMIT_WINDOW_SEC: z.coerce.number().int().positive().default(600),
  // Planificador de tareas programadas dentro del backend (KAN-235): webhooks,
  // liquidaciones, vigencia de documentos y particiones, con el horario que se
  // configura en el admin. Apagado por defecto (local y tests no ejecutan
  // nada); en QA se activa y se quitan esas lineas del crontab del droplet.
  SCHEDULER_ENABLED: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  // Cada cuanto revisa la base (ms). Solo para pruebas; por defecto 30 s.
  SCHEDULER_INTERVAL_MS: z.coerce.number().int().min(1000).default(30_000),
  // Cola de trabajos con reintentos (KAN-237, lib/colas.ts). Sin REDIS_URL
  // (por defecto) todo es como antes: el correo sale directo. Con REDIS_URL
  // (redis:// o rediss://) los correos del pago van por una cola BullMQ con
  // COLA_INTENTOS intentos y backoff exponencial desde COLA_BACKOFF_MS; los
  // agotados quedan en trabajo_fallido (admin: Tareas programadas > Cola de trabajos).
  REDIS_URL: z
    .string()
    .regex(/^rediss?:\/\//, "REDIS_URL debe empezar con redis:// o rediss://")
    .optional(),
  COLA_INTENTOS: z.coerce.number().int().min(1).max(20).default(5),
  COLA_BACKOFF_MS: z.coerce.number().int().min(100).default(10_000),
  COLA_CONCURRENCIA: z.coerce.number().int().min(1).max(20).default(2),
  COLA_PREFIJO: z.string().min(1).default("cotizapp"),
  NODE_ENV: z.string().optional(),
  // Logs (KAN-163, lib/logger.ts). LOG_FORMAT vacio = json con
  // NODE_ENV=production y pretty en el resto. LOG_LEVEL aplica al formato json.
  LOG_FORMAT: z.enum(["json", "pretty"]).optional(),
  LOG_LEVEL: z.enum(NIVELES_LOG).default("info"),
  WEBPAY_CODIGO_COMERCIO: z.string().min(1).optional(),
  WEBPAY_API_KEY: z.string().min(1).optional()
}).superRefine((v, ctx) => {
  if (v.WEBPAY_ENTORNO === "produccion") {
    for (const k of ["WEBPAY_CODIGO_COMERCIO", "WEBPAY_API_KEY"] as const) {
      if (!v[k]) ctx.addIssue({ code: "custom", path: [k], message: k + " es obligatorio con WEBPAY_ENTORNO=produccion" });
    }
  }
  const pasarelas = pasarelasHabilitadas(v);
  const variable = v.PASARELAS ? "PASARELAS" : "PASARELA";
  if (new Set(pasarelas).size !== pasarelas.length) {
    ctx.addIssue({ code: "custom", path: ["PASARELAS"], message: "PASARELAS repite una pasarela" });
  }
  if (pasarelas.includes("paypal")) {
    for (const k of ["PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET"] as const) {
      if (!v[k]) ctx.addIssue({ code: "custom", path: [k], message: k + " es obligatorio con " + variable + "=paypal" });
    }
  }
  if (pasarelas.includes("simulada") && (v.WEBPAY_ENTORNO === "produccion" || v.NODE_ENV === "production")) {
    ctx.addIssue({ code: "custom", path: [variable], message: variable + "=simulada no se permite en produccion" });
  }
  if (v.WEBHOOK_PERMITIR_RED_LOCAL && v.NODE_ENV === "production") {
    ctx.addIssue({ code: "custom", path: ["WEBHOOK_PERMITIR_RED_LOCAL"], message: "WEBHOOK_PERMITIR_RED_LOCAL=true no se permite en produccion" });
  }
  if (v.IA_EXTRACTOR === "falso" && v.NODE_ENV === "production") {
    ctx.addIssue({ code: "custom", path: ["IA_EXTRACTOR"], message: "IA_EXTRACTOR=falso no se permite en produccion" });
  }
  if (v.MAIL_DRIVER === "smtp") {
    for (const k of ["SMTP_HOST", "SMTP_FROM"] as const) {
      if (!v[k]) ctx.addIssue({ code: "custom", path: [k], message: k + " es obligatorio con MAIL_DRIVER=smtp" });
    }
  }
});

export type Env = z.infer<typeof envSchema>;

/**
 * Pasarelas habilitadas en orden de preferencia (KAN-233): PASARELAS si esta
 * definida; si no, solo PASARELA (el comportamiento de siempre).
 */
export function pasarelasHabilitadas(env: { PASARELA?: CodigoPasarela; PASARELAS?: CodigoPasarela[] }): CodigoPasarela[] {
  return env.PASARELAS && env.PASARELAS.length > 0 ? env.PASARELAS : [env.PASARELA ?? "webpay"];
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // Una variable vacia (ej. "SMTP_HOST=" en .env.example) cuenta como no
  // definida: si no, los .optional() con min(1) rechazan el string vacio y
  // el server no arranca con el .env de ejemplo.
  const definidas = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ""));
  return envSchema.parse(definidas);
}
