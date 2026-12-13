import { afterEach, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { claveNuevaSchema, type NuevaCuenta } from "@cotizapp/domain";
import { generarClaveTemporal } from "../src/seguridad/clave-temporal.js";
import { DrizzleCuentaRepository } from "../src/repositories/cuenta.repository.js";
import { DrizzleUsuarioRepository } from "../src/repositories/usuario.repository.js";
import { DrizzleUsuarioAdminRepository } from "../src/repositories/usuario-admin.repository.js";
import { consultar } from "../src/db/client.js";
import { describeDb } from "./db.js";

// Ademas del rollback de describeDb, estos tests borran lo que crean
// (email/RUT exclusivos) por si una corrida anterior quedo a medias.
const EMAIL = "kan144-test@cotizapp.test";
const RUT = "33333333-3";

const cuenta = (over: Partial<NuevaCuenta["usuario"]> = {}, rut = RUT): NuevaCuenta => ({
  organizacion: {
    tipo: "cliente", razonSocial: "Test KAN-144", rut, nombreFantasia: "Fantasia KAN-144", giro: null,
    emailContacto: EMAIL, telefono: null, estado: "activa"
  },
  usuario: { nombre: "Test", email: EMAIL, rut: null, telefono: null, hashClave: "x".repeat(60), estado: "activo", ...over },
  rolCodigo: "comprador"
});

describeDb("DrizzleCuentaRepository", (db) => {
  afterEach(async () => {
    await db().execute(sql`DELETE FROM usuario WHERE email LIKE 'kan144-%'`);
    await db().execute(sql`DELETE FROM organizacion WHERE rut IN (${RUT}, '44444444-4')`);
  });

  it("crea organizacion + usuario con el rol pedido y el contexto trae el nombre de la organizacion", async () => {
    const r = await new DrizzleCuentaRepository(db()).crear(cuenta());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const ctx = await new DrizzleUsuarioRepository(db()).buscarPorId(r.usuarioId);
    expect(ctx).toMatchObject({
      usuario: { email: EMAIL, organizacionId: r.organizacionId, estado: "activo" },
      rol: { codigo: "comprador" },
      organizacion: { id: r.organizacionId, tipo: "cliente", estado: "activa", nombre: "Fantasia KAN-144" }
    });
  });

  it("email o RUT repetido -> conflicto, sin dejar filas a medias", async () => {
    const repo = new DrizzleCuentaRepository(db());
    expect((await repo.crear(cuenta())).ok).toBe(true);
    expect(await repo.crear(cuenta({}, "44444444-4"))).toEqual({ ok: false, conflicto: "email" });
    expect(await repo.crear(cuenta({ email: "kan144-otro@cotizapp.test" }))).toEqual({ ok: false, conflicto: "rut" });
    const [n] = await consultar<{ n: number }>(db(), sql`SELECT COUNT(*) AS n FROM organizacion WHERE rut = '44444444-4'`);
    expect(Number(n!.n)).toBe(0);
  });

  it("rol inexistente -> conflicto rol_inexistente", async () => {
    expect(await new DrizzleCuentaRepository(db()).crear({ ...cuenta(), rolCodigo: "no-existe" })).toEqual({ ok: false, conflicto: "rol_inexistente" });
  });

  it("guarda el secreto pendiente, lo activa, y un admin que pasa el 2FA a pendiente lo borra", async () => {
    const repo = new DrizzleCuentaRepository(db());
    const r = await repo.crear(cuenta());
    if (!r.ok) throw new Error("no se creo");
    const usuarios = new DrizzleUsuarioRepository(db());
    await repo.guardarSecretoMfaPendiente(r.usuarioId, "v1:cifrado");
    expect((await usuarios.buscarPorId(r.usuarioId))?.usuario).toMatchObject({ mfaEstado: "pendiente", mfaSecreto: "v1:cifrado" });
    await repo.activarMfa(r.usuarioId);
    expect((await usuarios.buscarPorId(r.usuarioId))?.usuario).toMatchObject({ mfaEstado: "activo", mfaSecreto: "v1:cifrado" });

    const auditoria = { usuarioId: null, entidad: "usuario", entidadId: r.usuarioId, accion: "editar" as const, datosAntes: null, datosDespues: null };
    await new DrizzleUsuarioAdminRepository(db()).actualizar(r.usuarioId, { nombre: "Otro" }, auditoria);
    expect((await usuarios.buscarPorId(r.usuarioId))?.usuario.mfaSecreto).toBe("v1:cifrado");
    await new DrizzleUsuarioAdminRepository(db()).actualizar(r.usuarioId, { mfaEstado: "pendiente" }, auditoria);
    expect((await usuarios.buscarPorId(r.usuarioId))?.usuario).toMatchObject({ mfaEstado: "pendiente", mfaSecreto: null });
    await db().execute(sql`DELETE FROM auditoria_log WHERE entidad = 'usuario' AND entidad_id = ${r.usuarioId}`);
  });

  it("actualizarClave cambia hash_clave", async () => {
    const repo = new DrizzleCuentaRepository(db());
    const r = await repo.crear(cuenta());
    if (!r.ok) throw new Error("no se creo");
    await repo.actualizarClave(r.usuarioId, "y".repeat(60));
    const ctx = await new DrizzleUsuarioRepository(db()).buscarPorId(r.usuarioId);
    expect(ctx?.usuario.hashClave).toBe("y".repeat(60));
  });

  it("actualizarClave con auditoria escribe la fila en la misma transaccion", async () => {
    const repo = new DrizzleCuentaRepository(db());
    const r = await repo.crear(cuenta());
    if (!r.ok) throw new Error("no se creo");
    await repo.actualizarClave(r.usuarioId, "z".repeat(60), {
      usuarioId: r.usuarioId, entidad: "usuario", entidadId: r.usuarioId, accion: "editar", datosAntes: null, datosDespues: { operacion: "cambiar_clave" }
    });
    const filas = await consultar<{ datos_despues: unknown }>(db(), sql`SELECT datos_despues FROM auditoria_log WHERE entidad = 'usuario' AND entidad_id = ${r.usuarioId}`);
    expect(filas.map((f) => (typeof f.datos_despues === "string" ? JSON.parse(f.datos_despues) : f.datos_despues))).toEqual([{ operacion: "cambiar_clave" }]);
    await db().execute(sql`DELETE FROM auditoria_log WHERE entidad = 'usuario' AND entidad_id = ${r.usuarioId}`);
  });

  it("perfil y actualizarPerfil: datos, direccion principal nueva (sin pisar la anterior) y RUT en uso", async () => {
    const repo = new DrizzleCuentaRepository(db());
    const r = await repo.crear(cuenta());
    if (!r.ok) throw new Error("no se creo");
    const p0 = await repo.perfil(r.usuarioId);
    expect(p0).toMatchObject({
      usuario: { id: r.usuarioId, email: EMAIL, telefono: null },
      organizacion: { id: r.organizacionId, tipo: "cliente", rut: RUT, editable: true },
      direccion: null,
      direcciones: []
    });
    const [comuna] = await consultar<{ id: number }>(db(), sql`SELECT id FROM comuna ORDER BY id LIMIT 1`);
    const auditoria = { usuarioId: r.usuarioId, entidad: "organizacion", entidadId: r.organizacionId, accion: "editar" as const, datosAntes: {}, datosDespues: { operacion: "editar_perfil_comprador" } };
    const direccion = { comunaId: Number(comuna!.id), calle: "Calle KAN", numero: "1", complemento: null, referencia: null };
    expect(await repo.actualizarPerfil(r.usuarioId, r.organizacionId, {
      usuario: { telefono: "+56 9 1234 5678" },
      organizacion: { giro: "Restaurante" },
      direccion
    }, [auditoria])).toEqual({ ok: true });
    const p1 = await repo.perfil(r.usuarioId);
    expect(p1).toMatchObject({ usuario: { telefono: "+56 9 1234 5678" }, organizacion: { giro: "Restaurante" }, direccion: { calle: "Calle KAN" } });
    expect(p1!.direcciones).toEqual([expect.objectContaining({ calle: "Calle KAN", principal: true })]);

    // Segunda direccion: fila nueva, la anterior sigue existiendo.
    await repo.actualizarPerfil(r.usuarioId, r.organizacionId, { direccion: { ...direccion, calle: "Otra KAN" } }, []);
    const p2 = await repo.perfil(r.usuarioId);
    expect(p2!.direccion!.calle).toBe("Otra KAN");
    expect(p2!.direccion!.id).not.toBe(p1!.direccion!.id);
    const [vieja] = await consultar<{ n: number }>(db(), sql`SELECT COUNT(*) AS n FROM direccion WHERE id = ${p1!.direccion!.id}`);
    expect(Number(vieja!.n)).toBe(1);

    // RUT de otra organizacion (la del seed con el menor id): conflicto, sin cambios.
    const [otra] = await consultar<{ rut: string }>(db(), sql`SELECT rut FROM organizacion WHERE id <> ${r.organizacionId} ORDER BY id LIMIT 1`);
    expect(await repo.actualizarPerfil(r.usuarioId, r.organizacionId, { organizacion: { rut: otra!.rut, giro: "No" } }, [])).toEqual({ ok: false, conflicto: "rut" });
    expect((await repo.perfil(r.usuarioId))!.organizacion.giro).toBe("Restaurante");
    await db().execute(sql`DELETE FROM auditoria_log WHERE entidad = 'organizacion' AND entidad_id = ${r.organizacionId}`);
    await db().execute(sql`UPDATE organizacion SET direccion_id = NULL WHERE id = ${r.organizacionId}`);
  });
});

it("la clave temporal del admin cumple la politica de contrasena", () => {
  for (let i = 0; i < 200; i++) expect(claveNuevaSchema.safeParse(generarClaveTemporal()).success).toBe(true);
});
