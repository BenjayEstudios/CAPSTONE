import type { FastifyRequest, RouteOptions } from "fastify";
import { actualizarOfertasIntegracion, listarOfertasIntegracion, type CredencialIntegracion } from "@cotizapp/application";
import { DrizzleModeracionRepository, DrizzleOfertaRepository, DrizzleUsuarioRepository } from "@cotizapp/infrastructure";
import { crearLimitadorTasa } from "../../lib/rate-limit.js";
import { requireTokenProveedor } from "../../plugins/auth.js";

// API de integracion para proveedores, version 1 (KAN-228). Autenticada con
// un token de API (Bearer ctz_...), nunca con el JWT de una sesion. Todo es
// sobre la organizacion del token. Doc: docs/desarrollo/API-PARA-PROVEEDORES.md.
export const PREFIJO_API_INTEGRACION = "/integracion/v1";

const num = (v: string | undefined, def: number) => (v && Number(v) > 0 ? Number(v) : def);
const ventanaMs = num(process.env.INTEGRACION_RATE_LIMIT_WINDOW_SEC, 60) * 1000;
// Antes de autenticar, por IP (frena barridos de tokens sin tocar la base de mas);
// despues, por token (INTEGRACION_RATE_LIMIT_MAX solicitudes por ventana).
const limitarPorIp = crearLimitadorTasa({ max: 600, ventanaMs: 60_000 });
const limitarPorToken = crearLimitadorTasa({
  max: num(process.env.INTEGRACION_RATE_LIMIT_MAX, 120),
  ventanaMs,
  clave: (request) => `token:${request.integracion?.tokenId}`
});
const guardias = [limitarPorIp, requireTokenProveedor, limitarPorToken];

const cred = (request: FastifyRequest) => request.integracion as CredencialIntegracion;
const depsOfertas = (request: FastifyRequest) => {
  const db = request.server.db;
  return {
    ofertaRepository: new DrizzleOfertaRepository(db),
    usuarioRepository: new DrizzleUsuarioRepository(db),
    moderacionRepository: new DrizzleModeracionRepository(db)
  };
};

// Para probar el token: a que organizacion pertenece.
export const yoRoute: RouteOptions = {
  method: "GET",
  url: `${PREFIJO_API_INTEGRACION}/yo`,
  preHandler: guardias,
  handler: async (request) => {
    const c = cred(request);
    return { organizacionId: c.organizacionId, estado: c.organizacionEstado, token: { nombre: c.nombre, prefijo: c.prefijo } };
  }
};

// ?estado&q&pagina&tamano (tamano hasta 100, default 50)
export const listarOfertasRoute: RouteOptions = {
  method: "GET",
  url: `${PREFIJO_API_INTEGRACION}/ofertas`,
  preHandler: guardias,
  handler: async (request) => listarOfertasIntegracion(depsOfertas(request))(cred(request), request.query)
};

// { ofertas: [{ ofertaId | sku | ean, cajasDisponibles?, precioPorCaja?, estado?, motivo? }] }
// 200 con el resultado de cada cambio (los que fallan no deshacen los demas).
export const actualizarOfertasRoute: RouteOptions = {
  method: "PATCH",
  url: `${PREFIJO_API_INTEGRACION}/ofertas`,
  bodyLimit: 256 * 1024,
  preHandler: guardias,
  handler: async (request) => actualizarOfertasIntegracion(depsOfertas(request))(cred(request), request.body)
};
