import { describe, expect, it } from "vitest";
import type { Categoria, FichaPublicacion, ProductoEstado, PublicacionProductosRepository, RegistroAuditoria } from "@cotizapp/domain";
import { cambiarPublicacionProductos } from "./publicacion-productos.use-case.js";
import { categoriaRepoEnMemoria } from "./categoria.use-cases.test.js";
import { ErrorAplicacion } from "../errors.js";

const img = { url: "https://cdn.test/a.jpg", textoAlt: null, orden: 0, esPrincipal: true, subidaPor: null, subidaEn: "2026-12-01" };
const ficha = (id: number, estado: ProductoEstado, extra: Partial<FichaPublicacion> = {}): FichaPublicacion => ({
  id, nombre: `Producto ${id}`, sku: `SKU-${id}`, categoriaId: 4, precioReferencia: 1990, topeSobreReferenciaPct: 30,
  imagenes: [img], estado, ...extra
});

function repo(fichas: FichaPublicacion[]) {
  const auditorias: RegistroAuditoria[] = [];
  const consultas: unknown[] = [];
  const r: PublicacionProductosRepository & { auditorias: RegistroAuditoria[]; consultas: unknown[] } = {
    auditorias,
    consultas,
    fichasPorIds: async (ids) => fichas.filter((f) => ids.includes(f.id)).map((f) => ({ ...f })),
    fichasPorSeleccion: async (f, limite) => {
      consultas.push(f);
      return fichas
        .filter((x) => x.estado === f.estado)
        .filter((x) => !f.sinImagen || x.imagenes.length === 0)
        .filter((x) => !f.categoriaIds || f.categoriaIds.includes(x.categoriaId))
        .slice(0, limite)
        .map((x) => ({ ...x }));
    },
    cambiarEstado: async (ids, desde, hacia, auditoria) => {
      const hechos: number[] = [];
      for (const f of fichas) {
        if (ids.includes(f.id) && desde.includes(f.estado)) {
          auditorias.push(auditoria(f.id));
          f.estado = hacia;
          hechos.push(f.id);
        }
      }
      return hechos;
    }
  };
  return r;
}

const categorias: Categoria[] = [
  { id: 4, padreId: null, nombre: "Frutas y verduras", slug: "frutas-y-verduras", orden: 4, estado: "activa" },
  { id: 40, padreId: 4, nombre: "Hortalizas", slug: "hortalizas", orden: 1, estado: "activa" },
  { id: 5, padreId: null, nombre: "Bebidas", slug: "bebidas", orden: 5, estado: "activa" }
];

const caso = (fichas: FichaPublicacion[]) => {
  const publicacionRepository = repo(fichas);
  return { publicacionRepository, uc: cambiarPublicacionProductos({ publicacionRepository, categoriaRepository: categoriaRepoEnMemoria(categorias) }) };
};

