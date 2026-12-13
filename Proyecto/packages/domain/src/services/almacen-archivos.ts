// Puerto de almacenamiento de archivos (imagenes de producto, documentos del
// proveedor). Implementaciones en @cotizapp/infrastructure: AlmacenLocal
// (disco, dev y QA) y, mas adelante, un adaptador S3-compatible para
// DigitalOcean Spaces (punto de extension, aun no implementado; ver
// apps/backend/README.md).
export interface ArchivoGuardado {
  url: string; // URL publica desde la que se sirve el archivo
  clave: string; // identificador interno estable (ruta relativa / key del bucket)
}

export interface AlmacenArchivos {
  // `nombre` lo genera el servidor (nunca el cliente); el adaptador puede
  // anteponer prefijos de carpeta. `mime` es el detectado por firma binaria.
  guardar(contenido: Uint8Array, nombre: string, mime: string): Promise<ArchivoGuardado>;
  eliminar(clave: string): Promise<void>;
  /**
   * KAN-259: lee un archivo guardado, para servirlo por un endpoint con
   * permisos (documentos del proveedor). null si no existe o la clave no es
   * valida. Nunca expone la ruta del disco.
   */
  leer(clave: string): Promise<Uint8Array | null>;
  /**
   * KAN-259: la clave de un archivo a partir de la URL que devolvio
   * `guardar` (la tabla solo guarda la URL). null si la URL no es de este
   * almacen (por ejemplo, las URL de ejemplo del seed).
   */
  claveDeUrl(url: string): string | null;
}
