import { describe, expect, it, vi } from "vitest";
import type { ResultadoTarea } from "@cotizapp/domain";
import {
  actualizarTarea,
  CANDADO_VENCE_MS,
  candadoDeTarea,
  ejecutarTarea,
  ejecutarTareaAhora,
  listarEjecuciones,
  listarTareas,
  previsualizarCron,
  truncar,
  type EjecutoresTareas
} from "./tareas-programadas.use-cases.js";
import { evaluadorFalso, repoTareasMem } from "./tareas-programadas.fakes.test-utils.js";

const falla = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as { statusCode: number; code: string; message: string });
const AHORA = new Date("2026-12-14T10:00:30Z"); // lunes

function ejecutores(sobre: Partial<EjecutoresTareas> = {}): EjecutoresTareas {
  const ok = async (): Promise<ResultadoTarea> => ({ ok: true, resumen: "listo" });
  return { liquidaciones: ok, "vigencia-documentos": ok, webhooks: ok, particiones: ok, ...sobre };
}

describe("previsualizar y validar expresiones (KAN-235)", () => {
  const prev = previsualizarCron({ tareaRepository: repoTareasMem().repo, evaluadorCron: evaluadorFalso, ahora: () => AHORA });

  it("valida: descripcion en lenguaje natural y las proximas 3 ejecuciones", () => {
    const r = prev({ expresion: "0 3 * * 1", zona: "UTC" });
    expect(r).toEqual({
      valida: true,
      descripcion: "Cada lunes a las 03:00",
      proximas: [new Date("2026-12-21T03:00:00Z"), new Date("2026-12-28T03:00:00Z"), new Date("2027-01-04T03:00:00Z")]
    });
  });

  it("invalida, vacia o zona desconocida: valida=false con el motivo, sin lanzar", () => {
    expect(prev({ expresion: "0 3 *", zona: "UTC" })).toEqual({ valida: false, error: "La expresión debe tener 5 campos" });
    expect(prev({ expresion: "  " })).toMatchObject({ valida: false, error: "Escribe una expresión cron" });
    expect(prev({ expresion: "* * * * *", zona: "Marte/Base" })).toMatchObject({ valida: false, error: expect.stringContaining("Marte/Base") });
  });
});

describe("listar y actualizar tareas", () => {
  it("lista con descripcion del horario, proximas 3 y proxima teorica si nadie la calculo", async () => {
    const { repo } = repoTareasMem({ particiones: { activa: false } });
    const items = await listarTareas({ tareaRepository: repo, evaluadorCron: evaluadorFalso, ahora: () => AHORA })();
    const w = items.find((t) => t.clave === "webhooks")!;
    expect(w.descripcionHorario).toBe("Cada minuto");
    expect(w.proximas).toHaveLength(3);
    expect(w.proximaEjecucion).toEqual(new Date("2026-12-14T10:01:00Z"));
    const p = items.find((t) => t.clave === "particiones")!;
    expect(p).toMatchObject({ activa: false, proximaEjecucion: null, proximas: [] });
  });

  it("edita horario: valida, recalcula la proxima, devuelve las proximas 3 y audita", async () => {
    const m = repoTareasMem();
    const r = await actualizarTarea({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ahora: () => AHORA })("vigencia-documentos", { expresionCron: "0 3 * * 1" }, 1);
    expect(r).toMatchObject({ expresionCron: "0 3 * * 1", descripcionHorario: "Cada lunes a las 03:00", proximaEjecucion: new Date("2026-12-21T03:00:00Z") });
    expect(r.proximas).toHaveLength(3);
    expect(m.auditoria[0]).toMatchObject({
      usuarioId: 1, entidad: "tarea_programada", entidadId: 3, accion: "editar",
      datosAntes: { clave: "vigencia-documentos", expresionCron: "0 5 * * *" },
      datosDespues: { clave: "vigencia-documentos", expresionCron: "0 3 * * 1", activa: true }
    });
  });

  it("pausar deja la proxima en null y audita como suspender; reactivar la recalcula", async () => {
    const m = repoTareasMem();
    const deps = { tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ahora: () => AHORA };
    const p = await actualizarTarea(deps)("webhooks", { activa: false }, 1);
    expect(p).toMatchObject({ activa: false, proximaEjecucion: null, proximas: [] });
    expect(m.auditoria[0]!.accion).toBe("suspender");
    const a = await actualizarTarea(deps)("webhooks", { activa: true }, 1);
    expect(a.proximaEjecucion).toEqual(new Date("2026-12-14T10:01:00Z"));
    expect(m.auditoria[1]!.accion).toBe("editar");
  });

  it("errores: expresion invalida, zona invalida, clave desconocida, cuerpo vacio y tarea inexistente", async () => {
    const m = repoTareasMem();
    const uc = actualizarTarea({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ahora: () => AHORA });
    expect(await falla(uc("webhooks", { expresionCron: "61 * *" }, 1))).toMatchObject({ statusCode: 400, code: "EXPRESION_CRON_INVALIDA" });
    expect(await falla(uc("webhooks", { zonaHoraria: "Marte/Base" }, 1))).toMatchObject({ statusCode: 400, code: "ZONA_HORARIA_INVALIDA" });
    expect(await falla(uc("respaldo", { activa: true }, 1))).toMatchObject({ statusCode: 400, code: "VALIDACION" });
    expect(await falla(uc("webhooks", {}, 1))).toMatchObject({ statusCode: 400, code: "VALIDACION" });
    expect(await falla(uc("webhooks", { activa: "si" }, 1))).toMatchObject({ statusCode: 400 });
    m.tareas.splice(0, 1);
    expect(await falla(uc("webhooks", { activa: true }, 1))).toMatchObject({ statusCode: 404, code: "TAREA_NO_ENCONTRADA" });
    expect(m.auditoria).toHaveLength(0);
  });
});