describe("cambiarPublicacionProductos", () => {
  it("despublica por ids: archiva, audita con motivo y omite lo que no aplica", async () => {
    const fichas = [ficha(1, "publicado"), ficha(2, "archivado"), ficha(3, "borrador")];
    const { uc, publicacionRepository } = caso(fichas);
    const r = await uc({ accion: "despublicar", motivo: "No corresponde al rubro", ids: [1, 2, 3, 99] }, 7);
    expect(r.cambiados).toEqual([1]);
    expect(r.solicitados).toBe(4);
    expect(r.omitidos.map((o) => [o.id, o.motivo])).toEqual([
      [99, "El producto no existe"],
      [2, "Ya estaba despublicado"],
      [3, "No estaba publicado (borrador)"]
    ]);
    expect(fichas[0]!.estado).toBe("archivado");
    expect(publicacionRepository.auditorias).toEqual([
      {
        usuarioId: 7, entidad: "producto", entidadId: 1, accion: "editar",
        datosAntes: { estado: "publicado" },
        datosDespues: { operacion: "despublicar_producto", estado: "archivado", motivo: "No corresponde al rubro" }
      }
    ]);
  });

  it("publicar exige los minimos (imagen principal, precio): los que no cumplen quedan omitidos", async () => {
    const fichas = [ficha(1, "archivado"), ficha(2, "archivado", { imagenes: [] }), ficha(3, "publicado")];
    const { uc, publicacionRepository } = caso(fichas);
    const r = await uc({ accion: "publicar", motivo: "Vuelve al catálogo", ids: [1, 2, 3] }, 7);
    expect(r.cambiados).toEqual([1]);
    expect(r.omitidos.find((o) => o.id === 2)?.motivo).toMatch(/imagen principal/);
    expect(r.omitidos.find((o) => o.id === 3)?.motivo).toBe("Ya estaba publicado");
    expect(publicacionRepository.auditorias[0]!.datosDespues).toMatchObject({ operacion: "publicar_producto", estado: "publicado" });
  });

  it("seleccion sin imagen: solo las publicadas sin imagen, marcadas como masivo", async () => {
    const fichas = [ficha(1, "publicado", { imagenes: [] }), ficha(2, "publicado", { imagenes: [] }), ficha(3, "publicado"), ficha(4, "archivado", { imagenes: [] })];
    const { uc, publicacionRepository } = caso(fichas);
    const r = await uc({ accion: "despublicar", motivo: "Sin foto", seleccion: { sinImagen: true } }, 1);
    expect(r.cambiados).toEqual([1, 2]);
    expect(r.solicitados).toBe(2);
    expect(r.omitidos).toEqual([]);
    expect(publicacionRepository.auditorias.every((a) => (a.datosDespues as { masivo?: boolean }).masivo)).toBe(true);
  });

  it("seleccion por categoria incluye sus subcategorias", async () => {
    const fichas = [ficha(1, "publicado", { categoriaId: 4 }), ficha(2, "publicado", { categoriaId: 40 }), ficha(3, "publicado", { categoriaId: 5 })];
    const { uc, publicacionRepository } = caso(fichas);
    const r = await uc({ accion: "despublicar", motivo: "No corresponde al rubro", seleccion: { categoriaId: 4 } }, 1);
    expect(r.cambiados).toEqual([1, 2]);
    expect(publicacionRepository.consultas[0]).toMatchObject({ estado: "publicado", categoriaIds: [4, 40] });
    expect(fichas[2]!.estado).toBe("publicado");
  });

  it("valida: motivo obligatorio, ids o seleccion (solo uno), categoria existente", async () => {
    const { uc } = caso([ficha(1, "publicado")]);
    await expect(uc({ accion: "despublicar", motivo: "", ids: [1] }, 1)).rejects.toThrow();
    await expect(uc({ accion: "despublicar", motivo: "Motivo", ids: [1], seleccion: { sinImagen: true } }, 1)).rejects.toThrow();
    await expect(uc({ accion: "despublicar", motivo: "Motivo" }, 1)).rejects.toThrow();
    await expect(uc({ accion: "despublicar", motivo: "Motivo", seleccion: {} }, 1)).rejects.toThrow();
    const e = await uc({ accion: "despublicar", motivo: "Motivo", seleccion: { categoriaId: 999 } }, 1).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorAplicacion);
    expect(e.code).toBe("CATEGORIA_NO_EXISTE");
  });

  it("si otra sesion cambio la ficha entre la lectura y la escritura, queda omitida", async () => {
    const fichas = [ficha(1, "publicado")];
    const { uc, publicacionRepository } = caso(fichas);
    publicacionRepository.cambiarEstado = async () => [];
    const r = await uc({ accion: "despublicar", motivo: "Motivo", ids: [1] }, 1);
    expect(r.cambiados).toEqual([]);
    expect(r.omitidos[0]!.motivo).toBe("Cambio de estado mientras tanto");
  });
});
