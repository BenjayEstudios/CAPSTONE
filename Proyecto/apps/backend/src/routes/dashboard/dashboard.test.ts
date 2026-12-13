import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

const SECRET = "secreto-solo-para-test";
let app: FastifyInstance;

const usuarios: Record<number, unknown> = {
  1: { usuario: { id: 1, estado: "activo", organizacionId: 1 }, rol: { permisos: { ver_todas_ordenes: "total" } }, organizacion: { id: 1, tipo: "interna", estado: "activa" } },
  2: { usuario: { id: 2, estado: "activo", organizacionId: 1 }, rol: { permisos: { crear_producto: "total" } }, organizacion: { id: 1, tipo: "interna", estado: "activa" } },
  // soporte: ve ordenes, no el catalogo
  3: { usuario: { id: 3, estado: "activo", organizacionId: 1 }, rol: { permisos: { ver_todas_ordenes: "total", crear_producto: "ninguno" } }, organizacion: { id: 1, tipo: "interna", estado: "activa" } }
};
const rangosAnalitica: Array<{ desde: Date; hasta: Date }> = [];
vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return usuarios[id] ?? null;
    }
  },
  DrizzleDashboardRepository: class {
    async totalesMes() { return { ordenes: 0, monto: 0, comision: 0, proveedoresActivos: 0 }; }
    async montoPorDia() { return []; }
    async proveedoresPorVolumen() { return []; }
    async productosSinImagen() { return { total: 0, items: [] }; }
    async productosSinOfertas() { return { total: 0, items: [] }; }
    async productosParaDuplicados() { return []; }
  },
  DrizzleAnaliticaRepository: class {
    async resumenBusquedas(r: { desde: Date; hasta: Date }) {
      rangosAnalitica.push(r);
      return { busquedas: 20, sinResultados: 5 };
    }
    async terminosSinResultados() { return [{ termino: "levadura", veces: 3 }]; }
    async kpisPlataforma() {
      return {
        ordenes: 2, gmv: 200000, ticketPromedio: 100000, comisiones: 16000, proveedoresConVentas: 1, clientesConCompras: 2,
        vistas: 100, clicks: 20, conversiones: 4, tasaClick: 0.2, tasaConversion: 0.2, tasaVistaConversion: 0.04,
        busquedas: 20, busquedasSinResultados: 5
      };
    }
  },
  // BI descriptivo (2026-12-12): un periodo con ventas y el anterior vacio.
  DrizzleAnalisisRepository: class {
    async totales(r: { desde: Date }) { return r.desde.getUTCMonth() === 9 ? { ordenes: 2, gmv: 300000, comision: 24000 } : { ordenes: 0, gmv: 0, comision: 0 }; }
    async montoPorDia() { return []; }
    async ventasPorCategoria() { return [{ categoriaId: 1, nombre: "Lácteos", monto: 300000 }]; }
    async topProductos() { return []; }
    async topProveedores() { return []; }
    async compradores() { return { total: 2, nuevos: 2 }; }
    async comunas() { return []; }
    async eventos() { return { vistas: 0, clicks: 0, conversiones: 0, busquedas: 0, sinResultados: 0 }; }
    async terminosSinResultados() { return []; }
  },
  DrizzleUsoListaIARepository: class {
    async resumen() { return { lecturas: 1, filasLeidas: 6, filasReconocidas: 5, aplicaciones: 1, ofertasCreadas: 2, ofertasActualizadas: 2, proveedores: 1 }; }
  }
}));

const bearer = (sub: string) => ({ authorization: `Bearer ${jwt.sign({ sub, organizacionId: 1, rol: "x" }, SECRET)}` });

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { dashboardRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  dashboardRoutes.forEach((r) => app.route(r));
});

