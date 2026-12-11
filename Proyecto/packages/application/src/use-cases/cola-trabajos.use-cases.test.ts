import { describe, expect, it, vi } from "vitest";
import type {
  ColaTrabajos,
  CorreoSaliente,
  EstadoTrabajoFallido,
  NuevoTrabajoFallido,
  ProcesadorTrabajos,
  RegistroAuditoria,
  TrabajoEnCola,
  TrabajoFallido,
  TrabajoFallidoRepository
} from "@cotizapp/domain";
import {
  correoEnCola,
  crearProcesadorTrabajos,
  descartarTrabajoFallido,
  estadoColaTrabajos,
  listarTrabajosFallidos,
  manejadorEnviarCorreo,
  REENCOLADO_ABANDONADO_MS,
  reintentarTrabajoFallido
} from "./cola-trabajos.use-cases.js";

// Cola de trabajos (KAN-237): procesador (agotado -> trabajo_fallido, sin
// duplicar en un reintento), correo por la cola con respaldo directo y los
// casos de uso del admin. Repositorio y cola en memoria (dobles de prueba).

const AHORA = new Date("2026-12-12T12:00:00Z");

function repoEnMemoria() {
  const filas: TrabajoFallido[] = [];
  const auditoria: RegistroAuditoria[] = [];
  const repo: TrabajoFallidoRepository = {
    async registrar(t: NuevoTrabajoFallido, ahora: Date) {
      const id = filas.length + 1;
      filas.push({ id, ...t, reintentosManuales: 0, estado: "pendiente", creadoEn: ahora, ultimoFalloEn: ahora, actualizadoEn: ahora, usuarioId: null, usuarioNombre: null });
      return id;
    },
    async buscarPorId(id) {
      const f = filas.find((x) => x.id === id);
      return f ? { ...f } : null;
    },
    async listar(f) {
      const items = filas.filter((x) => (!f.estado || x.estado === f.estado) && (!f.cola || x.cola === f.cola)).reverse();
      return { items: items.slice((f.pagina - 1) * f.tamano, f.pagina * f.tamano), total: items.length };
    },
    async contarPorEstado() {
      const r: Partial<Record<EstadoTrabajoFallido, number>> = {};
      for (const f of filas) r[f.estado] = (r[f.estado] ?? 0) + 1;
      return r;
    },
    async cambiarEstado(id, desde, cambio, a) {
      const f = filas.find((x) => x.id === id);
      if (!f || !desde.includes(f.estado)) return false;
      f.estado = cambio.estado;
      f.actualizadoEn = cambio.ahora;
      if (cambio.usuarioId !== undefined) f.usuarioId = cambio.usuarioId;
      if (cambio.sumarReintento) f.reintentosManuales++;
      if (a) auditoria.push(a);
      return true;
    },
    async fallarOtraVez(id, error, intentos, ahora) {
      Object.assign(filas.find((x) => x.id === id)!, { estado: "pendiente", error, intentos, ultimoFalloEn: ahora, actualizadoEn: ahora });
    }
  };
  return { repo, filas, auditoria };
}

/** Cola falsa minima: con 5 intentos seguidos, como BullMQ sin esperar el backoff. */
function colaFalsa(intentos = 5) {
  let p: ProcesadorTrabajos | null = null;
  const intentosHechos: number[] = [];
  const cola: ColaTrabajos & { caida: boolean } = {
    modo: "redis",
    caida: false,
    iniciar: (procesador) => void (p = procesador),
    async encolar(t: TrabajoEnCola) {
      if (cola.caida) throw new Error("Redis no disponible");
      for (let i = 1; i <= intentos; i++) {
        try {
          await p!.ejecutar(t);
          intentosHechos.push(i);
          await p!.alCompletar(t);
          return;
        } catch (e) {
          if (i === intentos) {
            intentosHechos.push(i);
            await p!.alAgotar(t, (e as Error).message, i);
          }
        }
      }
    },
    estado: async () => ({ modo: "redis", conectada: true, colas: [{ cola: "correos", esperando: 1, enProceso: 0, reintentando: 2, completados: 3, fallidos: 4 }] }),
    disponible: async () => true,
    cerrar: async () => {}
  };
  return { cola, intentosHechos };
}

const correo: CorreoSaliente = { para: "compras@elfogon.test", asunto: "Confirmacion de compra CM-1", texto: "Gracias", plantilla: { clave: "confirmacion_compra", variables: { folio: "CM-1" } } };

