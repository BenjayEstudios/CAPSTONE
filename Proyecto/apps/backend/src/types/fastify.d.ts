import type { EjecutoresTareas, Planificador } from "@cotizapp/application";
import type { AlmacenArchivos, EmisorWebhook, PasarelaPago, ServicioCorreo, ServicioCourier } from "@cotizapp/domain";
import type { DbClient } from "@cotizapp/infrastructure";

declare module "fastify" {
  interface FastifyInstance {
    db: DbClient;
    almacenArchivos: AlmacenArchivos;
    uploadsMaxBytes: number;
    servicioCorreo: ServicioCorreo;
    adminSiteUrl: string;
    ecommerceUrl: string;
    /** Pasarela de pago (Webpay Plus) y URL publica del backend para su retorno. */
    pasarelaPago: PasarelaPago;
    publicBaseUrl: string;
    /** Courier (KAN-215): simulado o Envíame, segun COURIER_DRIVER. */
    servicioCourier: ServicioCourier;
    /** COURIER_CREAR_AL_DESPACHAR: crear el envio en el courier al pasar a "despachado". */
    courierCrearAlDespachar: boolean;
    /** Webhooks de aviso de venta (KAN-228): emisor HTTP y si se aceptan URL locales (solo desarrollo). */
    emisorWebhook: EmisorWebhook;
    webhookPermitirRedLocal: boolean;
    /** Tareas programadas (KAN-235): los jobs invocables y el planificador (null con SCHEDULER_ENABLED=false). */
    ejecutoresTareas: EjecutoresTareas;
    planificador: Planificador | null;
  }
}
