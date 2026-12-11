import type {
  EntregaWebhookDto,
  EstadoEntregaWebhook,
  EventoWebhook,
  LineaVentaWebhook,
  TokenApiDto,
  WebhookProveedorDto
} from "../dtos/integracion.dto.js";
import type { OrganizacionEstado, OrganizacionTipo } from "../entities/organizacion.entity.js";
import type { RegistroAuditoria } from "./proveedor.repository.js";

// Puertos de la API para proveedores (KAN-228). Implementacion Drizzle en
// @cotizapp/infrastructure. Las escrituras que se auditan insertan su fila de
// auditoria_log en la MISMA transaccion.

export interface NuevoTokenApi {
  organizacionId: number;
  nombre: string;
  prefijo: string;
  /** SHA-256 (hex) del token completo. El token en claro nunca se guarda. */
  tokenHash: string;
  creadoPor: number;
}

/** Lo que hace falta para autenticar un request con el token. */
export interface TokenApiAutenticable {
  id: number;
  organizacionId: number;
  nombre: string;
  prefijo: string;
  creadoPor: number;
  revocadoEn: Date | null;
  organizacion: { tipo: OrganizacionTipo; estado: OrganizacionEstado };
}

export interface TokenApiRepository {
  crear(t: NuevoTokenApi, auditoria: RegistroAuditoria): Promise<TokenApiDto>;
  /** Del mas nuevo al mas viejo, activos y revocados. */
  listar(organizacionId: number): Promise<TokenApiDto[]>;
  contarActivos(organizacionId: number): Promise<number>;
  /** Solo un token de esa organizacion y aun activo. false si no existe, es ajeno o ya estaba revocado. */
  revocar(organizacionId: number, id: number, revocadoPor: number, auditoria: RegistroAuditoria): Promise<boolean>;
  buscarPorHash(tokenHash: string): Promise<TokenApiAutenticable | null>;
  /** Actualiza ultimo_uso_en (a lo mas una vez por minuto, para no escribir en cada request). */
  marcarUso(id: number): Promise<void>;
}

export interface WebhookConfigurado extends WebhookProveedorDto {
  organizacionId: number;
}

/** Datos de una orden pagada para armar el aviso de venta, por envio (= por proveedor). */
export interface DatosVentaPagada {
  ordenId: number;
  folio: string;
  pagadaEn: Date;
  envios: Array<{
    envioId: number;
    proveedorId: number;
    modalidad: "despacho" | "retiro";
    comuna: string | null;
    region: string | null;
    plazoHoras: number | null;
    costoDespacho: number;
    subtotal: number;
    lineas: LineaVentaWebhook[];
  }>;
}

export interface NuevaEntregaWebhook {
  organizacionId: number;
  evento: EventoWebhook;
  ordenId: number | null;
  /** Cuerpo JSON exacto que se envia (y se firma). */
  payload: string;
}

/** Entrega tomada para enviar: el cuerpo y el webhook vigente de su proveedor. */
export interface EntregaPorEnviar {
  id: number;
  organizacionId: number;
  evento: EventoWebhook;
  payload: string;
  intentos: number;
  /** null si el proveedor ya no tiene webhook o lo desactivo. */
  webhook: { url: string; secreto: string } | null;
}

export interface ResultadoEntregaWebhook {
  estado: Exclude<EstadoEntregaWebhook, "enviando">;
  intentos: number;
  proximoIntentoEn: Date | null;
  codigoHttp: number | null;
  error: string | null;
  entregadaEn: Date | null;
}

export interface WebhookProveedorRepository {
  obtener(organizacionId: number): Promise<WebhookConfigurado | null>;
  /** Crea o reemplaza la configuracion (una por organizacion) con su auditoria. */
  guardar(
    organizacionId: number,
    datos: { url: string; secreto: string; activo: boolean },
    usuarioId: number,
    auditoria: RegistroAuditoria
  ): Promise<WebhookConfigurado>;
  /** Webhooks activos de esas organizaciones. */
  activosDe(organizacionIds: number[]): Promise<WebhookConfigurado[]>;
  /** null si la orden no existe o no esta pagada. */
  datosVentaPagada(ordenId: number): Promise<DatosVentaPagada | null>;
  /**
   * Inserta las entregas en estado pendiente, para enviar ya. Idempotente
   * por (organizacion, evento, orden): una venta ya encolada no se duplica.
   * Devuelve los ids de las entregas nuevas.
   */
  encolar(entregas: NuevaEntregaWebhook[]): Promise<number[]>;
  /** Ids de entregas listas para enviar (pendientes vencidas o enviando abandonadas), las mas antiguas primero. */
  pendientes(ahora: Date, limite: number): Promise<number[]>;
  /**
   * Toma la entrega para enviarla (pendiente -> enviando) si esta lista; una
   * en "enviando" hace mas de `abandonoMs` se considera abandonada y se puede
   * retomar. null si otro proceso la tomo o no esta lista: asi el job y el
   * envio inmediato nunca mandan dos veces la misma.
   */
  tomar(id: number, ahora: Date, abandonoMs: number): Promise<EntregaPorEnviar | null>;
  registrarResultado(id: number, r: ResultadoEntregaWebhook): Promise<void>;
  /** Entregas por estado, de todos los proveedores (KAN-237: Cola de trabajos del admin). */
  contarPorEstado(): Promise<Partial<Record<"pendiente" | "enviando" | "entregada" | "fallida", number>>>;
  /** Las ultimas entregas de la organizacion, de la mas nueva a la mas vieja. */
  ultimas(organizacionId: number, limite: number): Promise<EntregaWebhookDto[]>;
}
