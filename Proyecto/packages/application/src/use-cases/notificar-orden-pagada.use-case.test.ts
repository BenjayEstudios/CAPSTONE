import { describe, expect, it } from "vitest";
import type { CorreoSaliente, OrdenRepository, ProveedorRepository, ServicioCorreo, UsuarioRepository } from "@cotizapp/domain";
import { notificarOrdenPagada } from "./notificar-orden-pagada.use-case.js";

function setup(opts: { correoFalla?: (c: CorreoSaliente) => boolean; emailProveedor?: Record<number, string | null> } = {}) {
  const enviados: CorreoSaliente[] = [];
  const servicioCorreo: ServicioCorreo = {
    async enviar(c) {
      if (opts.correoFalla?.(c)) throw new Error("smtp caido");
      enviados.push(c);
    }
  };
  const ordenRepository = {
    async buscarPorId(id: number) {
      if (id !== 12) return null;
      return {
        orden: { id: 12, codigo: "CM-90012", usuarioId: 8, total: 80150 },
        envios: [{ proveedorId: 1 }, { proveedorId: 2 }, { proveedorId: 3 }]
      };
    }
  } as unknown as OrdenRepository;
  const usuarioRepository = {
    async buscarPorId() {
      return { usuario: { email: "cliente@x.cl", nombre: "Ana" } };
    }
  } as unknown as UsuarioRepository;
  const emails = opts.emailProveedor ?? { 1: "p1@x.cl", 2: "p2@x.cl", 3: null };
  const proveedorRepository = {
    async perfil(id: number) {
      return { id, razonSocial: `Prov ${id} SpA`, nombreFantasia: id === 1 ? "Fantasia 1" : null, emailContacto: emails[id] ?? null };
    }
  } as unknown as Pick<ProveedorRepository, "perfil">;
  const logs: string[] = [];
  const caso = notificarOrdenPagada({ ordenRepository, usuarioRepository, proveedorRepository, servicioCorreo, log: (m) => logs.push(m) });
  return { caso, enviados, logs };
}

describe("notificarOrdenPagada", () => {
  it("confirma al comprador con el folio y avisa a cada proveedor con email", async () => {
    const { caso, enviados } = setup();
    expect(await caso(12)).toEqual({ enviados: 3, fallidos: 0 });
    expect(enviados[0]).toMatchObject({ para: "cliente@x.cl", asunto: "Confirmación de compra CM-90012" });
    expect(enviados[0]?.texto).toContain("CM-90012");
    expect(enviados.slice(1).map((c) => c.para)).toEqual(["p1@x.cl", "p2@x.cl"]);
    expect(enviados[1]?.texto).toContain("Fantasia 1");
    expect(enviados[2]?.texto).toContain("Prov 2 SpA");
  });

  it("un correo que falla no corta los demas ni lanza", async () => {
    const { caso, enviados, logs } = setup({ correoFalla: (c) => c.para === "cliente@x.cl" });
    expect(await caso(12)).toEqual({ enviados: 2, fallidos: 1 });
    expect(enviados.map((c) => c.para)).toEqual(["p1@x.cl", "p2@x.cl"]);
    expect(logs).toHaveLength(1);
  });

  it("una orden inexistente no envia nada", async () => {
    const { caso, enviados } = setup();
    expect(await caso(99)).toEqual({ enviados: 0, fallidos: 0 });
    expect(enviados).toHaveLength(0);
  });
});

describe("notificarOrdenPagada: detalle de los correos", () => {
  it("lleva lineas, entrega, enlace al pedido y lo que recibe cada proveedor (subtotal + despacho - comision)", async () => {
    const enviados: CorreoSaliente[] = [];
    const linea = (nombreProducto: string, cantidad: number, precioUnitario: number) => ({
      nombreProducto,
      formato: "Caja 12 u",
      cantidad,
      precioUnitario,
      totalLinea: cantidad * precioUnitario
    });
    const ordenRepository = {
      async buscarPorId() {
        return {
          orden: { id: 77, codigo: "CM-77", usuarioId: 8, total: 31000 },
          organizacionNombre: "El Fogon",
          clienteNombre: "Ana",
          direccionEntrega: { calle: "Av. Siempre Viva", numero: "742", complemento: null, referencia: null, comunaNombre: "Providencia", regionNombre: "RM" },
          envios: [
            {
              proveedorId: 1,
              proveedorNombre: "Los Andes",
              modalidad: "despacho",
              plazoHoras: 48,
              costoDespacho: 3000,
              subtotal: 20000,
              comisionPct: "5.00",
              comisionMonto: 1000,
              lineas: [linea("Arroz", 2, 10000)]
            },
            {
              proveedorId: 2,
              proveedorNombre: "Lacteos",
              modalidad: "retiro",
              plazoHoras: null,
              costoDespacho: null,
              subtotal: 8000,
              comisionPct: "0.00",
              comisionMonto: 0,
              puntoRetiro: { id: 1, nombre: "Bodega", direccion: "San Diego 850", horario: "9 a 18" },
              lineas: [linea("Leche", 1, 8000)]
            }
          ]
        };
      }
    } as unknown as OrdenRepository;
    const usuarioRepository = { buscarPorId: async () => ({ usuario: { email: "ana@x.cl", nombre: "Ana" } }) } as unknown as UsuarioRepository;
    const proveedorRepository = {
      perfil: async (id: number) => ({ id, razonSocial: `P${id}`, nombreFantasia: null, emailContacto: `p${id}@x.cl` })
    } as unknown as Pick<ProveedorRepository, "perfil">;
    const servicioCorreo: ServicioCorreo = { enviar: async (c) => void enviados.push(c) };
    await notificarOrdenPagada({ ordenRepository, usuarioRepository, proveedorRepository, servicioCorreo, urlPedidos: "https://t.cl/pedidos/" })(77);

    const [compra, venta1, venta2] = enviados;
    expect(compra!.plantilla!.variables.url_pedido).toBe("https://t.cl/pedidos/77");
    expect(compra!.texto).toContain("Total pagado: $31.000");
    expect(compra!.texto).toContain("Despacho a Av. Siempre Viva 742, Providencia, RM");
    expect(compra!.texto).toContain("Retiro en Bodega (San Diego 850), 9 a 18");
    expect(compra!.texto).toContain("- Arroz (Caja 12 u): 2 cajas × $10.000 = $20.000");
    expect(venta1!.plantilla!.variables).toMatchObject({ comprador: "El Fogon", monto_a_recibir: "$22.000" });
    expect(venta1!.texto).toContain("Recibes: $22.000");
    expect(venta2!.plantilla!.variables.monto_a_recibir).toBe("$8.000");
    expect(venta2!.texto).not.toContain("Arroz");
  });
});
