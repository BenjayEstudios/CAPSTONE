import { afterEach, beforeEach, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { DrizzleOfertaRepository } from "../src/repositories/oferta.repository.js";
import { consultar } from "../src/db/client.js";
import { describeDb } from "./db.js";

// KAN-229: las ofertas del proveedor traen producto.imagenUrl con la imagen
// principal del producto (mismo criterio que el catalogo). El seed no carga
// imagenes: el test se las pone al aceite (producto 1, ofertado por Los Andes)
// y deja la columna como estaba.
const LOS_ANDES = 2;
const ACEITE = 1;

describeDb("DrizzleOfertaRepository: imagen del producto (KAN-229)", (db) => {
  const repo = () => new DrizzleOfertaRepository(db());
  let original: unknown = null;
  const ponerImagenes = (imagenes: unknown) =>
    db().execute(sql`UPDATE producto SET imagenes = ${imagenes === null ? null : JSON.stringify(imagenes)} WHERE id = ${ACEITE}`);
  const ofertaDelAceite = async () => {
    const { items } = await repo().listarDeProveedor(LOS_ANDES, { pagina: 1, tamano: 100 });
    return items.find((o) => o.productoId === ACEITE)!;
  };

  beforeEach(async () => {
    const [f] = await consultar<{ imagenes: unknown }>(db(), sql`SELECT imagenes FROM producto WHERE id = ${ACEITE}`);
    original = f?.imagenes ?? null;
  });
  afterEach(async () => {
    await ponerImagenes(original);
  });

  it("listarDeProveedor trae la imagen principal; buscarPorId (respuesta del PATCH) tambien", async () => {
    await ponerImagenes([
      { url: "http://localhost:8000/uploads/productos/1/a.jpg", texto_alt: "a", orden: 1, es_principal: false },
      { url: "http://localhost:8000/uploads/productos/1/b.jpg", texto_alt: "b", orden: 2, es_principal: true }
    ]);
    const o = await ofertaDelAceite();
    expect(o.producto.imagenUrl).toBe("http://localhost:8000/uploads/productos/1/b.jpg");
    expect(o.producto).not.toHaveProperty("imagenes");
    expect((await repo().buscarPorId(o.id))!.producto.imagenUrl).toBe("http://localhost:8000/uploads/productos/1/b.jpg");
  });

  it("sin principal usa la de menor orden; sin imagenes, null", async () => {
    await ponerImagenes([
      { url: "http://x/dos.jpg", orden: 2, es_principal: false },
      { url: "http://x/uno.jpg", orden: 1, es_principal: false }
    ]);
    expect((await ofertaDelAceite()).producto.imagenUrl).toBe("http://x/uno.jpg");
    await ponerImagenes(null);
    expect((await ofertaDelAceite()).producto.imagenUrl).toBeNull();
    await ponerImagenes([]);
    expect((await ofertaDelAceite()).producto.imagenUrl).toBeNull();
  });
});
