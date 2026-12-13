import type { AdjuntoCorreo, BloqueCorreo, CorreoSaliente, ServicioCorreo } from "@cotizapp/domain";
import {
  bloqueBotonDocumentos,
  bloqueBotonLiquidaciones,
  bloqueBotonOrden,
  bloqueBotonPanel,
  bloqueBotonPedido,
  bloqueBotonRecuperacion,
  bloqueDatosAcceso,
  bloqueDetalleAnulacion,
  bloqueDetalleCompra,
  bloqueDetalleRevision,
  bloqueDetalleVenta,
  bloqueEstadoEnvio,
  bloqueResolucionAnticipo,
  clp,
  mensajeEstadoEnvio,
  TEXTO_ESTADO_ENVIO_CORREO,
  type AnulacionCorreo,
  type DetalleCompraCorreo,
  type DetalleVentaCorreo,
  type EstadoEnvioDetalleCorreo
} from "./correo-bloques.js";

// Correos transaccionales (espanol). Funciones puras: devuelven el
// CorreoSaliente; el envio lo hace ServicioCorreo.
//
// Cada correo lleva `plantilla`: la clave del evento, sus variables de texto y
// sus bloques (detalle de la compra, botones...). conPlantillasCorreo
// (plantillas-correo.use-cases.ts) arma con eso el correo con diseno: la
// plantilla activa de plantilla_correo o, si no hay, el contenido por defecto
// (CATALOGO_PLANTILLAS_CORREO en domain). El asunto y el texto de aca son el
// ultimo respaldo (si el render fallara) y no deben quitarse: reproducen el
// contenido por defecto, lo comprueba plantillas-correo.use-cases.test.ts.
const FIRMA = "\n\nEl equipo de Cotizapp";

/** Une los parrafos no vacios (un bloque vacio no deja lineas en blanco de mas). */
const parrafos = (...ps: string[]) => ps.filter((x) => x.trim()).join("\n\n");

export function plantillaInvitacionUsuario(d: { para: string; nombre: string; claveTemporal: string; urlPanel: string }): CorreoSaliente {
  const bloques = {
    datos_acceso: bloqueDatosAcceso({ email: d.para, claveTemporal: d.claveTemporal }),
    boton_panel: bloqueBotonPanel(d.urlPanel)
  };
  return {
    para: d.para,
    asunto: "Te invitaron al panel de Cotizapp",
    texto:
      parrafos(
        `Hola ${d.nombre},`,
        "Se creó una cuenta para ti en el panel de administración de Cotizapp. Estos son tus datos para el primer ingreso:",
        bloques.datos_acceso.texto,
        bloques.boton_panel.texto,
        "Por seguridad, no compartas esta clave y elimina este correo después de ingresar."
      ) + FIRMA,
    plantilla: {
      clave: "invitacion_usuario",
      variables: { nombre: d.nombre, email: d.para, clave_temporal: d.claveTemporal, url_panel: d.urlPanel },
      bloques
    }
  };
}

export function plantillaNuevaOrdenProveedor(d: {
  para: string;
  nombreProveedor: string;
  folio: string;
  urlOrden?: string;
  /** Detalle de lo que debe preparar (opcional: sin el, el bloque queda vacio). */
  detalle?: DetalleVentaCorreo;
}): CorreoSaliente {
  const bloques: Record<string, BloqueCorreo> = {
    detalle_orden: d.detalle ? bloqueDetalleVenta(d.detalle) : { html: "", texto: "" },
    boton_orden: bloqueBotonOrden(d.urlOrden)
  };
  const comprador = d.detalle?.comprador ?? "Un comprador";
  return {
    para: d.para,
    asunto: `Nueva orden ${d.folio}`,
    texto:
      parrafos(
        `Hola ${d.nombreProveedor},`,
        `${comprador} te compró a través de Cotizapp y el pago ya está aprobado. Esto es lo que debes preparar:`,
        bloques.detalle_orden!.texto,
        bloques.boton_orden!.texto,
        "Cuando despaches o dejes listo el retiro, márcalo en tu panel para que el comprador vea el avance. El monto se paga en la liquidación semanal."
      ) + FIRMA,
    plantilla: {
      clave: "nueva_orden_proveedor",
      variables: {
        nombre_proveedor: d.nombreProveedor,
        folio: d.folio,
        url_orden: d.urlOrden ?? "",
        comprador,
        entrega: d.detalle?.envio.entrega ?? "",
        monto_a_recibir: d.detalle ? clp(d.detalle.neto) : ""
      },
      bloques
    }
  };
}

