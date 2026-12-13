import {
  CorridaLiquidacion, EstadoLiquidacion, EstadoSolicitudAnticipo, Liquidacion, OrigenCorrida, TipoLiquidacion
} from "../../core/models/liquidaciones.models";

export const ETIQUETA_ESTADO: Record<EstadoLiquidacion, string> = { pendiente: "Pendiente", pagada: "Pagada" };

// ---- 2026-12-12: tipo de liquidacion y nominas de pago

export const ETIQUETA_TIPO: Record<TipoLiquidacion, string> = { semanal: "Semanal", anticipada: "Anticipada" };

export const ETIQUETA_ORIGEN: Record<OrigenCorrida, string> = {
  tarea: "Tarea programada",
  manual: "Manual",
  proveedor: "Proveedor"
};

/** Con un backend anterior no vienen tipo, comisionAnticipo ni corridaId: semanal, 0 y null. */
export function normalizarLiquidacion<T extends Liquidacion>(l: T): T {
  return { ...l, tipo: l.tipo ?? "semanal", comisionAnticipo: Number(l.comisionAnticipo ?? 0), corridaId: l.corridaId ?? null };
}

/** Estado del correo con el Excel de la nomina. */
export function estadoCorreoNomina(c: Pick<CorridaLiquidacion, "correoEnviadoA" | "correoError">): { texto: string; tono: "ok" | "error" | "neutro" } {
  if (c.correoError) return { texto: `Error al enviar: ${c.correoError}`, tono: "error" };
  if (c.correoEnviadoA) return { texto: `Enviado a ${c.correoEnviadoA}`, tono: "ok" };
  return { texto: "No enviado", tono: "neutro" };
}

/**
 * Nombre del archivo desde Content-Disposition (filename*=UTF-8''... o
 * filename="..."); si no viene o no se puede leer, nomina-pago-<id>.xlsx.
 */
export function nombreArchivoNomina(disposicion: string | null | undefined, id: number): string {
  const porDefecto = `nomina-pago-${id}.xlsx`;
  if (!disposicion) return porDefecto;
  const extendido = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(disposicion);
  if (extendido) {
    try {
      return decodeURIComponent(extendido[1]!.trim().replace(/^"|"$/g, "")) || porDefecto;
    } catch {
      // cae al filename simple
    }
  }
  const simple = /filename\s*=\s*"?([^";]+)"?/.exec(disposicion);
  const nombre = simple?.[1]?.trim();
  // Solo el nombre, sin rutas.
  return nombre ? nombre.split(/[\\/]/).pop() || porDefecto : porDefecto;
}

/** Baja un blob como archivo con su nombre. */
export function descargarArchivo(doc: Document, blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = doc.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const fmtCLP = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
export function clp(valor: number | null | undefined): string {
  return valor === null || valor === undefined || Number.isNaN(valor) ? "—" : fmtCLP.format(valor);
}

/** "2026-10-12" -> "12-10-2026" (sin pasar por Date: evita corrimientos de zona horaria). */
export function fechaCorta(ymd: string | null | undefined): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}/.test(ymd)) return "—";
  const [y, m, d] = ymd.slice(0, 10).split("-");
  return `${d}-${m}-${y}`;
}

export function hoyYmd(ahora: Date = new Date()): string {
  const m = String(ahora.getMonth() + 1).padStart(2, "0");
  const d = String(ahora.getDate()).padStart(2, "0");
  return `${ahora.getFullYear()}-${m}-${d}`;
}

function sumar(ymd: string, dias: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Semana anterior (lunes a domingo) respecto de `ahora`; sugerencia por defecto del formulario de generacion. */
export function semanaAnteriorYmd(ahora: Date = new Date()): { desde: string; hasta: string } {
  const hoy = hoyYmd(ahora);
  const dow = new Date(`${hoy}T00:00:00Z`).getUTCDay();
  const lunes = sumar(hoy, -((dow + 6) % 7));
  return { desde: sumar(lunes, -7), hasta: sumar(lunes, -1) };
}

/** Valida el rango del formulario de generacion; null si es valido. */
export function validarRango(desde: string, hasta: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde)) return "Indica la fecha de inicio.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hasta)) return "Indica la fecha de término.";
  if (hasta < desde) return "La fecha de término no puede ser anterior al inicio.";
  const dias = (new Date(`${hasta}T00:00:00Z`).getTime() - new Date(`${desde}T00:00:00Z`).getTime()) / 86_400_000;
  return dias > 30 ? "El rango no puede superar 31 días." : null;
}