describe("GET /dashboard/resumen", () => {
  it("401 sin token y 403 sin ver_todas_ordenes", async () => {
    expect((await app.inject({ method: "GET", url: "/dashboard/resumen" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/dashboard/resumen", headers: bearer("2") })).statusCode).toBe(403);
  });
  it("todo en cero y 6 semanas para marzo 2026", async () => {
    const r = await app.inject({ method: "GET", url: "/dashboard/resumen?mes=2026-03", headers: bearer("1") });
    expect(r.statusCode).toBe(200);
    const b = r.json();
    expect(b.mes).toBe("2026-03");
    expect(b.mesAnterior).toBe("2026-02");
    expect(b.kpis.ordenes).toEqual({ valor: 0, anterior: 0, variacionPct: null });
    expect(b.semanas.length).toBe(6);
    expect(b.saludCatalogo).toEqual({ sinImagen: 0, sinOfertas: 0, duplicadas: 0, detalle: [] });
  });
  it("mes invalido -> 400; sin mes usa el mes actual", async () => {
    expect((await app.inject({ method: "GET", url: "/dashboard/resumen?mes=2026-13", headers: bearer("1") })).statusCode).toBe(400);
    const r = await app.inject({ method: "GET", url: "/dashboard/resumen", headers: bearer("1") });
    expect(r.json().mes).toMatch(/^\d{4}-\d{2}$/);
  });
});

describe("GET /dashboard/catalogo (KAN-223)", () => {
  it("401 sin token; 403 sin permiso de catalogo (soporte)", async () => {
    expect((await app.inject({ method: "GET", url: "/dashboard/catalogo" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/dashboard/catalogo", headers: bearer("3") })).statusCode).toBe(403);
  });
  it("el editor de catalogo (crear_producto, sin ordenes) ve salud y busquedas sin resultado", async () => {
    const r = await app.inject({ method: "GET", url: "/dashboard/catalogo?mes=2026-10", headers: bearer("2") });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({
      mes: "2026-10",
      saludCatalogo: { sinImagen: 0, sinOfertas: 0, duplicadas: 0, detalle: [] },
      busquedas: { total: 20, sinResultados: 5, tasaSinResultados: 0.25, terminos: [{ termino: "levadura", veces: 3 }] }
    });
    // Mes en hora de Chile (octubre: UTC-3).
    expect(rangosAnalitica.at(-1)).toEqual({ desde: new Date("2026-10-01T03:00:00Z"), hasta: new Date("2026-11-01T03:00:00Z") });
    // y sigue sin poder ver el resumen con ordenes
    expect((await app.inject({ method: "GET", url: "/dashboard/resumen", headers: bearer("2") })).statusCode).toBe(403);
  });
  it("mes invalido -> 400", async () => {
    expect((await app.inject({ method: "GET", url: "/dashboard/catalogo?mes=2026-1", headers: bearer("2") })).statusCode).toBe(400);
  });
});

describe("GET /dashboard/kpis (KAN-220)", () => {
  it("401 sin token y 403 para el editor de catalogo (sin ordenes)", async () => {
    expect((await app.inject({ method: "GET", url: "/dashboard/kpis" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/dashboard/kpis", headers: bearer("2") })).statusCode).toBe(403);
  });
  it("embudo con conversion real, ventas y busquedas sin resultado del mes", async () => {
    const r = await app.inject({ method: "GET", url: "/dashboard/kpis?mes=2026-10", headers: bearer("1") });
    expect(r.statusCode).toBe(200);
    const b = r.json();
    expect(b.mes).toBe("2026-10");
    expect(b.embudo).toEqual({ vistas: 100, clicks: 20, conversiones: 4, tasaClick: 0.2, tasaConversion: 0.2, tasaVistaConversion: 0.04, tasaVistaOrden: 0.02 });
    expect(b.ventas.ordenesPagadas).toBe(2);
    expect(b.busquedas).toEqual({ total: 20, sinResultados: 5, tasaSinResultados: 0.25, terminos: [{ termino: "levadura", veces: 3 }] });
  });
  it("mes invalido -> 400", async () => {
    expect((await app.inject({ method: "GET", url: "/dashboard/kpis?mes=x", headers: bearer("1") })).statusCode).toBe(400);
  });
});

describe("GET /dashboard/analisis (BI descriptivo)", () => {
  it("401 sin token y 403 sin ver_todas_ordenes (editor de catalogo)", async () => {
    expect((await app.inject({ method: "GET", url: "/dashboard/analisis" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/dashboard/analisis", headers: bearer("2") })).statusCode).toBe(403);
  });
  it("mes cerrado: comparacion, frases y la tarjeta de la IA", async () => {
    const r = await app.inject({ method: "GET", url: "/dashboard/analisis?periodo=mes&mes=2026-10", headers: bearer("1") });
    expect(r.statusCode).toBe(200);
    const b = r.json();
    expect(b).toMatchObject({ periodo: "mes", desde: "2026-10-01", hasta: "2026-10-31", anterior: { desde: "2026-09-01", hasta: "2026-09-30" }, etiqueta: "octubre de 2026" });
    expect(b.ventas.gmv).toEqual({ valor: 300000, anterior: 0, variacionPct: null });
    expect(b.ventas.frase).toContain("no hay base de comparación");
    expect(b.serie).toHaveLength(31);
    expect(b.listaPreciosIA).toMatchObject({ lecturas: 1, coincidencia: 0.8333, minutosAhorrados: 4 });
    expect(b.conversion.frase).toContain("no se puede medir");
  });
  it("por defecto 30 dias; periodo invalido -> 400", async () => {
    const r = await app.inject({ method: "GET", url: "/dashboard/analisis", headers: bearer("1") });
    expect(r.json().periodo).toBe("30d");
    expect(r.json().serie).toHaveLength(30);
    expect((await app.inject({ method: "GET", url: "/dashboard/analisis?periodo=1y", headers: bearer("1") })).statusCode).toBe(400);
  });
});
