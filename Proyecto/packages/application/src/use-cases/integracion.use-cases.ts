import {
  FORMATO_TOKEN_API,
  LARGO_PREFIJO_VISIBLE,
  MAX_TOKENS_ACTIVOS,
  PREFIJO_TOKEN_API,
  cambioOfertaIntegracionSchema,
  configurarWebhookSchema,
  crearTokenApiSchema,
  actualizarOfertasLoteSchema,
  idParamSchema,
  listarOfertasIntegracionQuerySchema,
  type EntregaWebhookDto,
  type OfertaIntegracionDto,
  type OfertaProveedorDto,
  type OrganizacionEstado,
  type ResultadoCambioIntegracion,
  type TokenApiCreadoDto,
  type TokenApiDto,
  type TokenApiRepository,
  type UsuarioConContexto,
  type UsuarioRepository,
  type WebhookProveedorDto,
  type WebhookProveedorRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { aplicarCambiosOferta, type DepsOfertas } from "./ofertas.use-cases.js";
import { encolarEventoPrueba, entregarWebhook, type DepsAvisoVenta } from "./aviso-venta.use-cases.js";

// API para proveedores (KAN-228). El proveedor se conecta con un token que
// emite Cotizapp desde su panel; nunca le pedimos claves de su sistema.
// - Tokens y webhook: el panel del proveedor, con su sesion normal y el
//   permiso publicar_precio_stock en "total" (lo exige la ruta).
// - API de integracion (/integracion/v1): autenticada con el token. Todo
//   ocurre sobre la organizacion del token; una oferta ajena responde 404.

/**
 * Primitivas criptograficas inyectadas por apps/backend (application no
 * conoce node:crypto, igual que en la recuperacion de clave).
 */
export interface CriptoIntegracion {
  /** `bytes` aleatorios seguros en base64url (32 bytes -> 43 caracteres). */
  aleatorio(bytes: number): string;
  /** SHA-256 en hex. */
  sha256(texto: string): string;
  /** HMAC-SHA256 en hex. */
  hmacSha256(secreto: string, texto: string): string;
}

/** Quien llama a la API de integracion: el token y su organizacion. */
export interface CredencialIntegracion {
  tokenId: number;
  prefijo: string;
  nombre: string;
  organizacionId: number;
  organizacionEstado: OrganizacionEstado;
  /** Quien creo el token: queda como autor en el historial de precios y la auditoria. */
  usuarioId: number;
}

async function proveedorDeSesion(usuarioRepository: UsuarioRepository, usuarioId: number): Promise<UsuarioConContexto> {
  const ctx = await usuarioRepository.buscarPorId(usuarioId);
  if (!ctx || ctx.usuario.estado === "suspendido") throw new ErrorAplicacion(401, "UNAUTHORIZED", "Sesion invalida");
  if (ctx.organizacion.tipo !== "proveedor") {
    throw new ErrorAplicacion(403, "SOLO_PROVEEDORES", "Solo un proveedor puede gestionar sus integraciones");
  }
  return ctx;
}

// ---------------------------------------------------------------- tokens

interface DepsTokens {
  tokenApiRepository: TokenApiRepository;
  usuarioRepository: UsuarioRepository;
  cripto: CriptoIntegracion;
}

/** Token nuevo: "ctz_" + 32 bytes aleatorios en base64url (256 bits). */
export function generarTokenApi(cripto: CriptoIntegracion): { token: string; prefijo: string; hash: string } {
  const token = PREFIJO_TOKEN_API + cripto.aleatorio(32);
  return { token, prefijo: token.slice(0, LARGO_PREFIJO_VISIBLE), hash: cripto.sha256(token) };
}

// POST /proveedor/integracion/tokens: el token completo se devuelve UNA vez.
export function crearTokenApi(deps: DepsTokens) {
  return async (usuarioId: number, input: unknown): Promise<TokenApiCreadoDto> => {
    const ctx = await proveedorDeSesion(deps.usuarioRepository, usuarioId);
    const { nombre } = validar(crearTokenApiSchema, input);
    if ((await deps.tokenApiRepository.contarActivos(ctx.organizacion.id)) >= MAX_TOKENS_ACTIVOS) {
      throw new ErrorAplicacion(409, "LIMITE_TOKENS", `Puedes tener hasta ${MAX_TOKENS_ACTIVOS} tokens activos: revoca uno que no uses`);
    }
    const { token, prefijo, hash } = generarTokenApi(deps.cripto);
    const creado = await deps.tokenApiRepository.crear(
      { organizacionId: ctx.organizacion.id, nombre, prefijo, tokenHash: hash, creadoPor: usuarioId },
      {
        usuarioId,
        entidad: "proveedor_api_token",
        entidadId: 0, // el repositorio pone el id del token
        accion: "crear",
        datosAntes: null,
        // Nunca el token ni su hash: solo lo que sirve para reconocerlo.
        datosDespues: { organizacionId: ctx.organizacion.id, nombre, prefijo }
      }
    );
    return { ...creado, token };
  };
}

// GET /proveedor/integracion/tokens: sin el secreto.
export function listarTokensApi(deps: Omit<DepsTokens, "cripto">) {
  return async (usuarioId: number): Promise<{ items: TokenApiDto[] }> => {
    const ctx = await proveedorDeSesion(deps.usuarioRepository, usuarioId);
    return { items: await deps.tokenApiRepository.listar(ctx.organizacion.id) };
  };
}

// DELETE /proveedor/integracion/tokens/:id: deja de servir de inmediato.
export function revocarTokenApi(deps: Omit<DepsTokens, "cripto">) {
  return async (usuarioId: number, params: unknown): Promise<void> => {
    const ctx = await proveedorDeSesion(deps.usuarioRepository, usuarioId);
    const { id } = validar(idParamSchema, params);
    const ok = await deps.tokenApiRepository.revocar(ctx.organizacion.id, id, usuarioId, {
      usuarioId,
      entidad: "proveedor_api_token",
      entidadId: id,
      accion: "eliminar",
      datosAntes: { estado: "activo" },
      datosDespues: { operacion: "revocar_token", organizacionId: ctx.organizacion.id }
    });
    // Ajeno, inexistente o ya revocado: 404 (no revela tokens de otros).
    if (!ok) throw new ErrorAplicacion(404, "TOKEN_NO_ENCONTRADO", "El token no existe o ya estaba revocado");
  };
}

/**
 * preHandler de la API de integracion: valida el formato, busca por el hash,
 * rechaza revocados y organizaciones que no son proveedores activos
 * (suspendida = 403 PROVEEDOR_SUSPENDIDO; en revision = 403
 * PROVEEDOR_EN_REVISION desde KAN-259, igual que el panel), y marca el
 * ultimo uso.
 */
export function autenticarTokenApi(deps: { tokenApiRepository: TokenApiRepository; cripto: CriptoIntegracion }) {
  return async (token: string | null | undefined): Promise<CredencialIntegracion> => {
    if (!token || !FORMATO_TOKEN_API.test(token)) {
      throw new ErrorAplicacion(401, "TOKEN_INVALIDO", "Falta el token de API o no tiene el formato ctz_...");
    }
    const t = await deps.tokenApiRepository.buscarPorHash(deps.cripto.sha256(token));
    if (!t) throw new ErrorAplicacion(401, "TOKEN_INVALIDO", "Token de API invalido");
    if (t.revocadoEn) throw new ErrorAplicacion(401, "TOKEN_REVOCADO", "El token fue revocado: crea uno nuevo en tu panel");
    if (t.organizacion.tipo !== "proveedor") throw new ErrorAplicacion(403, "SOLO_PROVEEDORES", "El token no es de un proveedor");
    if (t.organizacion.estado === "suspendida") throw new ErrorAplicacion(403, "PROVEEDOR_SUSPENDIDO", "La cuenta del proveedor esta suspendida");
    if (t.organizacion.estado === "en_revision") {
      throw new ErrorAplicacion(403, "PROVEEDOR_EN_REVISION", "La empresa esta en revision: la API se habilita cuando se aprueba");
    }
    await deps.tokenApiRepository.marcarUso(t.id);
    return {
      tokenId: t.id,
      prefijo: t.prefijo,
      nombre: t.nombre,
      organizacionId: t.organizacionId,
      organizacionEstado: t.organizacion.estado,
      usuarioId: t.creadoPor
    };
  };
}

// ---------------------------------------------------------------- webhook (panel)

interface DepsWebhookPanel {
  webhookRepository: WebhookProveedorRepository;
  usuarioRepository: UsuarioRepository;
  cripto: CriptoIntegracion;
  /** Solo desarrollo (WEBHOOK_PERMITIR_RED_LOCAL): acepta http:// para un receptor local. */
  permitirHttp?: boolean;
}

const nuevoSecreto = (cripto: CriptoIntegracion) => `whsec_${cripto.aleatorio(32)}`;
const sinOrganizacion = ({ organizacionId: _o, ...w }: WebhookProveedorDto & { organizacionId?: number }): WebhookProveedorDto => w;

// GET /proveedor/integracion/webhook: null si no hay.
export function obtenerWebhook(deps: Omit<DepsWebhookPanel, "cripto">) {
  return async (usuarioId: number): Promise<{ webhook: WebhookProveedorDto | null }> => {
    const ctx = await proveedorDeSesion(deps.usuarioRepository, usuarioId);
    const w = await deps.webhookRepository.obtener(ctx.organizacion.id);
    return { webhook: w ? sinOrganizacion(w) : null };
  };
}

// PUT /proveedor/integracion/webhook: crea o cambia URL/activo. El secreto se
// genera la primera vez y se conserva al editar (se cambia con regenerar).
export function configurarWebhook(deps: DepsWebhookPanel) {
  return async (usuarioId: number, input: unknown): Promise<{ webhook: WebhookProveedorDto }> => {
    const ctx = await proveedorDeSesion(deps.usuarioRepository, usuarioId);
    const d = validar(configurarWebhookSchema, input);
    if (!d.url.toLowerCase().startsWith("https://") && !deps.permitirHttp) {
      throw new ErrorAplicacion(400, "WEBHOOK_SOLO_HTTPS", "La URL del webhook debe ser https://");
    }
    const antes = await deps.webhookRepository.obtener(ctx.organizacion.id);
    const w = await deps.webhookRepository.guardar(
      ctx.organizacion.id,
      { url: d.url, activo: d.activo, secreto: antes?.secreto ?? nuevoSecreto(deps.cripto) },
      usuarioId,
      {
        usuarioId,
        entidad: "proveedor_webhook",
        entidadId: 0, // el repositorio pone el id
        accion: antes ? "editar" : "crear",
        datosAntes: antes ? { url: antes.url, activo: antes.activo } : null,
        datosDespues: { organizacionId: ctx.organizacion.id, url: d.url, activo: d.activo }
      }
    );
    return { webhook: sinOrganizacion(w) };
  };
}

// POST /proveedor/integracion/webhook/secreto: el anterior deja de valer.
export function regenerarSecretoWebhook(deps: DepsWebhookPanel) {
  return async (usuarioId: number): Promise<{ webhook: WebhookProveedorDto }> => {
    const ctx = await proveedorDeSesion(deps.usuarioRepository, usuarioId);
    const antes = await deps.webhookRepository.obtener(ctx.organizacion.id);
    if (!antes) throw new ErrorAplicacion(404, "WEBHOOK_NO_CONFIGURADO", "Primero configura la URL del webhook");
    const w = await deps.webhookRepository.guardar(
      ctx.organizacion.id,
      { url: antes.url, activo: antes.activo, secreto: nuevoSecreto(deps.cripto) },
      usuarioId,
      {
        usuarioId,
        entidad: "proveedor_webhook",
        entidadId: 0,
        accion: "editar",
        datosAntes: null,
        datosDespues: { organizacionId: ctx.organizacion.id, operacion: "regenerar_secreto" }
      }
    );
    return { webhook: sinOrganizacion(w) };
  };
}

// POST /proveedor/integracion/webhook/prueba: encola un evento "prueba" y lo
// envia en el momento (un solo intento) para mostrar el resultado.
export function enviarEventoPruebaWebhook(deps: { usuarioRepository: UsuarioRepository } & DepsAvisoVenta) {
  return async (usuarioId: number): Promise<{ entrega: EntregaWebhookDto | null }> => {
    const ctx = await proveedorDeSesion(deps.usuarioRepository, usuarioId);
    const w = await deps.webhookRepository.obtener(ctx.organizacion.id);
    if (!w) throw new ErrorAplicacion(404, "WEBHOOK_NO_CONFIGURADO", "Primero configura la URL del webhook");
    if (!w.activo) throw new ErrorAplicacion(409, "WEBHOOK_INACTIVO", "El webhook esta desactivado");
    const id = await encolarEventoPrueba(deps)(ctx.organizacion.id);
    await entregarWebhook(deps)(id);
    const entrega = (await deps.webhookRepository.ultimas(ctx.organizacion.id, 20)).find((e) => e.id === id) ?? null;
    return { entrega };
  };
}

// GET /proveedor/integracion/webhook/entregas: las ultimas 20.
export function listarEntregasWebhook(deps: { webhookRepository: WebhookProveedorRepository; usuarioRepository: UsuarioRepository }) {
  return async (usuarioId: number): Promise<{ items: EntregaWebhookDto[] }> => {
    const ctx = await proveedorDeSesion(deps.usuarioRepository, usuarioId);
    return { items: await deps.webhookRepository.ultimas(ctx.organizacion.id, 20) };
  };
}

// ---------------------------------------------------------------- API de integracion (token)

export function aOfertaIntegracion(o: OfertaProveedorDto): OfertaIntegracionDto {
  return {
    ofertaId: o.id,
    productoId: o.productoId,
    sku: o.producto.sku,
    ean: o.producto.ean ?? null,
    producto: o.producto.nombre,
    formato: o.producto.formato,
    unidadesPorCaja: o.unidadesPorCaja,
    precioPorCaja: o.precioUnitario,
    cajasDisponibles: o.cajasDisponibles,
    estado: o.estado,
    actualizadaEn: o.actualizadaEn
  };
}

// GET /integracion/v1/ofertas?estado&q&pagina&tamano
export function listarOfertasIntegracion(deps: Pick<DepsOfertas, "ofertaRepository">) {
  return async (cred: CredencialIntegracion, input: unknown) => {
    const f = validar(listarOfertasIntegracionQuerySchema, input);
    const { items, total } = await deps.ofertaRepository.listarDeProveedor(cred.organizacionId, f);
    return { items: items.map(aOfertaIntegracion), total, pagina: f.pagina, tamano: f.tamano };
  };
}

const errorDe = (indice: number, err: unknown): ResultadoCambioIntegracion => {
  if (err instanceof ErrorAplicacion) return { indice, ok: false, error: { code: err.code, message: err.message } };
  throw err; // un error inesperado (base caida) corta el lote con 500
};

/**
 * PATCH /integracion/v1/ofertas: actualiza en lote cupo (cajasDisponibles),
 * precio por caja y estado (publicada | pausada). Cada cambio se valida y
 * aplica por separado, con las mismas reglas que PATCH /ofertas/:id
 * (aplicarCambiosOferta) mas una fila de auditoria por oferta: un error en
 * uno no deshace los demas, y la respuesta trae el resultado de cada uno.
 */
export function actualizarOfertasIntegracion(deps: DepsOfertas) {
  return async (cred: CredencialIntegracion, input: unknown) => {
    const { ofertas } = validar(actualizarOfertasLoteSchema, input);
    const ctx = { organizacion: { id: cred.organizacionId, estado: cred.organizacionEstado } };
    const resultados: ResultadoCambioIntegracion[] = [];
    for (const [indice, crudo] of ofertas.entries()) {
      try {
        const c = validar(cambioOfertaIntegracionSchema, crudo);
        const antes =
          c.ofertaId !== undefined
            ? await deps.ofertaRepository.buscarPorId(c.ofertaId)
            : await deps.ofertaRepository.buscarDeProveedorPorCodigo(cred.organizacionId, c.sku !== undefined ? { sku: c.sku } : { ean: c.ean as string });
        // Ajena o inexistente: 404, igual que en el panel.
        if (!antes || antes.proveedorId !== cred.organizacionId) {
          throw new ErrorAplicacion(404, "OFERTA_NO_ENCONTRADA", "No tienes una oferta con ese identificador");
        }
        const cambios = { cajasDisponibles: c.cajasDisponibles, precioUnitario: c.precioPorCaja, estado: c.estado };
        const motivo = c.motivo ? `${c.motivo} (API ${cred.prefijo})` : `Actualizacion por API (${cred.prefijo})`;
        const r = await aplicarCambiosOferta(deps, ctx, cred.usuarioId, antes, cambios, motivo, (o) => ({
          usuarioId: cred.usuarioId,
          entidad: "oferta",
          entidadId: o.id,
          accion: "editar",
          datosAntes: { precioUnitario: o.precioUnitario, cajasDisponibles: o.cajasDisponibles, estado: o.estado },
          datosDespues: {
            origen: "api_integracion",
            tokenId: cred.tokenId,
            token: cred.prefijo,
            ...Object.fromEntries(Object.entries(cambios).filter(([, v]) => v !== undefined))
          }
        }));
        resultados.push({
          indice,
          ok: true,
          oferta: aOfertaIntegracion(r.oferta),
          revisionPrecio: r.revisionPrecio ? { casoId: r.revisionPrecio.casoId } : null
        });
      } catch (err) {
        resultados.push(errorDe(indice, err));
      }
    }
    const actualizadas = resultados.filter((r) => r.ok).length;
    return { actualizadas, fallidas: resultados.length - actualizadas, resultados };
  };
}
