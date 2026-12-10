import type { Producto, ProductoRepository } from "@cotizapp/domain";
import { describe, expect, it } from "vitest";
import { reemplazarImagenesProducto } from "./reemplazar-imagenes-producto.use-case.js";

// Repositorio minimo: el caso de uso solo usa buscarPorId y actualizar.
function productoRepoEnMemoria([p]: Producto[]): ProductoRepository {
  return {
    buscarPorId: async (id: number) => (id === p!.id ? p! : null),
    actualizar: async (_id: number, cambios: Partial<Producto>) => Object.assign(p!, cambios)
  } as unknown as ProductoRepository;
}

// KAN-222: atribucion CC BY-SA de fotos ajenas (Open Food Facts) dentro de producto.imagenes.
const OFF = {
  fuente: "Open Food Facts",
  autor: "contribuidor-off",
  licencia: "CC BY-SA 3.0",
  licenciaUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.es",
  urlFuente: "https://world.openfoodfacts.org/product/7801234567890"
};

function borrador(): Producto {
  return {
    id: 1, categoriaId: 1, sku: "ACE-1", ean: null, nombre: "Aceite", marca: null, formato: null, contenido: null,
    unidad: "L", descripcion: null, precioReferencia: 1000, topeSobreReferenciaPct: null, imagenes: [],
    estado: "borrador", creadoPor: 1, creadoEn: new Date()
  };
}
const url = "https://cdn.test/a.jpg";

describe("reemplazarImagenesProducto con atribucion (KAN-222)", () => {
  it("guarda la atribucion y la conserva si un cliente que no la conoce reenvia la misma URL", async () => {
    const repo = productoRepoEnMemoria([borrador()]);
    const uc = reemplazarImagenesProducto({ productoRepository: repo });
    const r = await uc(1, { imagenes: [{ url, esPrincipal: true, atribucion: OFF }] }, 1);
    expect(r[0]!.atribucion).toEqual(OFF);
    // El admin-site manda solo url/textoAlt/esPrincipal: no debe borrarla.
    const r2 = await uc(1, { imagenes: [{ url, esPrincipal: true, textoAlt: "Aceite" }] }, 1);
    expect(r2[0]!.atribucion).toEqual(OFF);
    // null la quita explicitamente.
    const r3 = await uc(1, { imagenes: [{ url, esPrincipal: true, atribucion: null }] }, 1);
    expect(r3[0]).not.toHaveProperty("atribucion");
  });

  it("sin autor ni URLs guarda solo fuente y licencia", async () => {
    const repo = productoRepoEnMemoria([borrador()]);
    const r = await reemplazarImagenesProducto({ productoRepository: repo })(
      1, { imagenes: [{ url, esPrincipal: true, atribucion: { fuente: "Foto propia del proveedor", licencia: "Todos los derechos", autor: null } }] }, 1
    );
    expect(r[0]!.atribucion).toEqual({ fuente: "Foto propia del proveedor", licencia: "Todos los derechos" });
  });

  it("rechaza una atribucion invalida (400 VALIDACION)", async () => {
    const uc = reemplazarImagenesProducto({ productoRepository: productoRepoEnMemoria([borrador()]) });
    await expect(uc(1, { imagenes: [{ url, esPrincipal: true, atribucion: { ...OFF, urlFuente: "javascript:alert(1)" } }] }, 1))
      .rejects.toMatchObject({ code: "VALIDACION" });
    await expect(uc(1, { imagenes: [{ url, esPrincipal: true, atribucion: { licencia: "CC BY-SA 3.0" } }] }, 1))
      .rejects.toMatchObject({ code: "VALIDACION" });
  });
});
