import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { DrizzleTokenApiRepository, DrizzleWebhookProveedorRepository } from "../src/repositories/integracion.repository.js";
import { DrizzleOfertaRepository } from "../src/repositories/oferta.repository.js";
import { consultar } from "../src/db/client.js";
import { describeDb } from "./db.js";

// API para proveedores (KAN-228) contra el MySQL local con el seed. Todo
// corre dentro de la transaccion de describeDb y se revierte.
const LOS_ANDES = 2;
const VALLE = 3;
const FRIGOSUR = 4;
const USUARIO_LOS_ANDES = 4;
const HASH = "a".repeat(64);
const audit = (entidad: string) => ({ usuarioId: USUARIO_LOS_ANDES, entidad, entidadId: 0, accion: "crear" as const, datosAntes: null, datosDespues: { prueba: true } });

describeDb("DrizzleTokenApiRepository (KAN-228)", (db) => {
  const repo = () => new DrizzleTokenApiRepository(db());

  it("crea, lista sin secreto, autentica por hash y revoca solo dentro de la organizacion", async () => {
    const t = await repo().crear({ organizacionId: LOS_ANDES, nombre: "ERP", prefijo: "ctz_Ab12Cd34", tokenHash: HASH, creadoPor: USUARIO_LOS_ANDES }, audit("proveedor_api_token"));
    expect(t).toMatchObject({ nombre: "ERP", prefijo: "ctz_Ab12Cd34", estado: "activo", ultimoUsoEn: null, revocadoEn: null });
    expect(typeof t.creadoPor).toBe("string");
    expect(Object.keys(t)).not.toContain("tokenHash");
    const [a] = await consultar<{ entidad_id: number }>(db(), sql`SELECT entidad_id FROM auditoria_log WHERE entidad = 'proveedor_api_token' ORDER BY id DESC LIMIT 1`);
    expect(Number(a!.entidad_id)).toBe(t.id);

    expect((await repo().listar(LOS_ANDES)).map((x) => x.id)).toContain(t.id);
    expect((await repo().listar(VALLE)).map((x) => x.id)).not.toContain(t.id);
    expect(await repo().contarActivos(LOS_ANDES)).toBeGreaterThanOrEqual(1);

    const auth = await repo().buscarPorHash(HASH);
    expect(auth).toMatchObject({ id: t.id, organizacionId: LOS_ANDES, creadoPor: USUARIO_LOS_ANDES, revocadoEn: null, organizacion: { tipo: "proveedor", estado: "activa" } });
    expect(await repo().buscarPorHash("b".repeat(64))).toBeNull();

    await repo().marcarUso(t.id);
    const [u1] = await consultar<{ u: string }>(db(), sql`SELECT ultimo_uso_en AS u FROM proveedor_api_token WHERE id = ${t.id}`);
    expect(u1!.u).not.toBeNull();

    // Otra organizacion no lo revoca; la suya si, una sola vez.
    expect(await repo().revocar(VALLE, t.id, 9, audit("proveedor_api_token"))).toBe(false);
    expect(await repo().revocar(LOS_ANDES, t.id, USUARIO_LOS_ANDES, { ...audit("proveedor_api_token"), entidadId: t.id, accion: "eliminar" })).toBe(true);
    expect(await repo().revocar(LOS_ANDES, t.id, USUARIO_LOS_ANDES, audit("proveedor_api_token"))).toBe(false);
    expect((await repo().buscarPorHash(HASH))!.revocadoEn).toBeInstanceOf(Date);
    expect((await repo().listar(LOS_ANDES)).find((x) => x.id === t.id)!.estado).toBe("revocado");
  });
});

