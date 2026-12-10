// URL de la imagen que muestra el catalogo para un producto: la principal de
// producto.imagenes ([{ url, es_principal, orden }]) o, si ninguna lo es, la de
// menor orden. null si no hay imagenes. mysql2 entrega la columna JSON ya
// parseada (u ocasionalmente como string). Lo usan el catalogo (KAN-145) y las
// ofertas del proveedor (KAN-229).
export function imagenPrincipal(imagenes: unknown): string | null {
  let lista: unknown = imagenes;
  if (typeof lista === "string") {
    try {
      lista = JSON.parse(lista);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(lista) || lista.length === 0) return null;
  const imgs = lista as Array<{ url?: string; es_principal?: boolean; orden?: number }>;
  const elegida = imgs.find((i) => i.es_principal) ?? [...imgs].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))[0];
  return elegida?.url ?? null;
}
