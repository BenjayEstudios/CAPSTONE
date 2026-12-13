import bcrypt from "bcryptjs";
import {
  actualizarPerfilCuentaSchema,
  cambiarClaveSchema,
  type CambiosPerfilCuenta,
  type ComunaRepository,
  type CuentaRepository,
  type PerfilCuentaDto,
  type RegistroAuditoria,
  type UsuarioRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";

// "Mi perfil" (2026-12-12): GET/PATCH /cuenta/perfil y POST /cuenta/contrasena.
// El usuario sale siempre del token (nunca de la URL ni del body).

const COSTO_BCRYPT = 10;

const sinSesion = () => new ErrorAplicacion(401, "UNAUTHORIZED", "Sesion invalida");

async function cargar(cuentaRepository: CuentaRepository, usuarioId: number): Promise<PerfilCuentaDto> {
  const p = Number.isInteger(usuarioId) ? await cuentaRepository.perfil(usuarioId) : null;
  if (!p) throw sinSesion();
  return p;
}

/** GET /cuenta/perfil */
export function obtenerPerfilCuenta(deps: { cuentaRepository: CuentaRepository }) {
  return async (usuarioId: number): Promise<PerfilCuentaDto> => cargar(deps.cuentaRepository, usuarioId);
}

/** Copia en `destino` los campos de `nuevos` que cambian respecto de `actual`, y anota antes/despues. */
function diferencias<T extends Record<string, unknown>>(
  actual: Record<string, unknown>,
  nuevos: T,
  antes: Record<string, unknown>,
  despues: Record<string, unknown>
): Partial<T> {
  const cambios: Partial<T> = {};
  for (const [campo, valor] of Object.entries(nuevos)) {
    if (valor === undefined || valor === actual[campo]) continue;
    (cambios as Record<string, unknown>)[campo] = valor;
    antes[campo] = actual[campo] ?? null;
    despues[campo] = valor;
  }
  return cambios;
}

/**
 * PATCH /cuenta/perfil. Reglas:
 * - nombre y telefono: cualquier usuario con sesion.
 * - empresa y direccion: solo organizaciones tipo cliente (403 ORGANIZACION_NO_EDITABLE).
 * - comuna inexistente: 400 VALIDACION; RUT de otra organizacion: 409 RUT_EN_USO.
 * - la direccion nueva no pisa la anterior (las ordenes pasadas citan la suya).
 * Devuelve el perfil actualizado; la auditoria guarda solo lo que cambio.
 */
export function actualizarPerfilCuenta(deps: { cuentaRepository: CuentaRepository; comunaRepository: ComunaRepository }) {
  return async (usuarioId: number, input: unknown): Promise<PerfilCuentaDto> => {
    const actual = await cargar(deps.cuentaRepository, usuarioId);
    const dto = validar(actualizarPerfilCuentaSchema, input);
    if ((dto.empresa || dto.direccion) && !actual.organizacion.editable) {
      throw new ErrorAplicacion(
        403,
        "ORGANIZACION_NO_EDITABLE",
        "Los datos de la empresa del proveedor se editan en Perfil de empresa"
      );
    }
    if (dto.direccion) {
      const existentes = new Set((await deps.comunaRepository.listar()).map((c) => c.id));
      if (!existentes.has(dto.direccion.comunaId)) throw new ErrorAplicacion(400, "VALIDACION", "direccion.comunaId: la comuna no existe");
    }

    const cambios: CambiosPerfilCuenta = {};
    const auditorias: RegistroAuditoria[] = [];

    const antesU: Record<string, unknown> = {};
    const despuesU: Record<string, unknown> = {};
    const usuario = diferencias(actual.usuario, { nombre: dto.nombre, telefono: dto.telefono }, antesU, despuesU);
    if (Object.keys(usuario).length) {
      cambios.usuario = usuario;
      auditorias.push({
        usuarioId,
        entidad: "usuario",
        entidadId: actual.usuario.id,
        accion: "editar",
        datosAntes: antesU,
        datosDespues: { operacion: "editar_perfil_comprador", ...despuesU }
      });
    }

    const antesO: Record<string, unknown> = {};
    const despuesO: Record<string, unknown> = {};
    if (dto.empresa) {
      const org = diferencias(actual.organizacion, dto.empresa, antesO, despuesO);
      if (Object.keys(org).length) cambios.organizacion = org;
    }
    if (dto.direccion) {
      const d = dto.direccion;
      const p = actual.direccion;
      const igual =
        p !== null &&
        p.comunaId === d.comunaId &&
        p.calle === d.calle &&
        p.numero === d.numero &&
        p.complemento === d.complemento &&
        p.referencia === d.referencia;
      if (!igual) {
        cambios.direccion = d;
        antesO.direccion = p ? { calle: p.calle, numero: p.numero, complemento: p.complemento, referencia: p.referencia, comunaId: p.comunaId } : null;
        despuesO.direccion = d;
      }
    }
    if (cambios.organizacion || cambios.direccion) {
      auditorias.push({
        usuarioId,
        entidad: "organizacion",
        entidadId: actual.organizacion.id,
        accion: "editar",
        datosAntes: antesO,
        datosDespues: { operacion: "editar_perfil_comprador", ...despuesO }
      });
    }
    if (auditorias.length === 0) return actual;

    const r = await deps.cuentaRepository.actualizarPerfil(actual.usuario.id, actual.organizacion.id, cambios, auditorias);
    if (!r.ok) throw new ErrorAplicacion(409, "RUT_EN_USO", "Ya existe una organización con ese RUT");
    return cargar(deps.cuentaRepository, usuarioId);
  };
}

/**
 * POST /cuenta/contrasena: pide la clave actual y aplica la politica a la
 * nueva. Errores en 400 (no 401: los clientes cierran la sesion con un 401).
 * La auditoria registra la operacion, nunca la clave ni su hash.
 */
export function cambiarClave(deps: { usuarioRepository: UsuarioRepository; cuentaRepository: CuentaRepository }) {
  return async (usuarioId: number, input: unknown): Promise<{ ok: true }> => {
    const d = validar(cambiarClaveSchema, input);
    const ctx = Number.isInteger(usuarioId) ? await deps.usuarioRepository.buscarPorId(usuarioId) : null;
    if (!ctx || ctx.usuario.estado !== "activo") throw sinSesion();
    if (!(await bcrypt.compare(d.claveActual, ctx.usuario.hashClave))) {
      throw new ErrorAplicacion(400, "CLAVE_ACTUAL_INCORRECTA", "La contraseña actual no es correcta");
    }
    if (await bcrypt.compare(d.claveNueva, ctx.usuario.hashClave)) {
      throw new ErrorAplicacion(400, "CLAVE_REPETIDA", "La contraseña nueva debe ser distinta de la actual");
    }
    await deps.cuentaRepository.actualizarClave(ctx.usuario.id, await bcrypt.hash(d.claveNueva, COSTO_BCRYPT), {
      usuarioId: ctx.usuario.id,
      entidad: "usuario",
      entidadId: ctx.usuario.id,
      accion: "editar",
      datosAntes: null,
      datosDespues: { operacion: "cambiar_clave" }
    });
    return { ok: true };
  };
}