export function plantillaConfirmacionCompra(d: {
  para: string;
  nombre: string;
  folio: string;
  total?: string;
  /** Enlace al detalle del pedido (Mis pedidos). */
  urlPedido?: string;
  /** Lo comprado a cada distribuidor (opcional: sin el, el bloque muestra solo folio y total). */
  detalle?: DetalleCompraCorreo;
}): CorreoSaliente {
  const detalle = d.detalle
    ? bloqueDetalleCompra(d.detalle)
    : { html: "", texto: [`Folio: ${d.folio}`, d.total ? `Total pagado: ${d.total}` : ""].filter(Boolean).join("\n") };
  const bloques = { detalle_compra: detalle, boton_pedido: bloqueBotonPedido(d.urlPedido) };
  return {
    para: d.para,
    asunto: `Confirmación de compra ${d.folio}`,
    texto:
      parrafos(
        `Hola ${d.nombre},`,
        `Recibimos el pago de tu pedido ${d.folio}. Cada distribuidor ya recibió su parte de la orden y comenzó a prepararla.`,
        bloques.detalle_compra.texto,
        bloques.boton_pedido.texto,
        "En Mis pedidos puedes seguir el estado de cada envío y calificar a cada distribuidor cuando te llegue."
      ) + FIRMA,
    plantilla: {
      clave: "confirmacion_compra",
      variables: { nombre: d.nombre, folio: d.folio, total: d.total ?? "", url_pedido: d.urlPedido ?? "" },
      bloques
    }
  };
}

export function plantillaRecuperacionContrasena(d: { para: string; nombre: string; urlRecuperacion: string; minutosVigencia?: number }): CorreoSaliente {
  const vigencia = `${d.minutosVigencia ?? 30} minutos`;
  const bloques = { boton_recuperacion: bloqueBotonRecuperacion(d.urlRecuperacion) };
  return {
    para: d.para,
    asunto: "Recupera tu contraseña de Cotizapp",
    texto:
      parrafos(
        `Hola ${d.nombre},`,
        "Recibimos una solicitud para cambiar la contraseña de tu cuenta en Cotizapp.",
        bloques.boton_recuperacion.texto,
        `El enlace sirve una sola vez y vence en ${vigencia}.`,
        "Si no lo solicitaste, ignora este mensaje: tu contraseña actual sigue funcionando."
      ) + FIRMA,
    plantilla: {
      clave: "recuperacion_clave",
      variables: { nombre: d.nombre, url_recuperacion: d.urlRecuperacion, vigencia },
      bloques
    }
  };
}

export function plantillaRevisionDocumento(d: {
  para: string;
  nombreProveedor: string;
  documento: string;
  aprobado: boolean;
  motivo: string | null;
  urlDocumentos?: string;
}): CorreoSaliente {
  const resultado = d.aprobado ? "aprobado" : "rechazado";
  const bloques = {
    detalle_revision: bloqueDetalleRevision({ aprobado: d.aprobado, motivo: d.motivo }),
    boton_documentos: bloqueBotonDocumentos(d.urlDocumentos)
  };
  return {
    para: d.para,
    asunto: `Tu ${d.documento}: ${resultado}`,
    texto:
      parrafos(
        `Hola ${d.nombreProveedor},`,
        `El equipo de Cotizapp revisó tu ${d.documento} y quedó ${resultado}.`,
        bloques.detalle_revision.texto,
        bloques.boton_documentos.texto,
        "En la pestaña Documentos de tu panel ves el estado de cada uno. Cuando los tres estén aprobados, aprobamos tu empresa."
      ) + FIRMA,
    plantilla: {
      clave: "revision_documento_proveedor",
      variables: {
        nombre_proveedor: d.nombreProveedor,
        documento: d.documento,
        resultado,
        motivo_rechazo: d.aprobado ? "" : (d.motivo ?? ""),
        url_documentos: d.urlDocumentos ?? ""
      },
      bloques
    }
  };
}