describe("candadoDeTarea (deposito anticipado, 2026-12-12)", () => {
  it("libre: corre la operacion como ejecucion manual de la tarea y devuelve su valor", async () => {
    const m = repoTareasMem();
    const candado = candadoDeTarea({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ahora: () => AHORA }, "liquidaciones", 5);
    const r = await candado(async () => 42, (v) => `valor ${v}`);
    expect(r).toEqual({ ocupada: false, valor: 42 });
    expect(m.buscar("liquidaciones")).toMatchObject({ enEjecucion: false, ultimoResultado: "ok", ultimoResumen: "valor 42" });
  });

  it("con la tarea corriendo: ocupada y no ejecuta nada", async () => {
    const m = repoTareasMem({ liquidaciones: { enEjecucion: true, bloqueadaDesde: new Date(AHORA.getTime() - 60_000) } });
    const fn = vi.fn(async () => 1);
    const r = await candadoDeTarea({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ahora: () => AHORA }, "liquidaciones", 5)(fn, () => "");
    expect(r).toEqual({ ocupada: true });
    expect(fn).not.toHaveBeenCalled();
  });

  it("un error de la operacion queda en el historial, libera el candado y se relanza tal cual", async () => {
    const m = repoTareasMem();
    const candado = candadoDeTarea({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ahora: () => AHORA }, "liquidaciones", 5);
    const error = Object.assign(new Error("Tu acumulado cambió"), { code: "ACUMULADO_CAMBIO" });
    await expect(candado(async () => { throw error; }, () => "")).rejects.toBe(error);
    expect(m.buscar("liquidaciones")).toMatchObject({ enEjecucion: false, ultimoResultado: "error" });
  });
});