describeDb("DrizzleWebhookProveedorRepository (KAN-228)", (db) => {
  const repo = () => new DrizzleWebhookProveedorRepository(db());

  it("una configuracion por proveedor: guardar crea y despues reemplaza", async () => {
    const w1 = await repo().guardar(LOS_ANDES, { url: "https://a.example.cl/h", secreto: "whsec_1", activo: true }, USUARIO_LOS_ANDES, audit("proveedor_webhook"));
    expect(w1).toMatchObject({ organizacionId: LOS_ANDES, url: "https://a.example.cl/h", secreto: "whsec_1", activo: true });
    const w2 = await repo().guardar(LOS_ANDES, { url: "https://b.example.cl/h", secreto: "whsec_1", activo: false }, USUARIO_LOS_ANDES, audit("proveedor_webhook"));
    expect(w2).toMatchObject({ url: "https://b.example.cl/h", activo: false });
    const [n] = await consultar<{ n: number }>(db(), sql`SELECT COUNT(*) AS n FROM proveedor_webhook WHERE organizacion_id = ${LOS_ANDES}`);
    expect(Number(n!.n)).toBe(1);
    expect(await repo().activosDe([LOS_ANDES])).toEqual([]);
    await repo().guardar(VALLE, { url: "https://v.example.cl/h", secreto: "whsec_v", activo: true }, 9, audit("proveedor_webhook"));
    expect((await repo().activosDe([LOS_ANDES, VALLE, FRIGOSUR])).map((w) => w.organizacionId)).toEqual([VALLE]);
    expect(await repo().obtener(FRIGOSUR)).toBeNull();
  });

  it("datos de la venta pagada: un envio por proveedor con sus lineas, sku y comuna", async () => {
    const [o] = await consultar<{ id: number }>(db(), sql`SELECT id FROM orden WHERE codigo = 'CM-10001'`);
    const d = await repo().datosVentaPagada(Number(o!.id));
    expect(d).not.toBeNull();
    expect(d!.folio).toBe("CM-10001");
    expect(d!.envios.map((e) => e.proveedorId).sort()).toEqual([LOS_ANDES, FRIGOSUR]);
    for (const e of d!.envios) {
      expect(e.lineas.length).toBeGreaterThan(0);
      expect(e.lineas.every((l) => /^[A-Z]{3}-\d{4}$/.test(l.sku) && l.cajas > 0 && l.precioPorCaja > 0)).toBe(true);
      expect(e.lineas.reduce((s, l) => s + l.total, 0)).toBe(e.subtotal);
      expect(e.comuna).toEqual(expect.any(String));
    }
    expect(await repo().datosVentaPagada(999_999)).toBeNull();
  });

  it("cola: encolar es idempotente por venta, la toma es exclusiva y el resultado queda registrado", async () => {
    const [o] = await consultar<{ id: number }>(db(), sql`SELECT id FROM orden WHERE codigo = 'CM-10001'`);
    const ordenId = Number(o!.id);
    await repo().guardar(LOS_ANDES, { url: "https://a.example.cl/h", secreto: "whsec_1", activo: true }, USUARIO_LOS_ANDES, audit("proveedor_webhook"));
    const payload = JSON.stringify({ evento: "venta.pagada", orden: ordenId, z: 1, a: 2 });
    const [id] = await repo().encolar([{ organizacionId: LOS_ANDES, evento: "venta.pagada", ordenId, payload }]);
    expect(id).toEqual(expect.any(Number));
    expect(await repo().encolar([{ organizacionId: LOS_ANDES, evento: "venta.pagada", ordenId, payload }])).toEqual([]);
    // Las de prueba (orden NULL) no chocan entre si.
    expect(await repo().encolar([{ organizacionId: LOS_ANDES, evento: "prueba", ordenId: null, payload: "{}" }, { organizacionId: LOS_ANDES, evento: "prueba", ordenId: null, payload: "{}" }])).toHaveLength(2);

    const ahora = new Date(Date.now() + 1000);
    expect(await repo().pendientes(ahora, 100)).toContain(id);
    const e = await repo().tomar(id!, ahora, 300_000);
    // El cuerpo vuelve exacto (texto, no JSON reordenado): de eso depende la firma.
    expect(e).toMatchObject({ id, organizacionId: LOS_ANDES, evento: "venta.pagada", payload, intentos: 0, webhook: { url: "https://a.example.cl/h", secreto: "whsec_1" } });
    expect(await repo().tomar(id!, ahora, 300_000)).toBeNull();
    expect(await repo().pendientes(ahora, 100)).not.toContain(id);
    // Abandonada: pasado el plazo se puede retomar.
    expect(await repo().tomar(id!, new Date(ahora.getTime() + 300_001), 300_000)).not.toBeNull();

    await repo().registrarResultado(id!, { estado: "pendiente", intentos: 1, proximoIntentoEn: new Date(ahora.getTime() + 60_000), codigoHttp: 503, error: "x".repeat(400), entregadaEn: null });
    const [ultima] = (await repo().ultimas(LOS_ANDES, 50)).filter((x) => x.id === id);
    expect(ultima).toMatchObject({ estado: "pendiente", intentos: 1, ultimoCodigoHttp: 503, ordenId });
    expect(ultima!.ultimoError).toHaveLength(300);
    expect(ultima!.proximoIntentoEn).toBeInstanceOf(Date);
    expect(await repo().ultimas(VALLE, 50)).toEqual([]);
  });

  it("una entrega recien encolada se puede tomar en el mismo instante (MySQL redondea los ms del datetime)", async () => {
    await repo().guardar(LOS_ANDES, { url: "https://a.example.cl/h", secreto: "whsec_1", activo: true }, USUARIO_LOS_ANDES, audit("proveedor_webhook"));
    for (let i = 0; i < 5; i++) {
      const [id] = await repo().encolar([{ organizacionId: LOS_ANDES, evento: "prueba", ordenId: null, payload: "{}" }]);
      expect(await repo().tomar(id!, new Date(), 300_000)).not.toBeNull();
      await new Promise((r) => setTimeout(r, 137));
    }
  });

  it("contarPorEstado (KAN-237): entregas por estado de todos los proveedores", async () => {
    const antes = await repo().contarPorEstado();
    const [id] = await repo().encolar([{ organizacionId: LOS_ANDES, evento: "prueba", ordenId: null, payload: "{}" }]);
    await repo().registrarResultado(id!, { estado: "fallida", intentos: 1, proximoIntentoEn: null, codigoHttp: 500, error: "x", entregadaEn: null });
    const despues = await repo().contarPorEstado();
    expect((despues.fallida ?? 0) - (antes.fallida ?? 0)).toBe(1);
  });
});