export function validarFechaPago(fecha: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? null : "Elige la fecha de pago.";
}

export function mensajeErrorLiquidaciones(e: { status?: number; error?: { error?: { code?: string; message?: string } } }): string {
  const code = e?.error?.error?.code;
  if (code === "LIQUIDACION_YA_PAGADA") return "La liquidación ya estaba pagada. Se actualizó la información.";
  if (e?.status === 403) return "No tienes permiso para esta acción.";
  if (e?.status === 404) return "La liquidación no existe.";
  return e?.error?.error?.message ?? "No se pudo completar la operación. Intenta de nuevo.";
}

// ---- 2026-12-12 (contrato v2): solicitudes de deposito anticipado

export const ETIQUETA_ESTADO_SOLICITUD: Record<EstadoSolicitudAnticipo, string> = {
  pendiente: "Pendiente",
  aprobada: "Aprobada",
  rechazada: "Rechazada",
  cancelada: "Cancelada"
};

export const MOTIVO_MIN = 5;
export const MOTIVO_MAX = 300;

/** Motivo de rechazo: obligatorio, de 5 a 300 caracteres (sin contar espacios al borde). null si es valido. */
export function validarMotivoRechazo(motivo: string): string | null {
  const m = motivo.trim();
  if (!m) return "Escribe el motivo del rechazo: el proveedor lo recibe por correo.";
  if (m.length < MOTIVO_MIN) return `El motivo debe tener al menos ${MOTIVO_MIN} caracteres.`;
  if (m.length > MOTIVO_MAX) return `El motivo puede tener hasta ${MOTIVO_MAX} caracteres.`;
  return null;
}

const MOTIVO_ENVIO: Record<string, string> = {
  NO_ENCONTRADO: "ya no existe",
  NO_ENTREGADO: "no está entregado",
  YA_LIQUIDADO: "ya está liquidado",
  RESERVADO: "está en otra solicitud"
};

type ErrorHttp = { status?: number; error?: { error?: { code?: string; message?: string; detalle?: unknown } } };

/** Mensaje de un error de aprobar/rechazar/consultar una solicitud de anticipo. */
export function mensajeErrorSolicitud(e: ErrorHttp): string {
  const err = e?.error?.error;
  switch (err?.code) {
    case "SOLICITUD_NO_PENDIENTE":
      return "La solicitud ya se resolvió (o el proveedor la canceló). Actualizamos la información.";
    case "SOLICITUD_NO_ENCONTRADA":
      return "La solicitud no existe.";
    case "LIQUIDACION_EN_CURSO":
      return "En este momento se están generando las liquidaciones de la semana. Reintenta en unos minutos.";
    case "ENVIO_NO_ELEGIBLE": {
      const envios = ((err.detalle as { envios?: Array<{ envioId: number; motivo?: string }> } | undefined)?.envios ?? [])
        .map((x) => `#${x.envioId}${x.motivo && MOTIVO_ENVIO[x.motivo] ? ` (${MOTIVO_ENVIO[x.motivo]})` : ""}`);
      return `Algunos envíos ya no se pueden liquidar${envios.length ? `: ${envios.join(", ")}` : ""}. Rechaza la solicitud para liberar el resto.`;
    }
    case "VALIDACION":
      return err.message ?? "Revisa los datos.";
  }
  if (e?.status === 403) return "No tienes permiso para esta acción.";
  if (e?.status === 404) return "La solicitud no existe.";
  return err?.message ?? "No se pudo completar la operación. Intenta de nuevo.";
}
