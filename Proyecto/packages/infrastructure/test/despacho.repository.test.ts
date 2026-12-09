import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { DrizzleDespachoRepository } from "../src/repositories/despacho.repository.js";
import { consultar } from "../src/db/client.js";
import { describeDb } from "./db.js";

// Datos para el courier y envios de courier guardados en auditoria_log
// (KAN-215), contra el seed. Cada test corre en una transaccion que se revierte.
describeDb("Despachos: datos para el courier", (db) => {
  it("comuna y bodega del proveedor con su codigo CUT; null para quien no es proveedor", async () => {
    const repo = new DrizzleDespachoRepository(db());
    const [c] = await consultar<{ id: number; codigo: string }>(db(), sql`SELECT id, codigo FROM comuna WHERE nombre = 'Ñuñoa'`);
    expect(await repo.comuna(Number(c!.id))).toEqual({ comunaId: Number(c!.id), comuna: "Ñuñoa", comunaCodigo: c!.codigo, regionCodigo: "13" });
    expect(await repo.comuna(32000)).toBeNull();
    const [p] = await consultar<{ id: number }>(
      db(),
      sql`SELECT o.id FROM organizacion o WHERE o.tipo = 'proveedor' AND (o.direccion_id IS NOT NULL OR EXISTS (SELECT 1 FROM punto_retiro pr WHERE pr.proveedor_id = o.id AND pr.activo = 1)) ORDER BY o.id LIMIT 1`
    );
    expect(await repo.origenProveedor(Number(p!.id))).toMatchObject({ comunaCodigo: expect.any(String), regionCodigo: expect.any(String) });
    const [cliente] = await consultar<{ id: number }>(db(), sql`SELECT id FROM organizacion WHERE tipo = 'cliente' ORDER BY id LIMIT 1`);
    expect(await repo.origenProveedor(Number(cliente!.id))).toBeNull();
  });

  it("datosEnvio de un despacho: destino, destinatario y cajas; registrar y leer el envio del courier", async () => {
    const repo = new DrizzleDespachoRepository(db());
    const [e] = await consultar<{ id: number; cajas: string }>(
      db(),
      sql`SELECT e.id, (SELECT SUM(l.cantidad) FROM orden_linea l WHERE l.orden_envio_id = e.id) AS cajas
          FROM orden_envio e WHERE e.modalidad = 'despacho' AND e.direccion_entrega_id IS NOT NULL ORDER BY e.id LIMIT 1`
    );
    const d = await repo.datosEnvio(Number(e!.id));
    expect(d).toMatchObject({ envioId: Number(e!.id), modalidad: "despacho", cajas: Number(e!.cajas), ordenCodigo: expect.stringMatching(/^CM-/) });
    expect(d!.destino).toMatchObject({ comuna: expect.any(String), comunaCodigo: expect.any(String) });
    expect(d!.destinatario).toMatchObject({ nombre: expect.any(String), direccion: expect.any(String) });
    expect(await repo.datosEnvio(99999999)).toBeNull();

    expect(await repo.envioCourier(Number(e!.id))).toBeNull();
    await repo.registrarEnvioCourier({
      usuarioId: null, entidad: "orden_envio", entidadId: Number(e!.id), accion: "editar", datosAntes: null,
      datosDespues: { operacion: "crear_envio_courier", courier: "SIMULADO", codigoSeguimiento: "SIM-X-ABCDEF", idExterno: "SIM-X-ABCDEF", etiquetaUrl: null }
    });
    expect(await repo.envioCourier(Number(e!.id))).toMatchObject({ courier: "SIMULADO", codigoSeguimiento: "SIM-X-ABCDEF", idExterno: "SIM-X-ABCDEF", creadoEn: expect.any(Date) });
  });
});
