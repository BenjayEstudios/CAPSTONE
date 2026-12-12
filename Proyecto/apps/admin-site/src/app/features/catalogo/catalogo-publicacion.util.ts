import { AccionPublicacion, EstadoProducto, ResultadoPublicacion } from "../../core/models/catalogo.models";

// Etiquetas del estado de una ficha. "archivado" es lo que deja "Despublicar"
// (KAN-222 y 2026-12-12): para el equipo es un producto despublicado.
export const ETIQUETA_ESTADO: Record<EstadoProducto, string> = {
  borrador: "Borrador",
  publicado: "Publicado",
  archivado: "Despublicado"
};

const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-CL")} ${n === 1 ? uno : varios}`;

/** Frase para el resultado de un cambio de publicacion. */
export function mensajeResultado(r: ResultadoPublicacion): string {
  const verbo = r.accion === "despublicar" ? ["despublicó", "despublicaron"] : ["publicó", "publicaron"];
  const n = r.cambiados.length;
  let texto =
    n === 0
      ? `No se ${r.accion === "despublicar" ? "despublicó" : "publicó"} ningún producto.`
      : `Se ${n === 1 ? verbo[0] : verbo[1]} ${plural(n, "producto", "productos")}.`;
  if (r.omitidos.length > 0) texto += ` ${plural(r.omitidos.length, "quedó sin cambios", "quedaron sin cambios")}.`;
  return texto;
}

/** Resumen de los omitidos agrupados por motivo, del mas comun al menos. */
export function omitidosPorMotivo(r: ResultadoPublicacion): { motivo: string; cantidad: number; ejemplos: string[] }[] {
  const grupos = new Map<string, { motivo: string; cantidad: number; ejemplos: string[] }>();
  for (const o of r.omitidos) {
    const g = grupos.get(o.motivo) ?? { motivo: o.motivo, cantidad: 0, ejemplos: [] };
    g.cantidad++;
    if (g.ejemplos.length < 3) g.ejemplos.push(o.nombre ?? `#${o.id}`);
    grupos.set(o.motivo, g);
  }
  return [...grupos.values()].sort((a, b) => b.cantidad - a.cantidad);
}

export function tituloAccion(accion: AccionPublicacion, alcance: string): string {
  return `${accion === "despublicar" ? "Despublicar" : "Publicar"} ${alcance}`;
}
