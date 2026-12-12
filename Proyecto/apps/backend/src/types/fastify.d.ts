import type { EjecutoresTareas, MarcaCorreo, Planificador } from "@cotizapp/application";
import type { AlmacenArchivos, EmisorWebhook, ExtractorListaPrecios, PasarelaPago, ServicioCorreo, ServicioCourier } from "@cotizapp/domain";
import type { DbClient } from "@cotizapp/infrastructure";

declare module "fastify" {
  interface FastifyInstance {
    db: DbClient;
    almacenArchivos: AlmacenArchivos;
    uploadsMaxBytes: number;
    servicioCorreo: ServicioCorreo;
    /** Tienda y logo para el diseno de los correos (lib/mail.ts: marcaCorreo). */
    marcaCorreo: MarcaCorreo;
    adminSiteUrl: string;
    ecommerceUrl: string;
    /** Pasarela de pago por defecto y URL publica del backend para su retorno. */
    pasarelaPago: PasarelaPago;
    /** KAN-233: todas las pasarelas habilitadas (PASARELAS), la por defecto primero. */
    pasarelasPago: PasarelaPago[];
    publicBaseUrl: string;
    /** Courier (KAN-215): simulado o Envíame, segun COURIER_DRIVER. */
    servicioCourier: ServicioCourier;
    /** COURIER_CREAR_AL_DESPACHAR: crear el envio en el courier al pasar a "despachado". */
    courierCrearAlDespachar: boolean;
    /** Webhooks de aviso de venta (KAN-228): emisor HTTP y si se aceptan URL locales (solo desarrollo). */
    emisorWebhook: EmisorWebhook;
    webhookPermitirRedLocal: boolean;
    /** Carga de la lista de precios con IA (KAN-236). null = sin clave de API: 503 IA_NO_CONFIGURADA. */
    extractorListaPrecios: ExtractorListaPrecios | null;
    /** Tareas programadas (KAN-235): los jobs invocables y el planificador (null con SCHEDULER_ENABLED=false). */
    ejecutoresTareas: EjecutoresTareas;
    planificador: Planificador | null;
    /** LIQUIDACIONES_CORREO_BANCO (2026-12-12): casillas de la nomina de pago; vacio = no se envia. */
    correoBancoLiquidaciones: readonly string[];
  }
}
