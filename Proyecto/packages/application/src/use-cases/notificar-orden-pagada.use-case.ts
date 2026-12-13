import type { DireccionEntregaInfo, EnvioConLineas, OrdenRepository, ProveedorRepository, ServicioCorreo, UsuarioRepository } from "@cotizapp/domain";
import { clp, type EnvioCorreo } from "./correo-bloques.js";
import { enviarConfirmacionCompra, enviarNuevaOrdenProveedor } from "./correos.js";

// KAN-156. Correos que dispara un pago aprobado: confirmacion de compra al
// comprador (con el folio) y aviso de nueva orden a cada proveedor con envio.
// Cada envio es independiente: si uno falla se registra y se sigue con el
// resto. Nunca lanza, porque el pago ya quedo confirmado.
//
// Diseno de los correos (2026-12-11): ademas del folio y el total, cada
// correo lleva el detalle que ya trae la orden (lineas, cajas, entrega y lo
// que recibe el proveedor: subtotal + despacho - comision, la misma cuenta de
// la liquidacion). Solo se lee: no cambia ninguna regla. Si el detalle no se
// puede armar, el correo sale igual sin el.

interface Deps {
  ordenRepository: OrdenRepository;
  usuarioRepository: UsuarioRepository;
  proveedorRepository: Pick<ProveedorRepository, "perfil">;
  servicioCorreo: ServicioCorreo;
  /** URL del panel del proveedor donde revisar la orden (opcional). */
  urlPanelProveedor?: string;
  /** Base de Mis pedidos del comprador (ej. https://.../pedidos); el enlace es <base>/<id>. Opcional. */
  urlPedidos?: string;
  log?: (mensaje: string, error?: unknown) => void;
}

function direccionTexto(d: DireccionEntregaInfo | null | undefined): string {
  if (!d) return "Despacho a la dirección de la orden";
  const calle = [d.calle, d.numero].filter(Boolean).join(" ");
  return `Despacho a ${[calle, d.complemento, d.comunaNombre, d.regionNombre].filter(Boolean).join(", ")}`;
}

/**
 * Envio de la orden en la forma que usan los bloques del correo. Las lineas
 * anuladas por el proveedor (2026-12-12) no se listan: el subtotal ya no las cuenta.
 */
export function envioCorreo(e: EnvioConLineas, direccion: DireccionEntregaInfo | null | undefined): EnvioCorreo {
  if (!Array.isArray(e.lineas) || typeof e.subtotal !== "number") throw new Error("Envio sin detalle");
  const punto = e.puntoRetiro;
  const entrega =
    e.modalidad === "retiro"
      ? punto
        ? `Retiro en ${punto.nombre} (${punto.direccion})${punto.horario ? `, ${punto.horario}` : ""}`
        : "Retiro en el punto del distribuidor"
      : direccionTexto(direccion);
  return {
    proveedor: e.proveedorNombre,
    modalidad: e.modalidad,
    entrega,
    plazoHoras: e.plazoHoras ?? null,
    lineas: (e.lineas ?? []).filter((l) => !l.anuladaEn).map((l) => ({
      producto: l.nombreProducto,
      formato: l.formato,
      cajas: l.cantidad,
      precioCaja: l.precioUnitario,
      total: l.totalLinea
    })),
    subtotal: e.subtotal,
    despacho: e.costoDespacho
  };
}

/** Arma el detalle sin lanzar: con datos incompletos, el correo sale sin el. */
function intentarDetalle<T>(armar: () => T): T | undefined {
  try {
    return armar();
  } catch {
    return undefined;
  }
}

export function notificarOrdenPagada(deps: Deps) {
  return async (ordenId: number): Promise<{ enviados: number; fallidos: number }> => {
    let enviados = 0;
    let fallidos = 0;
    const intentar = async (descripcion: string, envio: () => Promise<void>) => {
      try {
        await envio();
        enviados++;
      } catch (err) {
        fallidos++;
        deps.log?.(`No se pudo enviar el correo (${descripcion}) de la orden ${ordenId}`, err);
      }
    };

    const oc = await deps.ordenRepository.buscarPorId(ordenId, { tipo: "todas" });
    if (!oc) return { enviados, fallidos };
    const { orden } = oc;

    const comprador = await deps.usuarioRepository.buscarPorId(orden.usuarioId);
    if (comprador) {
      await intentar("confirmacion de compra", () =>
        enviarConfirmacionCompra(deps.servicioCorreo, {
          para: comprador.usuario.email,
          nombre: comprador.usuario.nombre,
          folio: orden.codigo,
          total: clp(orden.total),
          urlPedido: deps.urlPedidos ? `${deps.urlPedidos.replace(/\/$/, "")}/${orden.id}` : undefined,
          detalle: intentarDetalle(() => ({
            folio: orden.codigo,
            total: orden.total,
            envios: oc.envios.map((e) => envioCorreo(e, oc.direccionEntrega))
          }))
        })
      );
    }

    for (const envio of oc.envios) {
      const perfil = await deps.proveedorRepository.perfil(envio.proveedorId).catch(() => null);
      if (!perfil?.emailContacto) continue;
      await intentar(`aviso al proveedor ${envio.proveedorId}`, () =>
        enviarNuevaOrdenProveedor(deps.servicioCorreo, {
          para: perfil.emailContacto as string,
          nombreProveedor: perfil.nombreFantasia ?? perfil.razonSocial,
          folio: orden.codigo,
          urlOrden: deps.urlPanelProveedor,
          detalle: intentarDetalle(() => {
            const comision = envio.comisionMonto ?? 0;
            return {
              folio: orden.codigo,
              comprador: oc.organizacionNombre || oc.clienteNombre,
              envio: envioCorreo(envio, oc.direccionEntrega),
              comisionPct: envio.comisionPct ?? null,
              comision,
              neto: envio.subtotal + (envio.costoDespacho ?? 0) - comision
            };
          })
        })
      );
    }
    return { enviados, fallidos };
  };
}
