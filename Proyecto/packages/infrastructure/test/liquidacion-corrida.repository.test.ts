import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { consultar } from "../src/db/client.js";
import { DrizzleLiquidacionRepository } from "../src/repositories/liquidacion.repository.js";
import { DrizzleProveedorRepository } from "../src/repositories/proveedor.repository.js";
import { describeDb } from "./db.js";

// Corridas, nomina y deposito anticipado (2026-12-12) contra el MySQL local
// con el seed (migracion 0009). Cada test se revierte.

describeDb("DrizzleLiquidacionRepository: corridas y anticipo (2026-12-12)", (db) => {
  const repo = () => new DrizzleLiquidacionRepository(db());

  it("anticipada: liquida lo pendiente con su comision, una abierta a la vez, corrida y filas de nomina con datos bancarios", async () => {
    // El seed liquida todas sus entregas: se "desliquidan" dos de Los Andes (se revierte al final).
    const proveedorId = 2;
    const sueltos = await consultar<{ id: number }>(
      db(),
      sql`SELECT id FROM orden_envio WHERE proveedor_id = ${proveedorId} AND estado = 'entregado' ORDER BY id LIMIT 2`
    );
    expect(sueltos).toHaveLength(2);
    for (const e of sueltos) await db().execute(sql`UPDATE orden_envio SET liquidacion_id = NULL WHERE id = ${e.id}`);
    const pendientes = await repo().enviosPendientes(proveedorId);
    expect(pendientes.map((e) => e.id).sort((a, b) => a - b)).toEqual(sueltos.map((e) => Number(e.id)));
    expect(await repo().anticipoAbierto(proveedorId)).toBeNull();

    const rango = { desde: new Date("2000-01-01T00:00:00Z"), hasta: new Date("2100-01-01T00:00:00Z"), periodoDesde: "2026-09-01", periodoHasta: "2026-12-12" };
    const l = await repo().liquidarProveedor(
      proveedorId,
      rango,
      (envios) => {
        const montoBruto = envios.reduce((a, e) => a + e.subtotal + (e.costoDespacho ?? 0), 0);
        return { montoBruto, comision: 0, comisionAnticipo: 3000, montoNeto: montoBruto - 3000, envios: envios.map((e) => ({ envioId: e.id, montoBruto: e.subtotal, comision: 0, montoNeto: e.subtotal })) };
      },
      null,
      { tipo: "anticipada" }
    );
    expect(l).toMatchObject({ proveedorId, tipo: "anticipada", comisionAnticipo: 3000, estado: "pendiente", corridaId: null });
    expect(await repo().enviosPendientes(proveedorId)).toHaveLength(0);
    expect((await repo().anticipoAbierto(proveedorId))?.id).toBe(l!.id);

    const c = await repo().crearCorrida({ tipo: "anticipada", origen: "proveedor", periodoDesde: "2026-09-01", periodoHasta: "2026-12-12", creadaPor: null, liquidacionIds: [l!.id] });
    expect(c).toMatchObject({ tipo: "anticipada", origen: "proveedor", cantidad: 1, montoNeto: l!.montoNeto, correoEnviadoA: null });
    const filas = await repo().filasNomina(c.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ liquidacionId: l!.id, proveedorId, tipo: "anticipada", comisionAnticipo: 3000, tipoCuenta: "corriente" });
    expect(filas[0]!.banco).toBeTruthy();
    expect(filas[0]!.numeroCuenta).toBeTruthy();

    const ahora = new Date("2026-12-12T12:00:00Z");
    await repo().registrarCorreoCorrida(c.id, { enviadoA: "pagos@banco.test", enviadoEn: ahora, error: null });
    expect(await repo().buscarCorrida(c.id)).toMatchObject({ correoEnviadoA: "pagos@banco.test", correoEnviadoEn: ahora });
    const lista = await repo().listarCorridas({ pagina: 1, tamano: 5 });
    expect(lista.items[0]!.id).toBe(c.id);
    const { items } = await repo().listar({ tipo: "anticipada", pagina: 1, tamano: 10 });
    expect(items.map((x) => x.id)).toContain(l!.id);
  });

  it("anticipo con seleccion: elegibles con folio y cliente, estado de envios propios y liquidar solo los elegidos", async () => {
    const proveedorId = 2;
    const sueltos = await consultar<{ id: number }>(
      db(),
      sql`SELECT id FROM orden_envio WHERE proveedor_id = ${proveedorId} AND estado = 'entregado' ORDER BY id LIMIT 3`
    );
    expect(sueltos).toHaveLength(3);
    const ids = sueltos.map((e) => Number(e.id));
    for (const id of ids) await db().execute(sql`UPDATE orden_envio SET liquidacion_id = NULL WHERE id = ${id}`);

    const pendientes = await repo().enviosPendientes(proveedorId);
    expect(pendientes.map((e) => e.id).sort((a, b) => a - b)).toEqual(ids);
    for (const p of pendientes) {
      expect(p.ordenCodigo).toMatch(/^[A-Z]+-\d+/);
      expect(p.cliente.length).toBeGreaterThan(0);
    }
    // Por fecha de entrega ascendente.
    const fechas = pendientes.map((e) => e.actualizadoEn.getTime());
    expect([...fechas].sort((a, b) => a - b)).toEqual(fechas);

    // estadoEnvios: solo los del proveedor (un envio de otro proveedor no viene).
    const [ajeno] = await consultar<{ id: number }>(db(), sql`SELECT id FROM orden_envio WHERE proveedor_id <> ${proveedorId} ORDER BY id LIMIT 1`);
    const estados = await repo().estadoEnvios(proveedorId, [ids[0]!, Number(ajeno!.id), 99_999_999]);
    expect(estados).toEqual([{ id: ids[0], estado: "entregado", liquidacionId: null, solicitudAnticipoId: null }]);

    // Liquidar solo el primero y el tercero: el segundo sigue pendiente.
    const rango = { desde: new Date("2000-01-01T00:00:00Z"), hasta: new Date("2100-01-01T00:00:00Z"), periodoDesde: "2026-09-01", periodoHasta: "2026-12-12" };
    let bloqueados: number[] = [];
    const l = await repo().liquidarProveedor(
      proveedorId,
      rango,
      (envios) => {
        bloqueados = envios.map((e) => e.id);
        return { montoBruto: 1000, comision: 0, comisionAnticipo: 0, montoNeto: 1000, envios: envios.map((e) => ({ envioId: e.id, montoBruto: 500, comision: 0, montoNeto: 500 })) };
      },
      null,
      { tipo: "anticipada", envioIds: [ids[0]!, ids[2]!, Number(ajeno!.id)] }
    );
    expect(bloqueados).toEqual([ids[0], ids[2]]);
    expect(l).toMatchObject({ tipo: "anticipada" });
    expect((await repo().enviosPendientes(proveedorId)).map((e) => e.id)).toEqual([ids[1]]);
    expect(await repo().estadoEnvios(proveedorId, [ids[0]!])).toEqual([{ id: ids[0], estado: "entregado", liquidacionId: l!.id, solicitudAnticipoId: null }]);
    // Una seleccion vacia no liquida nada.
    expect(await repo().liquidarProveedor(proveedorId, rango, () => { throw new Error("no deberia calcular"); }, null, { envioIds: [] })).toBeNull();
  });

  it("solicitudes de anticipo: crear reserva, una pendiente a la vez, la semanal no toma lo reservado, rechazar libera y aprobar liquida", async () => {
    const proveedorId = 2;
    const sueltos = await consultar<{ id: number; actualizado_en: Date }>(
      db(),
      sql`SELECT id, actualizado_en FROM orden_envio WHERE proveedor_id = ${proveedorId} AND estado = 'entregado' ORDER BY id LIMIT 3`
    );
    const ids = sueltos.map((e) => Number(e.id));
    for (const id of ids) await db().execute(sql`UPDATE orden_envio SET liquidacion_id = NULL WHERE id = ${id}`);
    const calcular = (envios: Array<{ id: number; ordenId: number; ordenCodigo: string; cliente: string; actualizadoEn: Date; subtotal: number }>) => ({
      montoBruto: envios.reduce((a, e) => a + e.subtotal, 0),
      comision: 0,
      comisionAnticipo: 3000,
      montoNeto: envios.reduce((a, e) => a + e.subtotal, 0) - 3000,
      envios: envios.map((e) => ({ envioId: e.id, ordenId: e.ordenId, ordenCodigo: e.ordenCodigo, cliente: e.cliente, entregadoEn: e.actualizadoEn, montoBruto: e.subtotal, comision: 0, montoNeto: e.subtotal }))
    });
    const actor = 1;

    // Un envio de otro proveedor no es elegible: no se crea nada.
    const [ajeno] = await consultar<{ id: number }>(db(), sql`SELECT id FROM orden_envio WHERE proveedor_id <> ${proveedorId} ORDER BY id LIMIT 1`);
    expect(await repo().crearSolicitud(proveedorId, [ids[0]!, Number(ajeno!.id)], calcular, actor)).toEqual({ resultado: "no_elegibles", envioIds: [Number(ajeno!.id)] });

    const r = await repo().crearSolicitud(proveedorId, [ids[0]!, ids[1]!], calcular, actor);
    expect(r.resultado).toBe("ok");
    if (r.resultado !== "ok") throw new Error("se esperaba ok");
    const s = r.solicitud;
    expect(s).toMatchObject({ proveedorId, estado: "pendiente", cantidadEnvios: 2, comisionAnticipo: 3000, solicitadaPor: actor, liquidacionId: null });
    // Por fecha de entrega (la foto de la solicitud).
    expect(s.envios.map((e) => e.envioId).sort((a, b) => a - b)).toEqual([ids[0], ids[1]]);
    expect(s.envios[0]!.entregadoEn).toBeInstanceOf(Date);
    expect(typeof s.proveedorNombre).toBe("string");
    // Reservados: ya no son elegibles; la fecha de entrega no cambia.
    expect((await repo().enviosPendientes(proveedorId)).map((e) => e.id)).toEqual([ids[2]]);
    expect(await repo().estadoEnvios(proveedorId, [ids[0]!])).toEqual([{ id: ids[0], estado: "entregado", liquidacionId: null, solicitudAnticipoId: s.id }]);
    const [despues] = await consultar<{ actualizado_en: Date }>(db(), sql`SELECT actualizado_en FROM orden_envio WHERE id = ${ids[0]}`);
    expect(new Date(despues!.actualizado_en).getTime()).toBe(new Date(sueltos[0]!.actualizado_en).getTime());
    // Una pendiente a la vez.
    expect((await repo().crearSolicitud(proveedorId, [ids[2]!], calcular, actor)).resultado).toBe("pendiente_existente");
    // La liquidacion semanal no toma lo reservado.
    const rango = { desde: new Date("2000-01-01T00:00:00Z"), hasta: new Date("2100-01-01T00:00:00Z"), periodoDesde: "2000-01-01", periodoHasta: "2099-12-31" };
    let semanal: number[] = [];
    await repo().liquidarProveedor(proveedorId, rango, (envios) => {
      semanal = envios.map((e) => e.id);
      throw new Error("solo mirar");
    }, null).catch(() => null);
    expect(semanal).toEqual([ids[2]]);

    // Listas, contador y correos.
    expect((await repo().solicitudesDelProveedor(proveedorId, 5)).map((x) => x.id)).toEqual([s.id]);
    expect((await repo().listarSolicitudes({ estado: "pendiente", pagina: 1, tamano: 10 })).items.map((x) => x.id)).toContain(s.id);
    expect((await repo().listarSolicitudes({ estado: "pendiente", desde: new Date("2100-01-01T00:00:00Z"), pagina: 1, tamano: 10 })).total).toBe(0);
    expect(await repo().correosAprobadores()).toContain("admin@cotizapp.test");
    expect((await repo().contactoProveedor(proveedorId))?.email).toBeTruthy();

    // Cancelar con otro proveedor = no_existe; rechazar libera.
    expect((await repo().cerrarSolicitud(s.id, { estado: "cancelada", actorId: actor, proveedorId: 3 })).resultado).toBe("no_existe");
    const rechazada = await repo().cerrarSolicitud(s.id, { estado: "rechazada", actorId: actor, motivo: "Reclamo abierto" });
    expect(rechazada).toMatchObject({ resultado: "ok", solicitud: { estado: "rechazada", motivoRechazo: "Reclamo abierto", resueltaPor: actor } });
    expect((await repo().cerrarSolicitud(s.id, { estado: "rechazada", actorId: actor })).resultado).toBe("no_pendiente");
    expect((await repo().enviosPendientes(proveedorId)).map((e) => e.id).sort((a, b) => a - b)).toEqual(ids);

    // Otra solicitud y aprobarla: liquidacion anticipada, entregas liquidadas, auditoria.
    const otra = await repo().crearSolicitud(proveedorId, [ids[2]!], calcular, actor);
    const sid = (otra as { solicitud: { id: number } }).solicitud.id;
    const aprobada = await repo().aprobarSolicitud(
      sid,
      (envios) => ({ montoBruto: 5000, comision: 0, comisionAnticipo: 3000, montoNeto: 2000, periodoDesde: "2026-09-01", periodoHasta: "2026-12-12", envios: envios.map((e) => ({ envioId: e.id, montoBruto: 5000, comision: 0, montoNeto: 5000 })) }),
      actor
    );
    expect(aprobada).toMatchObject({
      resultado: "ok",
      solicitud: { estado: "aprobada", resueltaPor: actor, montoBruto: 5000, montoNeto: 2000 },
      liquidacion: { tipo: "anticipada", comisionAnticipo: 3000, montoNeto: 2000 }
    });
    const l = (aprobada as { liquidacion: { id: number } }).liquidacion;
    expect((aprobada as { solicitud: { liquidacionId: number } }).solicitud.liquidacionId).toBe(l.id);
    expect(await repo().estadoEnvios(proveedorId, [ids[2]!])).toEqual([{ id: ids[2], estado: "entregado", liquidacionId: l.id, solicitudAnticipoId: sid }]);
    expect((await repo().aprobarSolicitud(sid, () => { throw new Error("no"); }, actor)).resultado).toBe("no_pendiente");
    const audit = await consultar<{ accion: string }>(db(), sql`SELECT accion FROM auditoria_log WHERE entidad = 'liquidacion_solicitud' AND entidad_id IN (${s.id}, ${sid}) ORDER BY id`);
    expect(audit.map((a) => a.accion)).toEqual(["crear", "editar", "crear", "aprobar"]);
  });

  it("el seed ya no tiene carpeta tributaria: inicio de actividades y tipo de cuenta en el perfil", async () => {
    const docs = await new DrizzleProveedorRepository(db()).listarDocumentos(2);
    expect(docs.map((d) => d.tipo).sort()).toEqual(["inicio_actividades", "resolucion_sanitaria", "vigencia"]);
    expect((await new DrizzleProveedorRepository(db()).perfil(2))?.tipoCuentaBancaria).toBe("corriente");
    expect((await new DrizzleProveedorRepository(db()).buscarPorId(2))?.tipoCuentaBancaria).toBe("corriente");
  });
});
