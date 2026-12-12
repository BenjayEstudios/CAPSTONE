import { computed, inject, Injectable, signal } from "@angular/core";
import { DocumentoExigido, PanelProveedorService, ResumenDocumentos, RevisionDocumento } from "../../core/proveedor/panel-proveedor.service";

/** Revision de un documento: el campo `revision` o, con un backend anterior, la de su version actual. */
export function revisionDe(d: Pick<DocumentoExigido, "revision" | "actual">): RevisionDocumento {
  return d.revision ?? d.actual?.revisionEstado ?? "sin_subir";
}

/**
 * Estado de revision de un documento como lo ve el proveedor (2026-12-12):
 * aprobado (check verde), rechazado (motivo + "Volver a subir"), en revision
 * o sin subir. Sale del campo `revision` de GET /proveedor/documentos.
 */
export function estadoRevision(r: RevisionDocumento): { texto: string; tono: "ok" | "aviso" | "alerta" | "neutro"; icono: string } {
  switch (r) {
    case "aprobado":
      return { texto: "Aprobado", tono: "ok", icono: "✓" };
    case "rechazado":
      return { texto: "Rechazado", tono: "alerta", icono: "!" };
    case "pendiente":
      return { texto: "En revisión", tono: "aviso", icono: "…" };
    default:
      return { texto: "Sin subir", tono: "neutro", icono: "+" };
  }
}

/** El resumen que manda el backend o, si no viene, calculado desde los documentos. */
export function resumenDocumentos(items: DocumentoExigido[], resumen?: ResumenDocumentos | null): ResumenDocumentos {
  if (resumen) return resumen;
  const cuenta = (r: RevisionDocumento) => items.filter((d) => revisionDe(d) === r).length;
  const aprobados = cuenta("aprobado");
  return { aprobados, pendientes: cuenta("pendiente"), rechazados: cuenta("rechazado"), sinSubir: cuenta("sin_subir"), completo: items.length > 0 && aprobados === items.length };
}

// Documentos del proveedor compartidos entre la pestaña Documentos y el
// banner "Cuenta en revision" del marco del panel (2026-12-12), para que el
// progreso "X de 3 documentos aprobados" sea el mismo en los dos sin pedir la
// lista dos veces: una carga en curso se reutiliza.
@Injectable({ providedIn: "root" })
export class DocumentosProveedorState {
  private readonly panel = inject(PanelProveedorService);
  private enCurso: Promise<DocumentoExigido[]> | null = null;

  readonly items = signal<DocumentoExigido[] | null>(null);
  private readonly resumenApi = signal<ResumenDocumentos | null>(null);
  readonly resumen = computed(() => {
    const items = this.items();
    return items ? resumenDocumentos(items, this.resumenApi()) : null;
  });
  /** Hay alguno esperando la revision del equipo de Cotizapp. */
  readonly hayPendientes = computed(() => (this.items() ?? []).some((d) => revisionDe(d) === "pendiente"));

  /** GET /proveedor/documentos. Si ya hay una carga en curso, espera esa. */
  cargar(): Promise<DocumentoExigido[]> {
    if (this.enCurso) return this.enCurso;
    this.enCurso = this.panel
      .documentos()
      .then((r) => {
        this.items.set(r.items);
        this.resumenApi.set(r.resumen ?? null);
        return r.items;
      })
      .finally(() => (this.enCurso = null));
    return this.enCurso;
  }

  limpiar(): void {
    this.items.set(null);
    this.resumenApi.set(null);
  }
}
