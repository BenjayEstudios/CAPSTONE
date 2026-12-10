import type { RouteOptions } from "fastify";
import { actualizarOfertasRoute, listarOfertasRoute, yoRoute } from "./api-v1.js";
import { crearTokenRoute, listarTokensRoute, revocarTokenRoute } from "./tokens.js";
import { configurarWebhookRoute, entregasWebhookRoute, obtenerWebhookRoute, pruebaWebhookRoute, regenerarSecretoRoute } from "./webhook.js";

// API para proveedores (KAN-228): gestion de tokens y webhook desde el panel
// (JWT) y la API de integracion /integracion/v1 (token de API).
export const integracionRoutes: RouteOptions[] = [
  listarTokensRoute,
  crearTokenRoute,
  revocarTokenRoute,
  obtenerWebhookRoute,
  configurarWebhookRoute,
  regenerarSecretoRoute,
  pruebaWebhookRoute,
  entregasWebhookRoute,
  yoRoute,
  listarOfertasRoute,
  actualizarOfertasRoute
];
