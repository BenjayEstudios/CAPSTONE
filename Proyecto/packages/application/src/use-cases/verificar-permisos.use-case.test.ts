import { describe, expect, it } from "vitest";
import type { PermisosRol, UsuarioConContexto, UsuarioRepository } from "@cotizapp/domain";
import { verificarPermisos, verificarSesion } from "./verificar-permisos.use-case.js";

function repo(
  permisos: PermisosRol,
  estado: "activo" | "suspendido" = "activo",
  organizacion: UsuarioConContexto["organizacion"] = { id: 1, tipo: "interna", estado: "activa" }
): UsuarioRepository {
  const ctx: UsuarioConContexto = {
    usuario: {
      id: 5, organizacionId: 1, rolId: 2, nombre: "U", email: "u@test.cl", rut: null, telefono: null,
      hashClave: "x", mfaEstado: "inactivo", ultimoAcceso: null, estado
    },
    rol: {
      id: 2, codigo: "editor_catalogo", nombre: "E", descripcion: null, esSistema: true, permisos,
      permisosActualizadoPor: null, permisosActualizadoEn: null
    },
    organizacion
  };
  return {
    buscarPorEmail: async () => ctx,
    buscarPorId: async (id) => (id === 5 ? ctx : null),
    registrarUltimoAcceso: async () => {}
  };
}

const v = (r: UsuarioRepository) => verificarPermisos({ usuarioRepository: r });

describe("verificarPermisos", () => {
  it("permite total y parcial por defecto", async () => {
    await expect(v(repo({ crear_producto: "total" }))(5, [{ codigo: "crear_producto" }])).resolves.toBeDefined();
    await expect(v(repo({ crear_producto: "parcial" }))(5, [{ codigo: "crear_producto" }])).resolves.toBeDefined();
  });
  it("ninguno o ausente -> 403", async () => {
    await expect(v(repo({ crear_producto: "ninguno" }))(5, [{ codigo: "crear_producto" }])).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });
    await expect(v(repo({}))(5, [{ codigo: "crear_producto" }])).rejects.toMatchObject({ statusCode: 403 });
  });
  it("minimo total rechaza parcial", async () => {
    await expect(v(repo({ cargar_imagenes: "parcial" }))(5, [{ codigo: "cargar_imagenes", minimo: "total" }])).rejects.toMatchObject({ statusCode: 403 });
  });
  it("basta uno de varios requisitos", async () => {
    await expect(
      v(repo({ cargar_imagenes: "total" }))(5, [{ codigo: "crear_producto" }, { codigo: "cargar_imagenes" }])
    ).resolves.toBeDefined();
  });
  it("usuario inexistente o suspendido -> 401", async () => {
    await expect(v(repo({ crear_producto: "total" }))(99, [{ codigo: "crear_producto" }])).rejects.toMatchObject({ statusCode: 401 });
    await expect(v(repo({ crear_producto: "total" }, "suspendido"))(5, [{ codigo: "crear_producto" }])).rejects.toMatchObject({ statusCode: 401 });
    await expect(v(repo({}))(Number.NaN, [])).rejects.toMatchObject({ statusCode: 401 });
  });

  describe("organizacion del proveedor (KAN-259)", () => {
    const PROV = { publicar_precio_stock: "total", ver_ordenes_propias: "total" } as const;
    const enRevision = { id: 3, tipo: "proveedor", estado: "en_revision" } as const;
    it("en revision: 403 PROVEEDOR_EN_REVISION por defecto, aunque tenga el permiso", async () => {
      await expect(v(repo(PROV, "activo", enRevision))(5, [{ codigo: "publicar_precio_stock" }]))
        .rejects.toMatchObject({ statusCode: 403, code: "PROVEEDOR_EN_REVISION" });
      await expect(verificarSesion({ usuarioRepository: repo(PROV, "activo", enRevision) })(5))
        .rejects.toMatchObject({ statusCode: 403, code: "PROVEEDOR_EN_REVISION" });
    });
    it("en revision: pasa solo si la ruta lo permite, y sigue exigiendo el permiso", async () => {
      await expect(
        v(repo(PROV, "activo", enRevision))(5, [{ codigo: "publicar_precio_stock" }], { permiteProveedorEnRevision: true })
      ).resolves.toBeDefined();
      await expect(
        v(repo(PROV, "activo", enRevision))(5, [{ codigo: "aprobar_proveedor" }], { permiteProveedorEnRevision: true })
      ).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });
    });
    it("suspendido: 403 PROVEEDOR_SUSPENDIDO aunque la ruta permita en revision", async () => {
      const suspendida = { id: 3, tipo: "proveedor", estado: "suspendida" } as const;
      await expect(
        v(repo(PROV, "activo", suspendida))(5, [{ codigo: "publicar_precio_stock" }], { permiteProveedorEnRevision: true })
      ).rejects.toMatchObject({ statusCode: 403, code: "PROVEEDOR_SUSPENDIDO" });
    });
    it("proveedor activo y comprador: sin cambios", async () => {
      await expect(v(repo(PROV, "activo", { id: 3, tipo: "proveedor", estado: "activa" }))(5, [{ codigo: "publicar_precio_stock" }])).resolves.toBeDefined();
      await expect(v(repo({ ver_ordenes_propias: "total" }, "activo", { id: 4, tipo: "cliente", estado: "activa" }))(5, [{ codigo: "ver_ordenes_propias" }])).resolves.toBeDefined();
    });
  });
});
