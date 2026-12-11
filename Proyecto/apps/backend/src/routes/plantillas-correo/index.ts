import type { RouteOptions } from "fastify";
import { actualizarPlantillaCorreoRoute, restaurarPlantillaCorreoRoute } from "./actualizar.js";
import { listPlantillasCorreoRoute } from "./list.js";
import { obtenerPlantillaCorreoRoute } from "./obtener.js";
import { pruebaPlantillaCorreoRoute, vistaPreviaPlantillaCorreoRoute } from "./prueba.js";

// Plantillas de correo administrables (KAN-234), para el admin-site.
export const plantillaCorreoRoutes: RouteOptions[] = [
  listPlantillasCorreoRoute,
  obtenerPlantillaCorreoRoute,
  actualizarPlantillaCorreoRoute,
  restaurarPlantillaCorreoRoute,
  vistaPreviaPlantillaCorreoRoute,
  pruebaPlantillaCorreoRoute
];
