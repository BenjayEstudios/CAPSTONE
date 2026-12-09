import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { atribucionFromJson, atribucionImagenPrincipal, atribucionToJson } from "../src/repositories/atribucion-imagen.js";
import { DrizzleCatalogoRepository } from "../src/repositories/catalogo.repository.js";
import { DrizzleProductoRepository } from "../src/repositories/producto.repository.js";
import { consultar } from "../src/db/client.js";
import { describeDb } from "./db.js";

// KAN-222: atribucion de fotos ajenas dentro de producto.imagenes (JSON, sin migracion).
const OFF = {
  fuente: "Open Food Facts",
  autor: "contribuidor-off",
  licencia: "CC BY-SA 3.0",
  licenciaUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.es",
  urlFuente: "https://world.openfoodfacts.org/product/7801234567890"
};

describe("atribucion en el JSON de producto.imagenes", () => {
  it("ida y vuelta en snake_case, sin claves vacias", () => {
    expect(atribucionToJson(OFF)).toEqual({
      fuente: "Open Food Facts", autor: "contribuidor-off", licencia: "CC BY-SA 3.0",
      licencia_url: OFF.licenciaUrl, url_fuente: OFF.urlFuente
    });
    expect(atribucionFromJson(atribucionToJson(OFF))).toEqual(OFF);
    expect(atribucionToJson({ fuente: "X", licencia: "CC0", autor: null })).toEqual({ fuente: "X", licencia: "CC0" });
    expect(atribucionFromJson({ licencia: "CC0" })).toBeUndefined();
    expect(atribucionFromJson(null)).toBeUndefined();
  });

  it("la del catalogo es la de la imagen principal (o la primera), null si es propia", () => {
    const a = atribucionToJson(OFF);
    expect(atribucionImagenPrincipal([{ orden: 0, es_principal: false }, { orden: 1, es_principal: true, atribucion: a }])).toEqual(OFF);
    expect(atribucionImagenPrincipal(JSON.stringify([{ orden: 1, atribucion: a }, { orden: 0 }]))).toBeNull();
    expect(atribucionImagenPrincipal([])).toBeNull();
    expect(atribucionImagenPrincipal("no json")).toBeNull();
  });
});

describeDb("atribucion en MySQL (producto 1 del seed)", (db) => {
  it("se guarda con el repositorio y sale en la ficha del catalogo", async () => {
    const productos = new DrizzleProductoRepository(db());
    const imagen = { url: "https://cdn.test/aceite.jpg", textoAlt: "Aceite", orden: 0, esPrincipal: true, subidaPor: 1, subidaEn: "2026-12-08T00:00:00.000Z", atribucion: OFF };
    await productos.actualizar(1, { imagenes: [imagen] });
    const [fila] = await consultar<{ imagenes: unknown }>(db(), sql`SELECT imagenes FROM producto WHERE id = 1`);
    const json = typeof fila!.imagenes === "string" ? JSON.parse(fila!.imagenes) : fila!.imagenes;
    expect(json[0].atribucion).toMatchObject({ fuente: "Open Food Facts", url_fuente: OFF.urlFuente });
    expect((await productos.buscarPorId(1))!.imagenes[0]!.atribucion).toEqual(OFF);

    const ficha = await new DrizzleCatalogoRepository(db()).obtenerFicha(1, { regionCodigo: "13", comunaId: null });
    expect(ficha).toMatchObject({ imagenUrl: imagen.url, imagenAtribucion: OFF });
  });
});
