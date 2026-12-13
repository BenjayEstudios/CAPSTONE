import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { SQL } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { DbClient } from "../db/client.js";
import { DrizzleCatalogoRepository } from "./catalogo.repository.js";

// Sin stock no se muestra (2026-12-12): el listado, la busqueda y el resumen
// del catalogo solo cuentan ofertas que se pueden comprar. Se revisa el SQL
// que arma el repositorio con un cliente falso que guarda cada consulta.
const STOCK = "(o.cajas_disponibles IS NULL OR o.cajas_disponibles >= GREATEST(COALESCE(o.minimo_compra, 1), 1))";

function repositorioQueAnota() {
  const consultas: string[] = [];
  const dialecto = new MySqlDialect();
  const db = {
    execute: async (q: SQL) => {
      consultas.push(dialecto.sqlToQuery(q).sql.replace(/\s+/g, " "));
      return [[]];
    }
  } as unknown as DbClient;
  return { repo: new DrizzleCatalogoRepository(db), consultas };
}

describe("DrizzleCatalogoRepository: ofertas sin stock", () => {
  it("el listado y la busqueda solo usan ofertas con stock para el minimo de compra", async () => {
    const { repo, consultas } = repositorioQueAnota();
    await repo.listar({ q: "aceite", orden: "precio", pagina: 1, porPagina: 20 });
    // Items, conteo y marcas: las tres consultas filtran igual.
    expect(consultas).toHaveLength(3);
    for (const c of consultas) expect(c).toContain(STOCK);
  });

  it("el resumen (conteo por categoria) tambien", async () => {
    const { repo, consultas } = repositorioQueAnota();
    await repo.resumen();
    expect(consultas[0]).toContain(STOCK);
  });

  it("la ficha no filtra: el carro necesita la oferta aunque se haya quedado sin cajas", async () => {
    const { repo, consultas } = repositorioQueAnota();
    // Sin producto la ficha corta en la primera consulta; basta con que esa no filtre.
    await repo.obtenerFicha(1, { regionCodigo: "13", comunaId: null });
    expect(consultas.join(" ")).not.toContain("cajas_disponibles >=");
  });
});
