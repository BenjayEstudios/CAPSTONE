import { mkdirSync } from "node:fs";
import path from "node:path";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import { errorHandler } from "../lib/error-handler.js";
import { crearPlanificador, crearProcesadorTrabajos } from "@cotizapp/application";
import { createDbClient, DrizzleTareaProgramadaRepository, DrizzleTrabajoFallidoRepository, EvaluadorCronCroner } from "@cotizapp/infrastructure";
import type { Env } from "../config/env.js";
import { crearAlmacenArchivos } from "../lib/storage.js";
import { crearServicioCorreo } from "../lib/mail.js";
import { crearColaTrabajos, crearCorreoDiferido, crearManejadoresTrabajos } from "../lib/colas.js";
import { crearPasarelasPago } from "../lib/pasarela.js";
import { crearServicioCourier } from "../lib/courier.js";
import { crearEmisorWebhook, depsAvisoVenta } from "../lib/integracion.js";
import { crearExtractorListaPrecios } from "../lib/ia.js";
import { logger, opcionesLoggerFastify } from "../lib/logger.js";
import { registerRoutes } from "../routes/index.js";
import { crearEjecutoresTareas } from "../lib/tareas-programadas.js";
import { registrarCabecerasSeguridad } from "../plugins/seguridad.js";

export async function buildApp(env: Env) {
  // trustProxy: tras Nginx, request.ip (rate limit) debe ser la IP del cliente.
  // Logger: JSON por request en producción, apagado en dev/tests (lib/logger.ts, KAN-163).
  const app = Fastify({ logger: opcionesLoggerFastify(env), trustProxy: env.FASTIFY_TRUST_PROXY });

  await app.register(cors, { origin: env.CORS_ORIGIN });
  // Cabeceras de seguridad (KAN-224): antes de las rutas y del static de /uploads.
  await registrarCabecerasSeguridad(app, env);

  // Composition root: se arman los adaptadores de infraestructura y se
  // conectan a los casos de uso de @cotizapp/application. Sin service-locator:
  // las dependencias se pasan explícitamente a cada caso de uso.
  const { db, pool } = createDbClient(env.DATABASE_URL);
  await pool.query("SELECT 1");
  logger.info("MySQL successfully connected");
  app.decorate("db", db);
  app.addHook("onClose", async () => {
    await pool.end();
  });

  // Archivos subidos: un archivo por request, tope configurable (UPLOADS_MAX_MB).
  const uploadsMaxBytes = Math.floor(env.UPLOADS_MAX_MB * 1024 * 1024);
  app.decorate("uploadsMaxBytes", uploadsMaxBytes);
  app.decorate("almacenArchivos", crearAlmacenArchivos(env));
  // Correo con plantillas de la base (KAN-234) y MAIL_REDIRIGIR_A (lib/mail.ts).
  const servicioCorreo = crearServicioCorreo(env, db);
  app.decorate("servicioCorreo", servicioCorreo);
  // Cola de trabajos (KAN-237, lib/colas.ts): con REDIS_URL, BullMQ con
  // reintentos y los agotados en trabajo_fallido; sin REDIS_URL, en memoria y
  // los correos salen directo como siempre. correoDiferido es el que usan los
  // avisos del pago; servicioCorreo (directo) queda para lo que necesita el
  // resultado en el momento (correo de prueba, invitacion, recuperacion).
  const logCola = (m: string, e?: unknown) => logger.warn(m, e instanceof Error ? { error: e.message } : e === undefined ? undefined : { error: String(e) });
  const colaTrabajos = crearColaTrabajos(env, logCola);
  app.decorate("colaTrabajos", colaTrabajos);
  app.decorate("correoDiferido", crearCorreoDiferido(colaTrabajos, servicioCorreo, logCola));
  if (colaTrabajos.modo === "redis") logger.info("Cola de trabajos con Redis activa", { intentos: env.COLA_INTENTOS, backoffMs: env.COLA_BACKOFF_MS });
  // preClose: antes de que onClose cierre el pool (un worker puede estar escribiendo en trabajo_fallido).
  app.addHook("preClose", async () => {
    await colaTrabajos.cerrar();
  });
  app.decorate("adminSiteUrl", env.ADMIN_SITE_URL);
  app.decorate("ecommerceUrl", env.ECOMMERCE_URL);
  // KAN-233: un adaptador por pasarela habilitada (PASARELAS o PASARELA); la primera es la por defecto.
  const pasarelas = crearPasarelasPago(env);
  app.decorate("pasarelasPago", pasarelas);
  app.decorate("pasarelaPago", pasarelas[0]!);
  // Courier preparado via Envíame (KAN-215); por defecto, el simulado.
  app.decorate("servicioCourier", crearServicioCourier(env, (m) => logger.warn(m)));
  app.decorate("courierCrearAlDespachar", env.COURIER_CREAR_AL_DESPACHAR);
  // API para proveedores (KAN-228): emisor del webhook de aviso de venta.
  app.decorate("emisorWebhook", crearEmisorWebhook(env));
  app.decorate("webhookPermitirRedLocal", env.WEBHOOK_PERMITIR_RED_LOCAL);
  // Workers de la cola (KAN-237): correos y, con Redis, el despacho de las
  // entregas de webhooks (outbox proveedor_webhook_entrega + cola "webhooks").
  colaTrabajos.iniciar(
    crearProcesadorTrabajos({
      manejadores: crearManejadoresTrabajos({ servicioCorreo, avisoVenta: depsAvisoVenta(db, app.emisorWebhook, colaTrabajos) }),
      trabajoFallidoRepository: new DrizzleTrabajoFallidoRepository(db),
      log: logCola
    })
  );
  app.decorate("publicBaseUrl", env.PUBLIC_BASE_URL.replace(/\/$/, ""));
  // Carga de la lista de precios con IA (KAN-236): null sin ANTHROPIC_API_KEY.
  app.decorate("extractorListaPrecios", crearExtractorListaPrecios(env, (m) => logger.warn(m)));
  // Tareas programadas (KAN-235): los jobs como funciones ("Ejecutar ahora"
  // del admin) y, con SCHEDULER_ENABLED=true, el planificador que los corre
  // segun la configuracion de tarea_programada. Se detiene en preClose, antes
  // de que onClose cierre el pool.
  const logTareas = (m: string, e?: unknown) => logger.warn(m, e instanceof Error ? { error: e.message } : e === undefined ? undefined : { error: String(e) });
  const ejecutoresTareas = crearEjecutoresTareas({ db, pool, emisorWebhook: app.emisorWebhook, colaTrabajos, log: logTareas });
  app.decorate("ejecutoresTareas", ejecutoresTareas);
  const planificador = env.SCHEDULER_ENABLED
    ? crearPlanificador({
        tareaRepository: new DrizzleTareaProgramadaRepository(db),
        evaluadorCron: new EvaluadorCronCroner(),
        ejecutores: ejecutoresTareas,
        intervaloMs: env.SCHEDULER_INTERVAL_MS,
        log: logTareas
      })
    : null;
  app.decorate("planificador", planificador);
  if (planificador) {
    app.addHook("onReady", async () => {
      planificador.iniciar();
      logger.info("Planificador de tareas programadas iniciado", { intervaloMs: env.SCHEDULER_INTERVAL_MS });
    });
    app.addHook("preClose", async () => {
      await planificador.detener();
      logger.warn("Planificador de tareas programadas detenido");
    });
  }
  // Webpay devuelve al comprador con un formulario (POST x-www-form-urlencoded).
  app.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_req, cuerpo, listo) => {
    listo(null, Object.fromEntries(new URLSearchParams(cuerpo as string)));
  });
  await app.register(multipart, { limits: { fileSize: uploadsMaxBytes, files: 1, fields: 5 } });
  // Solo lectura y sin listado de directorios. (Con STORAGE_DRIVER=spaces
  // esto no aplica: las URL apuntan al CDN.)
  const uploadsDir = path.resolve(env.UPLOADS_DIR);
  mkdirSync(uploadsDir, { recursive: true });
  await app.register(fastifyStatic, { root: uploadsDir, prefix: "/uploads/", index: false, list: false, dotfiles: "deny" });

  app.setErrorHandler(errorHandler);

  await registerRoutes(app);

  return app;
}
