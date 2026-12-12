import {
  generarLiquidacionesSchema,
  listarCorridasQuerySchema,
  listarLiquidacionesQuerySchema,
  pagarLiquidacionSchema,
  type CalculoLiquidacion,
  type CorridaLiquidacion,
  type GeneradorNominaPago,
  type LiquidacionRepository,
  type LiquidacionTipo,
  type OrigenCorrida,
  type ServicioCorreo,
  type OrdenEnvio,
  type RangoLiquidacion,
  type UsuarioRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { clp } from "./correo-bloques.js";
import { plantillaNominaLiquidaciones } from "./correos.js";
import { armarNominaPago, nombreArchivoNomina } from "./nomina-pago.js";
import { cumpleRequisito } from "./verificar-permisos.use-case.js";

/** Zona horaria de negocio: las semanas de liquidacion van de lunes 00:00 a domingo 23:59 hora de Chile. */
export const ZONA_LIQUIDACIONES = "America/Santiago";
const MAX_DIAS_RANGO = 31;

// ---- Fechas en America/Santiago (sin librerias) ----
const partes = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONA_LIQUIDACIONES, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit"
});
function offsetMs(instante: Date): number {
  const p = Object.fromEntries(partes.formatToParts(instante).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - Math.floor(instante.getTime() / 1000) * 1000;
}
/** Fecha calendario (YYYY-MM-DD) de un instante en hora de Chile. */
export function fechaChile(instante: Date): string {
  const p = Object.fromEntries(partes.formatToParts(instante).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
/** Instante en que empieza el dia `ymd` en hora de Chile (maneja horario de verano). */
export function inicioDiaChile(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  const base = Date.UTC(y!, m! - 1, d!);
  let t = base - offsetMs(new Date(base));
  t = base - offsetMs(new Date(t));
  return new Date(t);
}
export function sumarDias(ymd: string, dias: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
/** Semana anterior completa (lunes a domingo) respecto de `ahora`, en hora de Chile. */
export function semanaAnterior(ahora: Date): { desde: string; hasta: string } {
  const hoy = fechaChile(ahora);
  const dow = new Date(`${hoy}T00:00:00Z`).getUTCDay(); // 0 = domingo
  const lunesActual = sumarDias(hoy, -((dow + 6) % 7));
  return { desde: sumarDias(lunesActual, -7), hasta: sumarDias(lunesActual, -1) };
}
export function rangoDe(desde: string, hasta: string): RangoLiquidacion {
  return { periodoDesde: desde, periodoHasta: hasta, desde: inicioDiaChile(desde), hasta: inicioDiaChile(sumarDias(hasta, 1)) };
}

/**
 * Montos de un envio entregado: bruto = subtotal + costo de despacho (lo que cobra el proveedor),
 * comision = comision_monto del envio (NULL/ausente = 0: el negocio aun no define la comision), neto = bruto - comision.
 */
export function calcularLiquidacion(envios: OrdenEnvio[]): CalculoLiquidacion {
  const detalle = envios.map((e) => {
    const montoBruto = e.subtotal + (e.costoDespacho ?? 0);
    const comision = Math.min(montoBruto, e.comisionMonto ?? 0);
    return { envioId: e.id, montoBruto, comision, montoNeto: montoBruto - comision };
  });
  const sum = (k: "montoBruto" | "comision" | "montoNeto") => detalle.reduce((a, x) => a + x[k], 0);
  return { montoBruto: sum("montoBruto"), comision: sum("comision"), montoNeto: sum("montoNeto"), envios: detalle };
}

// ---- Casos de uso ----
interface Deps {
  liquidacionRepository: LiquidacionRepository;
  ahora?: () => Date;
}

/** `actorId` null = ejecutado por el job programado. */
export function generarLiquidaciones(deps: Deps) {
  return async (input: unknown, actorId: number | null) => {
    const dto = validar(generarLiquidacionesSchema, input ?? {});
    let desde: string;
    let hasta: string;
    if (dto.desde) {
      desde = dto.desde;
      hasta = dto.hasta ?? sumarDias(desde, 6);
    } else {
      if (dto.hasta) throw new ErrorAplicacion(400, "VALIDACION", "hasta: requiere desde");
      ({ desde, hasta } = semanaAnterior((deps.ahora ?? (() => new Date()))()));
    }
    if (hasta < desde) throw new ErrorAplicacion(400, "VALIDACION", "hasta: no puede ser anterior a desde");
    if (new Date(`${hasta}T00:00:00Z`).getTime() - new Date(`${desde}T00:00:00Z`).getTime() > (MAX_DIAS_RANGO - 1) * 86_400_000) {
      throw new ErrorAplicacion(400, "VALIDACION", `El rango no puede superar ${MAX_DIAS_RANGO} dias`);
    }
    const rango = rangoDe(desde, hasta);
    const proveedores = await deps.liquidacionRepository.proveedoresConPendientes(rango);
    const liquidaciones = [];
    const errores: Array<{ proveedorId: number; mensaje: string }> = [];
    for (const proveedorId of proveedores) {
      try {
        const l = await deps.liquidacionRepository.liquidarProveedor(proveedorId, rango, calcularLiquidacion, actorId);
        if (l) liquidaciones.push(l);
      } catch (e) {
        errores.push({ proveedorId, mensaje: e instanceof Error ? e.message : "Error desconocido" });
      }
    }
    return {
      periodoDesde: desde,
      periodoHasta: hasta,
      zonaHoraria: ZONA_LIQUIDACIONES,
      creadas: liquidaciones.length,
      montoBruto: liquidaciones.reduce((a, l) => a + l.montoBruto, 0),
      comision: liquidaciones.reduce((a, l) => a + l.comision, 0),
      montoNeto: liquidaciones.reduce((a, l) => a + l.montoNeto, 0),
      liquidaciones,
      errores
    };
  };
}

export function listarLiquidaciones(deps: Deps) {
  return async (input: unknown, forzarProveedorId?: number) => {
    const f = validar(listarLiquidacionesQuerySchema, input);
    const filtros = forzarProveedorId !== undefined ? { ...f, proveedorId: forzarProveedorId } : f;
    const { items, total } = await deps.liquidacionRepository.listar(filtros);
    return { items, pagina: f.pagina, tamano: f.tamano, total, totalPaginas: Math.max(1, Math.ceil(total / f.tamano)) };
  };
}

export function obtenerLiquidacion(deps: Deps) {
  return async (id: number) => {
    const r = await deps.liquidacionRepository.buscarPorId(id);
    if (!r) throw new ErrorAplicacion(404, "LIQUIDACION_NO_ENCONTRADA", "Liquidacion no encontrada");
    return { ...r.liquidacion, envios: r.envios };
  };
}

export function pagarLiquidacion(deps: Deps) {
  return async (id: number, input: unknown, actorId: number) => {
    const { fechaPago } = validar(pagarLiquidacionSchema, input);
    // Mediodia UTC: cae el mismo dia calendario en Chile (UTC-3/-4).
    const r = await deps.liquidacionRepository.marcarPagada(id, new Date(`${fechaPago}T12:00:00Z`), actorId);
    if (r.resultado === "no_existe") throw new ErrorAplicacion(404, "LIQUIDACION_NO_ENCONTRADA", "Liquidacion no encontrada");
    if (r.resultado === "ya_pagada") throw new ErrorAplicacion(409, "LIQUIDACION_YA_PAGADA", "La liquidacion ya esta pagada");
    return r.liquidacion;
  };
}

/** Organizacion proveedora del usuario (permiso ver_ordenes_propias); si no, 401/403. */
export async function proveedorDelUsuario(deps: { usuarioRepository: UsuarioRepository }, usuarioId: number): Promise<number> {
  const ctx = await deps.usuarioRepository.buscarPorId(usuarioId);
  if (!ctx || ctx.usuario.estado !== "activo") throw new ErrorAplicacion(401, "UNAUTHORIZED", "Sesion invalida");
  if (ctx.organizacion.tipo !== "proveedor" || !cumpleRequisito(ctx.rol.permisos, { codigo: "ver_ordenes_propias" })) {
    throw new ErrorAplicacion(403, "FORBIDDEN", "No tienes permiso para esto");
  }
  return ctx.organizacion.id;
}

/** Liquidaciones del proveedor autenticado (permiso ver_ordenes_propias, organizacion tipo proveedor). */
export function listarMisLiquidaciones(deps: Deps & { usuarioRepository: UsuarioRepository }) {
  return async (usuarioId: number, input: unknown) => listarLiquidaciones(deps)(input, await proveedorDelUsuario(deps, usuarioId));
}

/**
 * GET /liquidaciones/mias/:id (KAN-111): el detalle con los envios incluidos,
 * solo si es del proveedor de la sesion (una ajena responde 404, igual que
 * una que no existe).
 */
export function obtenerMiLiquidacion(deps: Deps & { usuarioRepository: UsuarioRepository }) {
  return async (usuarioId: number, id: number) => {
    const proveedorId = await proveedorDelUsuario(deps, usuarioId);
    const r = await deps.liquidacionRepository.buscarPorId(id);
    if (!r || r.liquidacion.proveedorId !== proveedorId) throw new ErrorAplicacion(404, "LIQUIDACION_NO_ENCONTRADA", "Liquidacion no encontrada");
    return { ...r.liquidacion, envios: r.envios };
  };
}

// ---------------------------------------------------------------------------
// Corridas y nomina de pago (2026-12-12)

export interface DepsCorridas {
  liquidacionRepository: LiquidacionRepository;
  /** Sin el no se arma el Excel (ni se envia el correo). */
  generadorNomina?: GeneradorNominaPago;
  servicioCorreo?: ServicioCorreo;
  /** LIQUIDACIONES_CORREO_BANCO: vacio = no se envia. */
  correoBanco?: readonly string[];
  /** ADMIN_SITE_URL: el boton "Ver liquidaciones" del correo. */
  urlAdmin?: string;
  ahora?: () => Date;
  log?: (mensaje: string, error?: unknown) => void;
}

export interface ResultadoCorreoCorrida {
  enviado: boolean;
  para: string | null;
  error: string | null;
}

const fechaCorta = (ymd: string) => `${ymd.slice(8, 10)}-${ymd.slice(5, 7)}-${ymd.slice(0, 4)}`;
export const textoPeriodo = (desde: string, hasta: string) => `${fechaCorta(desde)} al ${fechaCorta(hasta)}`;

/** El Excel de una corrida y su nombre de archivo. 404 CORRIDA_NO_ENCONTRADA. */
export function generarArchivoNomina(deps: Pick<DepsCorridas, "liquidacionRepository" | "generadorNomina" | "ahora">) {
  return async (corridaId: number) => {
    const corrida = Number.isInteger(corridaId) && corridaId > 0 ? await deps.liquidacionRepository.buscarCorrida(corridaId) : null;
    if (!corrida) throw new ErrorAplicacion(404, "CORRIDA_NO_ENCONTRADA", "Corrida de liquidaciones no encontrada");
    if (!deps.generadorNomina) throw new ErrorAplicacion(503, "NOMINA_NO_DISPONIBLE", "La nómina de pago no está disponible");
    const filas = await deps.liquidacionRepository.filasNomina(corrida.id);
    const nomina = armarNominaPago(corrida, filas, (deps.ahora ?? (() => new Date()))());
    const contenido = await deps.generadorNomina.generar(nomina);
    return {
      corrida,
      filas,
      nomina,
      contenido,
      mime: deps.generadorNomina.mime,
      nombreArchivo: nombreArchivoNomina(corrida, deps.generadorNomina.extension)
    };
  };
}

/**
 * Envia el Excel de la corrida a LIQUIDACIONES_CORREO_BANCO y deja el
 * resultado en la corrida. Nunca lanza: las liquidaciones ya quedaron.
 */
async function enviarNomina(deps: DepsCorridas, corrida: CorridaLiquidacion): Promise<ResultadoCorreoCorrida> {
  const casillas = (deps.correoBanco ?? []).filter(Boolean);
  if (!casillas.length || !deps.servicioCorreo || !deps.generadorNomina) return { enviado: false, para: null, error: null };
  const para = casillas.join(", ");
  let resultado: ResultadoCorreoCorrida;
  try {
    const a = await generarArchivoNomina(deps)(corrida.id);
    const avisos: string[] = [];
    if (corrida.tipo === "anticipada") {
      const proveedor = a.filas[0]?.razonSocial ?? "un proveedor";
      const anticipo = a.filas.reduce((suma, x) => suma + x.comisionAnticipo, 0);
      const ids = a.filas.map((x) => `#${x.liquidacionId}`).join(", ");
      avisos.push(`Depósito anticipado pedido por ${proveedor}, fuera del martes acordado: liquidación ${ids}, con comisión de anticipo de ${clp(anticipo)} ya descontada.`);
    }
    if (a.nomina.sinDatos.length) {
      const n = a.nomina.sinDatos.length;
      avisos.push(`Faltan datos bancarios de ${n} ${n === 1 ? "proveedor" : "proveedores"}: revisa la hoja «Sin datos bancarios».`);
    }
    await deps.servicioCorreo.enviar(
      plantillaNominaLiquidaciones({
        para,
        corrida: corrida.id,
        tipo: corrida.tipo,
        periodo: textoPeriodo(corrida.periodoDesde, corrida.periodoHasta),
        cantidad: corrida.cantidad,
        total: corrida.montoNeto,
        aviso: avisos.join(" "),
        adjunto: { nombre: a.nombreArchivo, tipo: a.mime, contenido: a.contenido },
        urlLiquidaciones: deps.urlAdmin ? `${deps.urlAdmin.replace(/\/+$/, "")}/liquidaciones` : undefined
      })
    );
    resultado = { enviado: true, para, error: null };
  } catch (err) {
    deps.log?.(`No se pudo enviar la nomina de la corrida ${corrida.id}`, err);
    resultado = { enviado: false, para: null, error: err instanceof Error ? err.message : String(err) };
  }
  try {
    await deps.liquidacionRepository.registrarCorreoCorrida(corrida.id, {
      enviadoA: resultado.enviado ? para : null,
      enviadoEn: resultado.enviado ? (deps.ahora ?? (() => new Date()))() : null,
      error: resultado.error
    });
  } catch (err) {
    deps.log?.(`No se pudo registrar el correo de la corrida ${corrida.id}`, err);
  }
  return resultado;
}

/** Crea la corrida de esas liquidaciones y envia su nomina. */
export function registrarCorrida(deps: DepsCorridas) {
  return async (d: {
    tipo: LiquidacionTipo;
    origen: OrigenCorrida;
    periodoDesde: string;
    periodoHasta: string;
    creadaPor: number | null;
    liquidacionIds: number[];
  }) => {
    const corrida = await deps.liquidacionRepository.crearCorrida(d);
    const correo = await enviarNomina(deps, corrida);
    const final = (await deps.liquidacionRepository.buscarCorrida(corrida.id).catch(() => null)) ?? corrida;
    return { corrida: final, correo };
  };
}

/**
 * La liquidacion semanal completa: genera las liquidaciones (misma logica de
 * siempre, generarLiquidaciones) y, si hubo alguna, su corrida con el Excel
 * de nomina y el correo. Si la corrida falla, las liquidaciones ya quedaron:
 * se informa en `errorCorrida`. La usan la tarea programada (origen "tarea")
 * y POST /liquidaciones/generar (origen "manual").
 */
export function generarLiquidacionesConNomina(deps: DepsCorridas) {
  return async (input: unknown, actorId: number | null, origen: Exclude<OrigenCorrida, "proveedor">) => {
    const r = await generarLiquidaciones(deps)(input, actorId);
    let corrida: CorridaLiquidacion | null = null;
    let correo: ResultadoCorreoCorrida | null = null;
    let errorCorrida: string | null = null;
    if (r.liquidaciones.length) {
      try {
        ({ corrida, correo } = await registrarCorrida(deps)({
          tipo: "semanal",
          origen,
          periodoDesde: r.periodoDesde,
          periodoHasta: r.periodoHasta,
          creadaPor: actorId,
          liquidacionIds: r.liquidaciones.map((l) => l.id)
        }));
      } catch (err) {
        deps.log?.("No se pudo registrar la corrida de liquidaciones", err);
        errorCorrida = err instanceof Error ? err.message : String(err);
      }
    }
    return { ...r, corrida, correo, errorCorrida };
  };
}

export function listarCorridas(deps: Pick<DepsCorridas, "liquidacionRepository">) {
  return async (input: unknown) => {
    const f = validar(listarCorridasQuerySchema, input ?? {});
    const { items, total } = await deps.liquidacionRepository.listarCorridas(f);
    return { items, pagina: f.pagina, tamano: f.tamano, total, totalPaginas: Math.max(1, Math.ceil(total / f.tamano)) };
  };
}

// La liquidacion anticipada (solicitud del proveedor y aprobacion del admin)
// vive en anticipos.use-cases.ts (2026-12-12).