/** Cambio de estado de la parte de un distribuidor (2026-12-12). */
export function plantillaEstadoPedido(d: {
  para: string;
  nombre: string;
  folio: string;
  urlPedido?: string;
  detalle: EstadoEnvioDetalleCorreo;
}): CorreoSaliente {
  const proveedor = d.detalle.envio.proveedor;
  const estado = TEXTO_ESTADO_ENVIO_CORREO[d.detalle.estado];
  const mensaje = mensajeEstadoEnvio(d.detalle.estado, d.detalle.envio.modalidad);
  const bloques = { estado_envio: bloqueEstadoEnvio(d.detalle), boton_pedido: bloqueBotonPedido(d.urlPedido) };
  return {
    para: d.para,
    asunto: `Tu pedido ${d.folio}: ${estado}`,
    texto:
      parrafos(
        `Hola ${d.nombre},`,
        `${proveedor} actualizó su parte de tu pedido ${d.folio}: ahora está ${estado}.`,
        mensaje,
        bloques.estado_envio.texto,
        bloques.boton_pedido.texto,
        "Si compraste a varios distribuidores, cada uno avanza por separado y te avisamos de cada cambio."
      ) + FIRMA,
    plantilla: {
      clave: "estado_pedido",
      variables: { nombre: d.nombre, folio: d.folio, proveedor, estado, mensaje_estado: mensaje, url_pedido: d.urlPedido ?? "" },
      bloques
    }
  };
}

/** Productos anulados por un distribuidor, con el monto que se devuelve (2026-12-12). */
export function plantillaProductosAnulados(d: {
  para: string;
  nombre: string;
  folio: string;
  /** "sin stock", "otro: se vencio el lote"... */
  motivo: string;
  urlPedido?: string;
  detalle: AnulacionCorreo;
}): CorreoSaliente {
  const monto = clp(d.detalle.total);
  const bloques = { detalle_anulacion: bloqueDetalleAnulacion(d.detalle), boton_pedido: bloqueBotonPedido(d.urlPedido) };
  return {
    para: d.para,
    asunto: `Cambios en tu pedido ${d.folio}`,
    texto:
      parrafos(
        `Hola ${d.nombre},`,
        `${d.detalle.proveedor} no podrá entregar algunos productos de tu pedido ${d.folio}. Motivo: ${d.motivo}.`,
        bloques.detalle_anulacion.texto,
        `Te devolvemos ${monto} al mismo medio con que pagaste. Según tu banco, puede tardar algunos días hábiles en verse.`,
        bloques.boton_pedido.texto
      ) + FIRMA,
    plantilla: {
      clave: "productos_anulados",
      variables: {
        nombre: d.nombre,
        folio: d.folio,
        proveedor: d.detalle.proveedor,
        motivo_anulacion: d.motivo,
        monto_reembolso: monto,
        url_pedido: d.urlPedido ?? ""
      },
      bloques
    }
  };
}

/** Nomina de pago de una corrida de liquidaciones, con el Excel adjunto (2026-12-12). */
export function plantillaNominaLiquidaciones(d: {
  para: string;
  corrida: number;
  tipo: "semanal" | "anticipada";
  periodo: string;
  cantidad: number;
  total: number;
  aviso: string;
  adjunto: AdjuntoCorreo;
  /** Liquidaciones en el admin-site. */
  urlLiquidaciones?: string;
}): CorreoSaliente {
  const bloques = { boton_liquidaciones: bloqueBotonLiquidaciones(d.urlLiquidaciones) };
  const variables = {
    corrida: String(d.corrida),
    tipo: d.tipo,
    periodo: d.periodo,
    cantidad: d.cantidad.toLocaleString("es-CL"),
    total: clp(d.total),
    aviso: d.aviso,
    url_liquidaciones: d.urlLiquidaciones ?? ""
  };
  return {
    para: d.para,
    asunto: `Nómina de pago ${variables.tipo} #${variables.corrida} · ${variables.periodo}`,
    texto:
      parrafos(
        `Nómina de pago ${variables.tipo} #${variables.corrida}`,
        `Se generaron ${variables.cantidad} liquidaciones del periodo ${variables.periodo} por un total de ${variables.total}. El Excel de la nómina va adjunto, con una fila por proveedor para cargar en el banco.`,
        d.aviso,
        bloques.boton_liquidaciones.texto,
        "Cuando el banco confirme los depósitos, marca cada liquidación como pagada en el panel de administración (Liquidaciones)."
      ) + FIRMA,
    adjuntos: [d.adjunto],
    plantilla: { clave: "nomina_liquidaciones", variables, bloques }
  };
}

