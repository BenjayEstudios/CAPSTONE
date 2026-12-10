import { reemplazarImagenesSchema, type AtribucionImagen, type ProductoImagen, type ProductoRepository } from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { auditoriaEditarProducto } from "./producto-auditoria.js";
import { validarImagenes } from "./producto-reglas.js";

// Quita las claves opcionales vacias para no guardar null/undefined en el JSON.
function sinVacios(a: AtribucionImagen): AtribucionImagen {
  const r: AtribucionImagen = { fuente: a.fuente, licencia: a.licencia };
  if (a.autor) r.autor = a.autor;
  if (a.licenciaUrl) r.licenciaUrl = a.licenciaUrl;
  if (a.urlFuente) r.urlFuente = a.urlFuente;
  return r;
}

// Reemplaza la lista de imagenes (solo metadatos; no hay subida de archivos
// hasta decidir el storage). Si el producto esta publicado debe quedar con
// una imagen principal.
export function reemplazarImagenesProducto(deps: {
  productoRepository: ProductoRepository;
  ahora?: () => Date;
}) {
  const ahora = deps.ahora ?? (() => new Date());
  return async (id: number, input: unknown, usuarioId: number | null) => {
    const { imagenes } = validar(reemplazarImagenesSchema, input);

    const producto = await deps.productoRepository.buscarPorId(id);
    if (!producto) throw new ErrorAplicacion(404, "PRODUCTO_NO_ENCONTRADO", "El producto no existe");

    const previas = new Map(producto.imagenes.map((i) => [i.url, i]));
    const ts = ahora().toISOString();
    const nuevas: ProductoImagen[] = imagenes
      .map((img, idx) => ({ img, idx }))
      .sort((a, b) => (a.img.orden ?? a.idx) - (b.img.orden ?? b.idx) || a.idx - b.idx)
      .map(({ img }, pos) => {
        const previa = previas.get(img.url);
        const nueva: ProductoImagen = {
          url: img.url,
          textoAlt: img.textoAlt ?? null,
          orden: pos,
          esPrincipal: img.esPrincipal,
          subidaPor: previa ? previa.subidaPor : usuarioId,
          subidaEn: previa ? previa.subidaEn : ts
        };
        if (img.ancho !== undefined) nueva.ancho = img.ancho;
        if (img.alto !== undefined) nueva.alto = img.alto;
        // Atribucion (KAN-222): la que venga; sin el campo, la que ya tenia
        // la misma URL (el admin-site no la conoce y no debe borrarla); null la quita.
        const atribucion = img.atribucion === undefined ? previa?.atribucion : (img.atribucion ?? undefined);
        if (atribucion) nueva.atribucion = sinVacios(atribucion);
        return nueva;
      });

    validarImagenes(nuevas);
    if (producto.estado === "publicado" && nuevas.length === 0) {
      throw new ErrorAplicacion(400, "PUBLICACION_INCOMPLETA", "Un producto publicado necesita una imagen principal");
    }

    const actualizado = await deps.productoRepository.actualizar(
      id,
      { imagenes: nuevas },
      auditoriaEditarProducto(usuarioId, producto, { imagenes: nuevas }, "editar_imagenes_producto")
    );
    return actualizado.imagenes;
  };
}