describe("crearProcesadorTrabajos", () => {
  it("un trabajo que agota sus intentos queda en trabajo_fallido con sus datos exactos y el ultimo error", async () => {
    const { repo, filas } = repoEnMemoria();
    const enviar = vi.fn(async () => {
      throw new Error("535 Authentication failed");
    });
    const { cola } = colaFalsa(5);
    cola.iniciar(crearProcesadorTrabajos({ manejadores: { "correos:enviar": manejadorEnviarCorreo({ enviar }) }, trabajoFallidoRepository: repo, ahora: () => AHORA }));
    await cola.encolar({ cola: "correos", nombre: "enviar", datos: { correo } });

    expect(enviar).toHaveBeenCalledTimes(5);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ cola: "correos", nombre: "enviar", datos: { correo }, error: "535 Authentication failed", intentos: 5, estado: "pendiente" });
  });

  it("si un intento intermedio funciona no queda nada en trabajo_fallido", async () => {
    const { repo, filas } = repoEnMemoria();
    let n = 0;
    const enviar = vi.fn(async () => {
      if (++n < 3) throw new Error("ETIMEDOUT");
    });
    const { cola, intentosHechos } = colaFalsa(5);
    cola.iniciar(crearProcesadorTrabajos({ manejadores: { "correos:enviar": manejadorEnviarCorreo({ enviar }) }, trabajoFallidoRepository: repo }));
    await cola.encolar({ cola: "correos", nombre: "enviar", datos: { correo } });
    expect(enviar).toHaveBeenCalledTimes(3);
    expect(intentosHechos).toEqual([3]);
    expect(filas).toHaveLength(0);
  });

  it("un reintento manual que vuelve a fallar actualiza la misma fila; si funciona, la deja resuelta", async () => {
    const { repo, filas } = repoEnMemoria();
    const id = await repo.registrar({ cola: "correos", nombre: "enviar", datos: { correo }, error: "viejo", intentos: 5 }, AHORA);
    await repo.cambiarEstado(id, ["pendiente"], { estado: "reencolado", ahora: AHORA });
    const falla = crearProcesadorTrabajos({ manejadores: {}, trabajoFallidoRepository: repo, ahora: () => AHORA });
    await falla.alAgotar({ cola: "correos", nombre: "enviar", datos: {}, trabajoFallidoId: id }, "nuevo error", 5);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ estado: "pendiente", error: "nuevo error" });

    await repo.cambiarEstado(id, ["pendiente"], { estado: "reencolado", ahora: AHORA });
    await falla.alCompletar({ cola: "correos", nombre: "enviar", datos: {}, trabajoFallidoId: id });
    expect(filas[0]!.estado).toBe("resuelto");
  });

  it("un trabajo desconocido o con datos invalidos falla (y se reintenta); alAgotar nunca lanza aunque falle la base", async () => {
    const log = vi.fn();
    const p = crearProcesadorTrabajos({
      manejadores: { "correos:enviar": manejadorEnviarCorreo({ enviar: async () => {} }) },
      trabajoFallidoRepository: { registrar: async () => Promise.reject(new Error("sin base")) } as unknown as TrabajoFallidoRepository,
      log
    });
    await expect(p.ejecutar({ cola: "correos", nombre: "otro", datos: {} })).rejects.toThrow("Trabajo desconocido");
    await expect(p.ejecutar({ cola: "correos", nombre: "enviar", datos: { correo: { para: "x" } } })).rejects.toThrow("Datos del correo invalidos");
    await expect(p.alAgotar({ cola: "correos", nombre: "enviar", datos: {} }, "x", 5)).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith(expect.stringContaining("No se pudo registrar"), expect.any(Error));
  });

  it("trunca el error a 1000 caracteres", async () => {
    const { repo, filas } = repoEnMemoria();
    await crearProcesadorTrabajos({ manejadores: {}, trabajoFallidoRepository: repo }).alAgotar({ cola: "correos", nombre: "enviar", datos: {} }, "x".repeat(5000), 5);
    expect(filas[0]!.error).toHaveLength(1000);
  });
});

describe("correoEnCola", () => {
  it("encola el correo con su plantilla y no lo envia en el momento", async () => {
    const encolados: TrabajoEnCola[] = [];
    const respaldo = { enviar: vi.fn(async () => {}) };
    const cola = { encolar: async (t: TrabajoEnCola) => void encolados.push(t) } as unknown as ColaTrabajos;
    await correoEnCola({ colaTrabajos: cola, respaldo }).enviar(correo);
    expect(encolados).toEqual([{ cola: "correos", nombre: "enviar", datos: { correo } }]);
    expect(respaldo.enviar).not.toHaveBeenCalled();
  });

  it("si la cola no lo acepta (Redis caido), lo envia directo como antes; si eso falla, lanza como antes", async () => {
    const { cola } = colaFalsa();
    cola.caida = true;
    const respaldo = { enviar: vi.fn(async () => {}) };
    const log = vi.fn();
    await correoEnCola({ colaTrabajos: cola, respaldo, log }).enviar(correo);
    expect(respaldo.enviar).toHaveBeenCalledWith(correo);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("se envia directo"), expect.any(Error));

    respaldo.enviar.mockRejectedValueOnce(new Error("SMTP caido"));
    await expect(correoEnCola({ colaTrabajos: cola, respaldo }).enviar(correo)).rejects.toThrow("SMTP caido");
  });
});

