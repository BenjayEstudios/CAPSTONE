import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AlmacenLocal } from "./almacen-local.js";

let dir: string;
afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
});

async function almacen() {
  dir = await mkdtemp(path.join(os.tmpdir(), "almacen-"));
  return new AlmacenLocal({ directorio: dir, urlBase: "http://localhost:8000/" });
}

describe("AlmacenLocal", () => {
  it("guarda y elimina, devolviendo url publica", async () => {
    const a = await almacen();
    const r = await a.guardar(new Uint8Array([1, 2, 3]), "productos/1/x.png", "image/png");
    expect(r).toEqual({ clave: "productos/1/x.png", url: "http://localhost:8000/uploads/productos/1/x.png" });
    expect([...(await readFile(path.join(dir, r.clave)))]).toEqual([1, 2, 3]);
    await a.eliminar(r.clave);
    await expect(stat(path.join(dir, r.clave))).rejects.toThrow();
  });
  it("rechaza path traversal", async () => {
    const a = await almacen();
    await expect(a.guardar(new Uint8Array([1]), "../fuera.png", "image/png")).rejects.toThrow();
    await expect(a.eliminar("../../etc/passwd")).rejects.toThrow();
  });
  it("lee por clave y obtiene la clave desde la url guardada (KAN-259)", async () => {
    const a = await almacen();
    const r = await a.guardar(new Uint8Array([7, 8]), "proveedores/5/documentos/vigencia-x.pdf", "application/pdf");
    expect(a.claveDeUrl(r.url)).toBe(r.clave);
    // Otro host (PUBLIC_BASE_URL cambio) con la misma ruta: misma clave.
    expect(a.claveDeUrl("https://cotizapp.duckdns.org/uploads/proveedores/5/documentos/vigencia-x.pdf")).toBe(r.clave);
    expect([...((await a.leer(r.clave)) ?? [])]).toEqual([7, 8]);
    expect(await a.leer("proveedores/5/documentos/no-existe.pdf")).toBeNull();
  });
  it("leer y claveDeUrl no salen de la raiz ni aceptan URL ajenas (KAN-259)", async () => {
    const a = await almacen();
    expect(await a.leer("../../etc/passwd")).toBeNull();
    expect(a.claveDeUrl("http://localhost:8000/uploads/../../etc/passwd")).toBeNull();
    expect(a.claveDeUrl("http://localhost:8000/uploads/%2e%2e/%2e%2e/etc/passwd")).toBeNull();
    expect(a.claveDeUrl("https://storage.cotizapp.test/proveedores/5/vigencia.pdf")).toBeNull();
    expect(a.claveDeUrl("no es url")).toBeNull();
  });
});