describeDb("DrizzleOfertaRepository: lo que usa la API (KAN-228)", (db) => {
  const repo = () => new DrizzleOfertaRepository(db());

  it("busca la oferta del proveedor por SKU o EAN y solo la suya", async () => {
    const [p] = await consultar<{ id: number; sku: string }>(db(), sql`SELECT p.id, p.sku FROM producto p JOIN oferta o ON o.producto_id = p.id WHERE o.proveedor_id = ${LOS_ANDES} ORDER BY p.id LIMIT 1`);
    const porSku = await repo().buscarDeProveedorPorCodigo(LOS_ANDES, { sku: p!.sku });
    expect(porSku).toMatchObject({ proveedorId: LOS_ANDES, productoId: Number(p!.id), producto: { sku: p!.sku } });
    await db().execute(sql`UPDATE producto SET ean = '7800000000017' WHERE id = ${p!.id}`);
    expect((await repo().buscarDeProveedorPorCodigo(LOS_ANDES, { ean: "7800000000017" }))!.id).toBe(porSku!.id);
    expect((await repo().buscarPorId(porSku!.id))!.producto.ean).toBe("7800000000017");
    expect(await repo().buscarDeProveedorPorCodigo(LOS_ANDES, { sku: "NO-EXISTE" })).toBeNull();
    // Un producto que Los Andes no oferta (otro proveedor si): null.
    const [ajeno] = await consultar<{ sku: string }>(
      db(),
      sql`SELECT p.sku FROM producto p JOIN oferta o ON o.producto_id = p.id WHERE o.proveedor_id <> ${LOS_ANDES} AND NOT EXISTS (SELECT 1 FROM oferta x WHERE x.producto_id = p.id AND x.proveedor_id = ${LOS_ANDES}) LIMIT 1`
    );
    if (ajeno) expect(await repo().buscarDeProveedorPorCodigo(LOS_ANDES, { sku: ajeno.sku })).toBeNull();
  });

  it("actualizar con auditoria inserta la fila en la misma transaccion", async () => {
    const [o] = await consultar<{ id: number }>(db(), sql`SELECT id FROM oferta WHERE proveedor_id = ${LOS_ANDES} ORDER BY id LIMIT 1`);
    const id = Number(o!.id);
    await repo().actualizar(id, { cajasDisponibles: 7 }, null, {
      usuarioId: USUARIO_LOS_ANDES, entidad: "oferta", entidadId: id, accion: "editar", datosAntes: null, datosDespues: { origen: "api_integracion" }
    });
    const [a] = await consultar<{ entidad_id: number; datos_despues: unknown }>(db(), sql`SELECT entidad_id, datos_despues FROM auditoria_log WHERE entidad = 'oferta' ORDER BY id DESC LIMIT 1`);
    expect(Number(a!.entidad_id)).toBe(id);
    expect((await repo().buscarPorId(id))!.cajasDisponibles).toBe(7);
  });
});