describe("casos de uso del admin", () => {
  async function conFallido() {
    const { repo, filas, auditoria } = repoEnMemoria();
    const id = await repo.registrar({ cola: "correos", nombre: "enviar", datos: { correo }, error: "535", intentos: 5 }, AHORA);
    return { repo, filas, auditoria, id };
  }

  it("estado junta la cola y los conteos de trabajo_fallido; listar valida y pagina", async () => {
    const { repo } = await conFallido();
    const { cola } = colaFalsa();
    expect(await estadoColaTrabajos({ colaTrabajos: cola, trabajoFallidoRepository: repo })()).toMatchObject({ modo: "redis", conectada: true, fallidos: { pendiente: 1 } });
    expect(await listarTrabajosFallidos({ trabajoFallidoRepository: repo })({ estado: "pendiente" })).toMatchObject({ total: 1, pagina: 1, tamano: 20, totalPaginas: 1 });
    await expect(listarTrabajosFallidos({ trabajoFallidoRepository: repo })({ estado: "otro" })).rejects.toMatchObject({ code: "VALIDACION" });
  });

  it("reintentar vuelve a encolar los mismos datos, con auditoria; si ahora funciona queda resuelto", async () => {
    const { repo, auditoria, id } = await conFallido();
    const enviar = vi.fn(async () => {});
    const { cola } = colaFalsa();
    cola.iniciar(crearProcesadorTrabajos({ manejadores: { "correos:enviar": manejadorEnviarCorreo({ enviar }) }, trabajoFallidoRepository: repo }));
    const t = await reintentarTrabajoFallido({ colaTrabajos: cola, trabajoFallidoRepository: repo, ahora: () => AHORA })(id, 7);
    expect(enviar).toHaveBeenCalledWith(correo);
    expect(t).toMatchObject({ estado: "resuelto", reintentosManuales: 1, usuarioId: 7 });
    expect(auditoria).toEqual([expect.objectContaining({ entidad: "trabajo_fallido", entidadId: id, usuarioId: 7, datosAntes: { estado: "pendiente" } })]);
    // Ya resuelto: no se reintenta de nuevo.
    await expect(reintentarTrabajoFallido({ colaTrabajos: cola, trabajoFallidoRepository: repo })(id, 7)).rejects.toMatchObject({ statusCode: 409, code: "TRABAJO_NO_REINTENTABLE" });
  });

  it("reintentar con la cola caida devuelve la fila a su estado y responde 503", async () => {
    const { repo, filas, id } = await conFallido();
    const { cola } = colaFalsa();
    cola.caida = true;
    await expect(reintentarTrabajoFallido({ colaTrabajos: cola, trabajoFallidoRepository: repo })(id, 7)).rejects.toMatchObject({ statusCode: 503, code: "COLA_NO_DISPONIBLE" });
    expect(filas[0]!.estado).toBe("pendiente");
  });

  it("reencolado: no se reintenta de nuevo salvo que haya quedado abandonado (mas de una hora)", async () => {
    const { repo, filas, id } = await conFallido();
    await repo.cambiarEstado(id, ["pendiente"], { estado: "reencolado", ahora: AHORA });
    const { cola } = colaFalsa();
    cola.iniciar(crearProcesadorTrabajos({ manejadores: { "correos:enviar": async () => {} }, trabajoFallidoRepository: repo }));
    await expect(reintentarTrabajoFallido({ colaTrabajos: cola, trabajoFallidoRepository: repo, ahora: () => AHORA })(id, 7)).rejects.toMatchObject({ statusCode: 409 });
    const despues = new Date(AHORA.getTime() + REENCOLADO_ABANDONADO_MS + 1000);
    await reintentarTrabajoFallido({ colaTrabajos: cola, trabajoFallidoRepository: repo, ahora: () => despues })(id, 7);
    expect(filas[0]!.estado).toBe("resuelto");
  });

  it("404 si no existe; 409 si es un trabajo que el backend no conoce", async () => {
    const { repo } = repoEnMemoria();
    const { cola } = colaFalsa();
    await expect(reintentarTrabajoFallido({ colaTrabajos: cola, trabajoFallidoRepository: repo })(99, 7)).rejects.toMatchObject({ statusCode: 404 });
    const id = await repo.registrar({ cola: "correos", nombre: "borrado", datos: {}, error: "x", intentos: 5 }, AHORA);
    await expect(reintentarTrabajoFallido({ colaTrabajos: cola, trabajoFallidoRepository: repo })(id, 7)).rejects.toMatchObject({ statusCode: 409, code: "TRABAJO_DESCONOCIDO" });
  });

  it("descartar solo un pendiente, con auditoria; un descartado se puede reintentar", async () => {
    const { repo, auditoria, id } = await conFallido();
    expect(await descartarTrabajoFallido({ trabajoFallidoRepository: repo })(id, 7)).toMatchObject({ estado: "descartado", usuarioId: 7 });
    expect(auditoria).toHaveLength(1);
    await expect(descartarTrabajoFallido({ trabajoFallidoRepository: repo })(id, 7)).rejects.toMatchObject({ statusCode: 409, code: "TRABAJO_NO_DESCARTABLE" });
    const { cola } = colaFalsa();
    cola.iniciar(crearProcesadorTrabajos({ manejadores: { "correos:enviar": async () => {} }, trabajoFallidoRepository: repo }));
    expect((await reintentarTrabajoFallido({ colaTrabajos: cola, trabajoFallidoRepository: repo })(id, 7)).estado).toBe("resuelto");
  });
});
