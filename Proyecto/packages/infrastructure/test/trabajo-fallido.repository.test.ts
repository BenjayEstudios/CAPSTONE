import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { consultar } from "../src/db/client.js";
import { DrizzleTrabajoFallidoRepository } from "../src/repositories/trabajo-fallido.repository.js";
import { describeDb } from "./db.js";

// trabajo_fallido (KAN-237) contra el MySQL local con el seed.
const ADMIN = 1;
const AHORA = new Date("2026-12-12T15:00:00Z");
const datos = { correo: { para: "compras@elfogon.test", asunto: "Confirmación de compra CM-10011", texto: "Gracias ñandú", plantilla: { clave: "confirmacion_compra", variables: { folio: "CM-10011" } } } };

describeDb("DrizzleTrabajoFallidoRepository (KAN-237)", (db) => {
  const repo = () => new DrizzleTrabajoFallidoRepository(db());

  it("registrar guarda los datos exactos (JSON con tildes) y queda pendiente", async () => {
    const id = await repo().registrar({ cola: "correos", nombre: "enviar", datos, error: "535 Authentication failed", intentos: 5 }, AHORA);
    expect(await repo().buscarPorId(id)).toMatchObject({
      id, cola: "correos", nombre: "enviar", datos, error: "535 Authentication failed", intentos: 5, reintentosManuales: 0,
      estado: "pendiente", ultimoFalloEn: AHORA, usuarioId: null, usuarioNombre: null
    });
    expect(await repo().buscarPorId(id + 1000)).toBeNull();
  });

  it("listar filtra por estado y cola, del mas nuevo al mas viejo; contarPorEstado agrupa", async () => {
    const a = await repo().registrar({ cola: "correos", nombre: "enviar", datos, error: "a", intentos: 5 }, AHORA);
    const b = await repo().registrar({ cola: "correos", nombre: "enviar", datos, error: "b", intentos: 5 }, AHORA);
    await repo().cambiarEstado(a, ["pendiente"], { estado: "descartado", usuarioId: ADMIN, ahora: AHORA });
    const pend = await repo().listar({ estado: "pendiente", pagina: 1, tamano: 10 });
    expect(pend.items.map((t) => t.id)).toContain(b);
    expect(pend.items.map((t) => t.id)).not.toContain(a);
    const todos = await repo().listar({ cola: "correos", pagina: 1, tamano: 1 });
    expect(todos.items).toHaveLength(1);
    expect(todos.items[0]!.id).toBe(b);
    expect(todos.total).toBeGreaterThanOrEqual(2);
    const c = await repo().contarPorEstado();
    expect(c.pendiente).toBeGreaterThanOrEqual(1);
    expect(c.descartado).toBeGreaterThanOrEqual(1);
  });

  it("cambiarEstado es condicional (solo desde los estados indicados), suma el reintento y escribe la auditoria", async () => {
    const id = await repo().registrar({ cola: "correos", nombre: "enviar", datos, error: "x", intentos: 5 }, AHORA);
    const auditoria = { usuarioId: ADMIN, entidad: "trabajo_fallido", entidadId: id, accion: "editar" as const, datosAntes: { estado: "pendiente" }, datosDespues: { estado: "reencolado" } };
    expect(await repo().cambiarEstado(id, ["pendiente"], { estado: "reencolado", usuarioId: ADMIN, sumarReintento: true, ahora: AHORA }, auditoria)).toBe(true);
    // Segundo intento simultaneo: ya no esta pendiente.
    expect(await repo().cambiarEstado(id, ["pendiente"], { estado: "reencolado", usuarioId: ADMIN, sumarReintento: true, ahora: AHORA }, auditoria)).toBe(false);
    expect(await repo().buscarPorId(id)).toMatchObject({ estado: "reencolado", reintentosManuales: 1, usuarioId: ADMIN, usuarioNombre: expect.any(String) });
    const [a] = await consultar<{ entidad: string; entidad_id: number }>(db(), sql`SELECT entidad, entidad_id FROM auditoria_log ORDER BY id DESC LIMIT 1`);
    expect(a!.entidad).toBe("trabajo_fallido");
    expect(Number(a!.entidad_id)).toBe(id);

    const despues = new Date(AHORA.getTime() + 60_000);
    await repo().fallarOtraVez(id, "otra vez 535", 5, despues);
    expect(await repo().buscarPorId(id)).toMatchObject({ estado: "pendiente", error: "otra vez 535", ultimoFalloEn: despues, reintentosManuales: 1 });
  });
});
