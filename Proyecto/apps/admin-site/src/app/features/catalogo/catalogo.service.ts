import { HttpParams } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { ApiClient } from "../../core/api/api.client";
import {
  CategoriaItem,
  FiltrosProductos,
  ImagenProducto,
  ImagenSubida,
  ProductoFicha,
  ProductoListadoRespuesta,
  ProductoPayload,
  ResultadoImportacion,
  ResultadoPublicacion,
  SolicitudPublicacion
} from "../../core/models/catalogo.models";

const fmtCLP = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });

// Precio en CLP con formato local; "—" si no hay precio.
export function formatearPrecio(valor: number | null | undefined): string {
  return valor === null || valor === undefined || Number.isNaN(valor) ? "—" : fmtCLP.format(valor);
}

export function construirParams(f: FiltrosProductos): HttpParams {
  let p = new HttpParams();
  if (f.estado) p = p.set("estado", f.estado);
  if (f.categoriaId) p = p.set("categoriaId", f.categoriaId);
  const q = f.q?.trim();
  if (q) p = p.set("q", q);
  if (f.sinImagen) p = p.set("sinImagen", "true");
  p = p.set("pagina", String(f.pagina ?? 1)).set("tamano", String(f.tamano ?? 20));
  return p;
}

// Etiqueta "Padre > Hija" para el select de categorias.
// El backend manda los ids como numero aunque el modelo los tipe como string:
// se normalizan a string para que el <select> de la ficha encuentre la
// categoria del producto (que la ficha guarda como string). Sin esto, un
// producto existente se mostraba con "Selecciona…" y guardar podia perderla.
export function etiquetasCategorias(cats: CategoriaItem[]): { id: string; etiqueta: string }[] {
  const porId = new Map(cats.map((c) => [String(c.id), c]));
  return cats
    .map((c) => {
      const padre = c.padreId !== null && c.padreId !== undefined ? porId.get(String(c.padreId)) : undefined;
      return { id: String(c.id), etiqueta: padre ? `${padre.nombre} > ${c.nombre}` : c.nombre };
    })
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"));
}

@Injectable({ providedIn: "root" })
export class CatalogoService {
  private readonly api = inject(ApiClient);

  listar(filtros: FiltrosProductos) {
    return this.api.get<ProductoListadoRespuesta>(`/productos?${construirParams(filtros).toString()}`);
  }

  categorias() {
    return this.api.get<CategoriaItem[]>("/categorias?incluirOcultas=true");
  }

  obtener(id: string | number) {
    return this.api.get<ProductoFicha>(`/productos/${id}`);
  }

  crear(body: ProductoPayload) {
    return this.api.post<ProductoFicha>("/productos", body);
  }

  actualizar(id: string | number, body: ProductoPayload) {
    return this.api.patch<ProductoFicha>(`/productos/${id}`, body);
  }

  subirImagen(id: string | number, archivo: File) {
    const fd = new FormData();
    fd.append("archivo", archivo);
    return this.api.post<ImagenSubida>(`/productos/${id}/imagenes/archivo`, fd);
  }

  // conProductos=true: la hoja viene con todo el catalogo actual, lista para editar y volver a subir.
  plantillaImportacion(conProductos = false) {
    return this.api.getBlob(`/productos/plantilla-importacion${conProductos ? "?conProductos=true" : ""}`);
  }

  // simular=true solo valida; false aplica (SKU existente -> actualiza, nuevo -> crea).
  importar(archivo: File, simular: boolean) {
    const fd = new FormData();
    fd.append("archivo", archivo);
    return this.api.post<ResultadoImportacion>(`/productos/importar?simular=${simular}`, fd);
  }

  // Despublicar/publicar una, varias o una seleccion (sin imagen, categoria), con motivo.
  cambiarPublicacion(body: SolicitudPublicacion) {
    return this.api.post<ResultadoPublicacion>("/productos/publicacion", body);
  }

  guardarImagenes(id: string | number, imagenes: ImagenProducto[]) {
    return this.api.put<ProductoFicha>(`/productos/${id}/imagenes`, { imagenes });
  }
}
