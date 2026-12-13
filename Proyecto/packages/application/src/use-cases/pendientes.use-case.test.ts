import { describe, expect, it } from "vitest";
import type { ModuloPendiente, UsuarioRepository } from "@cotizapp/domain";
import { HORAS_ATRASO_DESPACHO, resumenPendientes } from "./pendientes.use-case.js";

const usuarios = (tipo: string, permisos: Record<string, string>, estado = "activo") =>
  ({
    buscarPorId: async (id: number) => ({ usuario: { id, estado }, rol: { permisos }, organizacion: { id: 1, tipo, estado: "activa" } })
  }) as unknown as UsuarioRepository;

function repo() {
  const llamadas: ModuloPendiente[][] = [];
  return {
    llamadas,
    contar: async (modulos: ModuloPendiente[], o: { horasAtraso: number }) => {
      llamadas.push(modulos);
      expect(o.horasAtraso).toBe(HORAS_ATRASO_DESPACHO);
      return Object.fromEntries(modulos.map((m, i) => [m, i + 1]));
    }
  };
}

describe("resumenPendientes", () => {
  it("cuenta solo los modulos que el usuario puede ver", async () => {
    const r = repo();
    const res = await resumenPendientes({
      usuarioRepository: usuarios("interna", { ver_todas_ordenes: "total", emitir_reembolso: "parcial", aprobar_proveedor: "ninguno" }),
      pendientesRepository: r
    })(1);
    expect(r.llamadas[0]).toEqual(["ordenes", "reembolsos"]);
    expect(res).toEqual({ ordenes: 1, reembolsos: 2 });
  });

  it("admin general: los cinco contadores", async () => {
    const r = repo();
    const todos = { aprobar_proveedor: "total", ver_todas_ordenes: "total", emitir_reembolso: "total", liquidar_proveedor: "total" };
    const res = await resumenPendientes({ usuarioRepository: usuarios("interna", todos), pendientesRepository: r })(1);
    expect(Object.keys(res).sort()).toEqual(["anticipos", "liquidaciones", "moderacion", "ordenes", "proveedores", "reembolsos"]);
  });

  it("sin permisos de esos modulos no consulta nada", async () => {
    const r = repo();
    expect(await resumenPendientes({ usuarioRepository: usuarios("interna", { crear_producto: "total" }), pendientesRepository: r })(1)).toEqual({});
    expect(r.llamadas).toEqual([]);
  });

  it("comprador o proveedor: 403; suspendido: 401", async () => {
    const r = repo();
    await expect(
      resumenPendientes({ usuarioRepository: usuarios("cliente", { ver_todas_ordenes: "total" }), pendientesRepository: r })(1)
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      resumenPendientes({ usuarioRepository: usuarios("interna", { ver_todas_ordenes: "total" }, "suspendido"), pendientesRepository: r })(1)
    ).rejects.toMatchObject({ statusCode: 401 });
  });
});