/** Aviso a los admins que aprueban: llego una solicitud de deposito anticipado (2026-12-12). */
export function plantillaSolicitudAnticipoAdmin(d: {
  para: string;
  solicitud: number;
  proveedor: string;
  cantidad: number;
  bruto: number;
  comisionAnticipo: number;
  neto: number;
  urlLiquidaciones?: string;
}): CorreoSaliente {
  const bloques = { boton_liquidaciones: bloqueBotonLiquidaciones(d.urlLiquidaciones) };
  const variables = {
    solicitud: String(d.solicitud),
    proveedor: d.proveedor,
    cantidad: d.cantidad.toLocaleString("es-CL"),
    bruto: clp(d.bruto),
    comision_anticipo: clp(d.comisionAnticipo),
    neto: clp(d.neto),
    url_liquidaciones: d.urlLiquidaciones ?? ""
  };
  return {
    para: d.para,
    asunto: `Solicitud de depósito anticipado #${variables.solicitud} de ${variables.proveedor}`,
    texto:
      parrafos(
        `Solicitud de depósito anticipado #${variables.solicitud}`,
        `${variables.proveedor} pide adelantar ${variables.cantidad} entregas por un bruto de ${variables.bruto}. Con la comisión de anticipo de ${variables.comision_anticipo}, recibiría ${variables.neto}.`,
        bloques.boton_liquidaciones.texto,
        "Apruébala o recházala en el panel de administración (Liquidaciones, Solicitudes de anticipo). Mientras esté pendiente, esas entregas no entran en la liquidación del martes."
      ) + FIRMA,
    plantilla: { clave: "solicitud_anticipo_admin", variables, bloques }
  };
}

/** Al proveedor: su solicitud de deposito anticipado se aprobo o se rechazo (2026-12-12). */
export function plantillaAnticipoResuelto(d: {
  para: string;
  nombreProveedor: string;
  aprobado: boolean;
  motivo: string | null;
  cantidad: number;
  neto: number;
  urlLiquidaciones?: string;
}): CorreoSaliente {
  const resultado = d.aprobado ? "aprobado" : "rechazado";
  const bloques = {
    detalle_resolucion: bloqueResolucionAnticipo({ aprobado: d.aprobado, motivo: d.motivo, neto: d.neto }),
    boton_liquidaciones: bloqueBotonLiquidaciones(d.urlLiquidaciones)
  };
  const variables = {
    nombre_proveedor: d.nombreProveedor,
    resultado,
    cantidad: d.cantidad.toLocaleString("es-CL"),
    neto: clp(d.neto),
    motivo_rechazo: d.aprobado ? "" : (d.motivo ?? ""),
    url_liquidaciones: d.urlLiquidaciones ?? ""
  };
  return {
    para: d.para,
    asunto: `Tu depósito anticipado: ${resultado}`,
    texto:
      parrafos(
        `Hola ${d.nombreProveedor},`,
        `Revisamos tu solicitud de depósito anticipado por ${variables.cantidad} entregas (recibirías ${variables.neto}) y quedó ${resultado}.`,
        bloques.detalle_resolucion.texto,
        bloques.boton_liquidaciones.texto
      ) + FIRMA,
    plantilla: { clave: "anticipo_resuelto", variables, bloques }
  };
}

export const enviarNuevaOrdenProveedor = (c: ServicioCorreo, d: Parameters<typeof plantillaNuevaOrdenProveedor>[0]) =>
  c.enviar(plantillaNuevaOrdenProveedor(d));
export const enviarConfirmacionCompra = (c: ServicioCorreo, d: Parameters<typeof plantillaConfirmacionCompra>[0]) =>
  c.enviar(plantillaConfirmacionCompra(d));
export const enviarEstadoPedido = (c: ServicioCorreo, d: Parameters<typeof plantillaEstadoPedido>[0]) => c.enviar(plantillaEstadoPedido(d));
export const enviarProductosAnulados = (c: ServicioCorreo, d: Parameters<typeof plantillaProductosAnulados>[0]) =>
  c.enviar(plantillaProductosAnulados(d));
export const enviarRecuperacionContrasena = (c: ServicioCorreo, d: Parameters<typeof plantillaRecuperacionContrasena>[0]) =>
  c.enviar(plantillaRecuperacionContrasena(d));

// Sin disparador desde que el 2FA del admin paso a TOTP con app autenticadora:
// no tiene plantilla editable. Se conserva por si vuelve el codigo por correo.
export function plantillaCodigoVerificacion(d: { para: string; nombre: string; codigo: string; minutosValidez: number }): CorreoSaliente {
  return {
    para: d.para,
    asunto: "Tu codigo de verificacion de Cotizapp",
    texto:
      `Hola ${d.nombre},\n\nTu codigo de verificacion es: ${d.codigo}\n\n` +
      `Vence en ${d.minutosValidez} minutos. Si no intentaste ingresar, ignora este mensaje y cambia tu clave.${FIRMA}`
  };
}
