import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { CATALOGO_PLANTILLAS_CORREO } from "@cotizapp/domain";
import { consultar } from "../src/db/client.js";
import { DrizzlePlantillaCorreoRepository } from "../src/repositories/plantilla-correo.repository.js";
import { describeDb } from "./db.js";

// Plantillas de correo (KAN-234) contra el MySQL local con el seed: una fila
// por correo del catalogo. Todo se revierte al terminar cada test.
const ADMIN = 1;

describeDb("DrizzlePlantillaCorreoRepository", (db) => {
  const repo = () => new DrizzlePlantillaCorreoRepository(db());

  it("el seed trae una plantilla activa por correo del sistema, con sus variables", async () => {
    const filas = await repo().listar();
    expect(filas.map((f) => f.clave).sort()).toEqual(CATALOGO_PLANTILLAS_CORREO.map((p) => p.clave).sort());
    const compra = await repo().buscarPorClave("confirmacion_compra");
    const defecto = CATALOGO_PLANTILLAS_CORREO.find((p) => p.clave === "confirmacion_compra")!;
    expect(compra).toMatchObject({ activa: true, asunto: defecto.asunto, cuerpoHtml: defecto.cuerpoHtml, actualizadoPor: null, actualizadoPorNombre: null });
    // Las variables (con la marca de bloque) se guardan como JSON tal cual.
    expect(compra!.variables).toEqual(defecto.variables);
    expect(compra!.actualizadoEn).toBeInstanceOf(Date);
    expect(await repo().buscarPorClave("no_existe")).toBeNull();
  });

  it("guardar reemplaza por clave y escribe la auditoria con el id de la fila", async () => {
    const antes = (await repo().buscarPorClave("confirmacion_compra"))!;
    const g = await repo().guardar(
      { ...antes, asunto: "Tu compra {{folio}}", cuerpoTexto: null, activa: false },
      ADMIN,
      { usuarioId: ADMIN, entidad: "plantilla_correo", accion: "editar", datosAntes: { asunto: antes.asunto }, datosDespues: { asunto: "Tu compra {{folio}}" } }
    );
    expect(g).toMatchObject({ id: antes.id, asunto: "Tu compra {{folio}}", cuerpoTexto: null, activa: false, actualizadoPor: ADMIN });
    expect(g.actualizadoPorNombre).toBeTruthy();
    const [aud] = await consultar<{ n: number }>(
      db(),
      sql`SELECT COUNT(*) AS n FROM auditoria_log WHERE entidad = 'plantilla_correo' AND entidad_id = ${antes.id} AND accion = 'editar'`
    );
    expect(Number(aud!.n)).toBe(1);
  });

  it("guardar crea la fila si no existe (base sin seed de plantillas)", async () => {
    await db().execute(sql`DELETE FROM plantilla_correo WHERE clave = 'recuperacion_clave'`);
    expect(await repo().buscarPorClave("recuperacion_clave")).toBeNull();
    const g = await repo().guardar(
      {
        clave: "recuperacion_clave",
        nombre: "Recuperacion",
        descripcion: null,
        asunto: "Recupera {{nombre}}",
        cuerpoHtml: "<p>{{url_recuperacion}}</p>",
        cuerpoTexto: null,
        activa: true,
        variables: [{ nombre: "nombre", descripcion: "Nombre", ejemplo: "Ana" }]
      },
      ADMIN,
      { usuarioId: ADMIN, entidad: "plantilla_correo", accion: "crear", datosAntes: null, datosDespues: { clave: "recuperacion_clave" } }
    );
    expect(g).toMatchObject({ clave: "recuperacion_clave", asunto: "Recupera {{nombre}}", variables: [{ nombre: "nombre" }] });
  });

  it("registrarAuditoria deja la fila del correo de prueba", async () => {
    await repo().registrarAuditoria({ usuarioId: ADMIN, entidad: "correo_prueba", entidadId: 1, accion: "crear", datosAntes: null, datosDespues: { para: "a@x.cl" } });
    const [aud] = await consultar<{ n: number }>(db(), sql`SELECT COUNT(*) AS n FROM auditoria_log WHERE entidad = 'correo_prueba'`);
    expect(Number(aud!.n)).toBe(1);
  });
});