describe("ejecutarTarea: candado e historial", () => {
  it("dos intentos simultaneos: solo uno corre; el otro ve la tarea ocupada", async () => {
    const m = repoTareasMem();
    let soltar!: () => void;
    const corre = vi.fn(() => new Promise<ResultadoTarea>((r) => (soltar = () => r({ ok: true, resumen: "3 entregas" }))));
    const uc = ejecutarTarea({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ejecutores: ejecutores({ webhooks: corre }), ahora: () => AHORA });
    const [a, b] = await Promise.all([uc("webhooks", { origen: "planificador" }), uc("webhooks", { origen: "cron" })]);
    expect([a.estado, b.estado].sort()).toEqual(["iniciada", "ocupada"]);
    expect(m.buscar("webhooks")).toMatchObject({ enEjecucion: true, bloqueadaDesde: AHORA });
    soltar();
    const e = await (a.estado === "iniciada" ? a : (b as Extract<typeof b, { estado: "iniciada" }>)).termino;
    expect(corre).toHaveBeenCalledTimes(1);
    expect(e).toMatchObject({ estado: "ok", origen: "planificador", resumen: "3 entregas", error: null });
    expect(m.buscar("webhooks")).toMatchObject({ enEjecucion: false, bloqueadaDesde: null, ultimoResultado: "ok", ultimoResumen: "3 entregas", proximaEjecucion: new Date("2026-12-14T10:01:00Z") });
    // Libre otra vez: el siguiente intento corre.
    expect((await uc("webhooks", { origen: "cron" })).estado).toBe("iniciada");
  });

  it("un candado vencido (proceso caido) se retoma", async () => {
    const m = repoTareasMem({ liquidaciones: { enEjecucion: true, bloqueadaDesde: new Date(AHORA.getTime() - CANDADO_VENCE_MS - 1000) } });
    const uc = ejecutarTarea({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ejecutores: ejecutores(), ahora: () => AHORA });
    expect((await uc("liquidaciones", { origen: "planificador" })).estado).toBe("iniciada");
    const m2 = repoTareasMem({ liquidaciones: { enEjecucion: true, bloqueadaDesde: new Date(AHORA.getTime() - 60_000) } });
    const uc2 = ejecutarTarea({ tareaRepository: m2.repo, evaluadorCron: evaluadorFalso, ejecutores: ejecutores(), ahora: () => AHORA });
    expect((await uc2("liquidaciones", { origen: "planificador" })).estado).toBe("ocupada");
  });

  it("un job que lanza o termina con ok=false queda como error con el motivo truncado, y libera el candado", async () => {
    const m = repoTareasMem();
    const largo = "x".repeat(5000);
    const uc = ejecutarTarea({
      tareaRepository: m.repo,
      evaluadorCron: evaluadorFalso,
      ejecutores: ejecutores({ particiones: async () => { throw new Error(largo); }, liquidaciones: async () => ({ ok: false, resumen: "1 creada", error: "Proveedor 3: sin cuenta" }) }),
      ahora: () => AHORA
    });
    const p = await uc("particiones", { origen: "planificador" });
    const ep = await (p as Extract<typeof p, { estado: "iniciada" }>).termino;
    expect(ep.estado).toBe("error");
    expect(ep.error).toHaveLength(1000);
    expect(m.buscar("particiones")).toMatchObject({ enEjecucion: false, ultimoResultado: "error" });
    const l = await uc("liquidaciones", { origen: "cron" });
    const el = await (l as Extract<typeof l, { estado: "iniciada" }>).termino;
    expect(el).toMatchObject({ estado: "error", resumen: "1 creada", error: "Proveedor 3: sin cuenta" });
  });

  it("pasa los args del script al job y una tarea pausada queda sin proxima", async () => {
    const m = repoTareasMem({ liquidaciones: { activa: false } });
    const job = vi.fn(async () => ({ ok: true, resumen: "ok" }));
    const uc = ejecutarTarea({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ejecutores: ejecutores({ liquidaciones: job }), ahora: () => AHORA });
    const r = await uc("liquidaciones", { origen: "cron", args: ["2026-10-12", "2026-10-18"] });
    await (r as Extract<typeof r, { estado: "iniciada" }>).termino;
    expect(job).toHaveBeenCalledWith(["2026-10-12", "2026-10-18"]);
    expect(m.buscar("liquidaciones")!.proximaEjecucion).toBeNull();
  });

  it("el historial se registra, se pagina y se poda a las ultimas 500 por tarea", async () => {
    const m = repoTareasMem();
    const deps = { tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ejecutores: ejecutores(), ahora: () => AHORA };
    for (let i = 0; i < 3; i++) {
      const r = await ejecutarTarea(deps)("webhooks", { origen: "planificador" });
      await (r as Extract<typeof r, { estado: "iniciada" }>).termino;
    }
    const r = await ejecutarTarea(deps)("vigencia-documentos", { origen: "cron" });
    await (r as Extract<typeof r, { estado: "iniciada" }>).termino;
    const todas = await listarEjecuciones(deps)({ pagina: "1", tamano: "2" });
    expect(todas).toMatchObject({ total: 4, pagina: 1, tamano: 2, totalPaginas: 2 });
    expect(todas.items.map((e) => e.clave)).toEqual(["vigencia-documentos", "webhooks"]);
    expect((await listarEjecuciones(deps)({ clave: "webhooks" })).total).toBe(3);
    expect(await m.repo.podarHistorial("webhooks", 1)).toBe(2);
  });
});

describe("Ejecutar ahora (admin)", () => {
  it("espera el resultado, audita la ejecucion manual con el usuario y responde ok", async () => {
    const m = repoTareasMem();
    const r = await ejecutarTareaAhora({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ejecutores: ejecutores(), ahora: () => AHORA })("vigencia-documentos", 7);
    expect(r.estado).toBe("ok");
    expect(r.ejecucion).toMatchObject({ clave: "vigencia-documentos", origen: "manual", usuarioId: 7, estado: "ok" });
    expect(m.auditoria[0]).toMatchObject({ usuarioId: 7, entidad: "tarea_ejecucion", entidadId: r.ejecucion.id, accion: "crear", datosDespues: { tarea: "vigencia-documentos", origen: "manual" } });
  });

  it("409 si ya se esta ejecutando (respeta el candado)", async () => {
    const m = repoTareasMem({ webhooks: { enEjecucion: true, bloqueadaDesde: AHORA } });
    const e = await falla(ejecutarTareaAhora({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ejecutores: ejecutores(), ahora: () => AHORA })("webhooks", 7));
    expect(e).toMatchObject({ statusCode: 409, code: "TAREA_EN_EJECUCION" });
  });

  it("si tarda mas que la espera responde en_curso y la tarea termina sola", async () => {
    const m = repoTareasMem();
    let soltar!: () => void;
    const lento = () => new Promise<ResultadoTarea>((r) => (soltar = () => r({ ok: true, resumen: "fin" })));
    const r = await ejecutarTareaAhora({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ejecutores: ejecutores({ liquidaciones: lento }), ahora: () => AHORA, esperaMs: 10 })("liquidaciones", 7);
    expect(r).toMatchObject({ estado: "en_curso", ejecucion: { estado: "en_curso" } });
    soltar();
    await vi.waitFor(() => expect(m.ejecuciones[0]!.estado).toBe("ok"));
  });
});

it("truncar", () => {
  expect(truncar(null, 5)).toBeNull();
  expect(truncar("", 5)).toBeNull();
  expect(truncar("abc", 5)).toBe("abc");
  expect(truncar("abcdefgh", 5)).toBe("abcd…");
});
