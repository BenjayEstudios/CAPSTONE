import type { FastifyRequest, RouteOptions } from "fastify";
import {
  escanearCodigo,
  igualarCupo,
  listarInventario,
  listarMovimientosInventario,
  registrarMovimientoInventario
} from "@cotizapp/application";
import {
  DrizzleInventarioRepository,
  DrizzleModeracionRepository,
  DrizzleOfertaRepository,
  DrizzleUsuarioRepository
} from "@cotizapp/infrastructure";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// Modulo de inventario del proveedor (KAN-230, plan Empresa en vista previa;
// sin cobro ni gating de planes). Mismo permiso que las ofertas: lo usa quien
// publica precio y stock. La organizacion sale de la sesion: el inventario de
// otro proveedor nunca se ve ni se toca.
const guardias = [requireAuth, requirePermiso("publicar_precio_stock")];

const deps = (request: FastifyRequest) => {
  const db = request.server.db;
  return {
    inventarioRepository: new DrizzleInventarioRepository(db),
    usuarioRepository: new DrizzleUsuarioRepository(db),
    ofertaRepository: new DrizzleOfertaRepository(db),
    moderacionRepository: new DrizzleModeracionRepository(db)
  };
};
const uid = (request: FastifyRequest) => Number(request.auth?.sub);

// { items: [{ producto, cajas, reservadas, cupoLibre, oferta, diferencia, ... }] }
const listRoute: RouteOptions = {
  method: "GET",
  url: "/inventario",
  preHandler: guardias,
  handler: async (request) => listarInventario(deps(request))(uid(request))
};

// Lo que leyo el lector de codigos (EAN). 404 CODIGO_NO_ENCONTRADO si no esta en el catalogo maestro.
const codigoRoute: RouteOptions = {
  method: "GET",
  url: "/inventario/codigo/:codigo",
  preHandler: guardias,
  handler: async (request) => escanearCodigo(deps(request))(uid(request), request.params)
};

// ?productoId&limite (1-100, por defecto 30). Del mas nuevo al mas viejo.
const movimientosRoute: RouteOptions = {
  method: "GET",
  url: "/inventario/movimientos",
  preHandler: guardias,
  handler: async (request) => listarMovimientosInventario(deps(request))(uid(request), request.query)
};

// { productoId, tipo: entrada|venta_local|ajuste, cantidad, nota? } -> 201 { movimiento, stock }.
// 409 STOCK_INSUFICIENTE si una venta deja el stock negativo.
const registrarRoute: RouteOptions = {
  method: "POST",
  url: "/inventario/movimientos",
  preHandler: guardias,
  handler: async (request, reply) => reply.status(201).send(await registrarMovimientoInventario(deps(request))(uid(request), request.body))
};

// { cajas? } -> { oferta, stock }. Sin cajas = el cupo libre (stock - reservadas).
const igualarCupoRoute: RouteOptions = {
  method: "POST",
  url: "/inventario/productos/:id/igualar-cupo",
  preHandler: guardias,
  handler: async (request) => igualarCupo(deps(request))(uid(request), request.params, request.body)
};

export const inventarioRoutes: RouteOptions[] = [listRoute, codigoRoute, movimientosRoute, registrarRoute, igualarCupoRoute];
