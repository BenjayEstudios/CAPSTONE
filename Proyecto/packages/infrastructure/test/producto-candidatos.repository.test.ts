import { expect, it } from "vitest";
import { DrizzleProductoRepository } from "../src/repositories/producto.repository.js";
import { terminoFulltextCualquiera } from "../src/repositories/catalogo.repository.js";
import { describeDb } from "./db.js";

// KAN-236: candidatos del catalogo para una fila de una lista de precios
// (FULLTEXT del nombre con cualquiera de las palabras, mas la marca por LIKE).
describeDb("DrizzleProductoRepository.buscarCandidatos", (db) => {
  const repo = () => new DrizzleProductoRepository(db());

  it("el producto con mas palabras en comun sale primero", async () => {
    const aceite = await repo().buscarCandidatos("Aceite vegetal maravilla Belmont", 10);
    expect(aceite[0]).toMatchObject({ id: 1, sku: "ACE-0001" });
    const leche = await repo().buscarCandidatos("Leche entera Colún", 10);
    expect(leche[0]).toMatchObject({ id: 9, nombre: "Leche entera" });
    // Plural: "quesos" se busca como "queso*" (FULLTEXT no hace stemming).
    const quesos = await repo().buscarCandidatos("Quesos laminados", 10);
    expect(quesos.map((p) => p.id)).toContain(7);
  });

  it("solo productos publicados, respeta el limite y sin coincidencias devuelve vacio", async () => {
    // Los de "Aseo y desechables" estan archivados (KAN-222): los guantes no aparecen.
    expect(await repo().buscarCandidatos("Guantes de nitrilo", 10)).toEqual([]);
    expect((await repo().buscarCandidatos("Aceite arroz leche queso", 2)).length).toBe(2);
    expect(await repo().buscarCandidatos("Kikkoman soya", 10)).toEqual([]);
    for (const p of await repo().buscarCandidatos("Queso", 10)) expect(p.estado).toBe("publicado");
  });

  it("los operadores del modo booleano no pasan a la expresion", () => {
    expect(terminoFulltextCualquiera('+Aceites -"de" (oliva)* 5L')).toBe("aceit* oliva*");
  });
});
