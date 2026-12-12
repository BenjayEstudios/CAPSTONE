import { DOCUMENT } from "@angular/common";
import { HttpErrorResponse } from "@angular/common/http";
import { Component, computed, DestroyRef, inject, NgZone, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { codigoDeErrorBlob } from "../../core/api/error-blob";
import { RELOJ } from "../../core/reloj";
import { fechaChile } from "../../shared/hora-chile";
import { DocumentoExigido, PanelProveedorService, TipoDocumento } from "../../core/proveedor/panel-proveedor.service";
import { SessionState } from "../../core/state/session.state";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { DocumentosProveedorState, estadoRevision, revisionDe } from "./documentos.state";

export { estadoRevision } from "./documentos.state";

const FECHA = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const TAMANO_MAXIMO = 5 * 1024 * 1024;
/** Mientras haya documentos en revision, la lista se refresca sola cada 30 s. */
export const REFRESCO_DOCUMENTOS_MS = 30_000;

/** Etiqueta y tono de la vigencia: "Al día", "Vence en 18 días", "Vencido", "Falta". */
export function textoVigencia(d: Pick<DocumentoExigido, "estado" | "actual">): { texto: string; tono: "ok" | "aviso" | "alerta" } {
  switch (d.estado) {
    case "falta":
      return { texto: "Falta", tono: "alerta" };
    case "vencido":
      return { texto: "Vencido", tono: "alerta" };
    case "por_vencer": {
      const n = d.actual?.diasParaVencer ?? 0;
      return { texto: n === 0 ? "Vence hoy" : `Vence en ${n} ${n === 1 ? "día" : "días"}`, tono: "aviso" };
    }
    default:
      return { texto: "Al día", tono: "ok" };
  }
}

/** Texto del boton que abre la subida, segun como va el documento. */
export function textoBotonSubir(d: Pick<DocumentoExigido, "revision" | "actual" | "estado">): string {
  const r = revisionDe(d);
  if (r === "sin_subir") return "Subir documento";
  if (r === "rechazado") return "Volver a subir";
  if (r === "pendiente") return "Reemplazar archivo";
  return "Subir nueva versión";
}

/** KAN-259: por que no se pudo abrir el archivo (GET /proveedor/documentos/:id/archivo). */
export function textoErrorArchivo(code: string | undefined): string {
  if (code === "ARCHIVO_NO_DISPONIBLE") return "Este documento no tiene un archivo guardado (es un dato de ejemplo). Sube una nueva versión para reemplazarlo.";
  if (code === "DOCUMENTO_NO_ENCONTRADO") return "No encontramos este documento. Recarga la página e inténtalo otra vez.";
  return "No pudimos abrir el archivo. Inténtalo de nuevo.";
}

const ERRORES: Record<string, string> = {
  VENCIMIENTO_REQUERIDO: "Indica la fecha de vencimiento del documento.",
  DOCUMENTO_VENCIDO: "La fecha de vencimiento ya pasó: sube un documento vigente.",
  FORMATO_NO_SOPORTADO: "Solo se aceptan archivos PDF, JPG o PNG.",
  ARCHIVO_MUY_GRANDE: "El archivo supera los 5 MB.",
  ARCHIVO_VACIO: "El archivo está vacío."
};

interface Subida { archivo: File | null; venceEn: string }

// /proveedor/documentos (KAN-110): inicio de actividades, resolucion
// sanitaria y certificado de vigencia (2026-12-12: el inicio de actividades
// reemplaza a la carpeta tributaria). Cada documento dice que es, donde se
// obtiene y como va su revision (aprobado, rechazado con el motivo, en
// revision o sin subir), con su vigencia (por vencer: 45 dias o menos). Subir
// uno nuevo lo deja pendiente. Mientras haya alguno pendiente la lista se
// refresca sola cada 30 s y al volver a la pestaña del navegador, para que el
// proveedor vea la revision del admin sin recargar.
@Component({
  selector: "app-documentos-proveedor",
  standalone: true,
  imports: [CargandoComponent, FormsModule],
  templateUrl: "./documentos.component.html",
  styleUrl: "./documentos.component.css"
})
export class DocumentosProveedorComponent {
  private readonly panel = inject(PanelProveedorService);
  private readonly docs = inject(DocumentosProveedorState);
  private readonly hoy = inject(RELOJ);
  private readonly document = inject(DOCUMENT);
  private readonly zona = inject(NgZone);
  /** Con la empresa en revision el banner del marco ya muestra el progreso. */
  readonly enRevision = inject(SessionState).enRevision;

  readonly documentos = computed(() => this.docs.items() ?? []);
  readonly resumen = this.docs.resumen;
  readonly estado = signal<"cargando" | "ok" | "error">("cargando");
  readonly subiendo = signal<TipoDocumento | null>(null);
  readonly abierto = signal<TipoDocumento | null>(null);
  readonly error = signal<{ tipo: TipoDocumento; texto: string } | null>(null);
  readonly aviso = signal<string | null>(null);
  /** KAN-259: documento cuyo archivo se esta abriendo y el error al abrirlo. */
  readonly viendo = signal<number | null>(null);
  readonly errorVer = signal<{ tipo: TipoDocumento; texto: string } | null>(null);
  readonly subidas: Record<TipoDocumento, Subida> = {
    inicio_actividades: { archivo: null, venceEn: "" },
    resolucion_sanitaria: { archivo: null, venceEn: "" },
    vigencia: { archivo: null, venceEn: "" }
  };
  private intervalo: ReturnType<typeof setInterval> | null = null;

  readonly vigencia = textoVigencia;
  readonly revisionDe = revisionDe;
  readonly estadoRev = (d: DocumentoExigido) => estadoRevision(revisionDe(d));
  readonly botonSubir = textoBotonSubir;
  readonly fecha = (iso: string) => FECHA.format(new Date(`${iso}T00:00:00Z`));
  readonly minimo = () => fechaChile(this.hoy());

  constructor() {
    void this.cargar();
    // Al volver a la pestaña del navegador (o a la ventana) refresca si hay pendientes.
    const alVolver = () => {
      if (this.document.visibilityState !== "hidden" && this.docs.hayPendientes()) void this.refrescar();
    };
    const ventana = this.document.defaultView;
    this.document.addEventListener("visibilitychange", alVolver);
    ventana?.addEventListener("focus", alVolver);
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener("visibilitychange", alVolver);
      ventana?.removeEventListener("focus", alVolver);
      this.detenerRefresco();
    });
  }

  async cargar(): Promise<void> {
    this.estado.set("cargando");
    try {
      await this.docs.cargar();
      this.estado.set("ok");
    } catch {
      this.estado.set("error");
    }
    this.programarRefresco();
  }

  /** Recarga en silencio (sin el indicador de carga); un error deja la lista que habia. */
  async refrescar(): Promise<void> {
    if (this.document.visibilityState === "hidden") return;
    try {
      await this.docs.cargar();
      this.estado.set("ok");
    } catch {
      // Se reintenta en el proximo ciclo.
    }
    this.programarRefresco();
  }

  /** Intervalo de 30 s solo mientras haya documentos en revision. */
  private programarRefresco(): void {
    if (!this.docs.hayPendientes()) return this.detenerRefresco();
    if (this.intervalo !== null) return;
    // Fuera de la zona de Angular para no dejar la app "inestable" con un timer eterno.
    this.zona.runOutsideAngular(() => {
      this.intervalo = setInterval(() => this.zona.run(() => void this.refrescar()), REFRESCO_DOCUMENTOS_MS);
    });
  }

  /** Para los tests: si el refresco automatico esta programado. */
  refrescoActivo(): boolean {
    return this.intervalo !== null;
  }

  private detenerRefresco(): void {
    if (this.intervalo !== null) clearInterval(this.intervalo);
    this.intervalo = null;
  }
  /**
   * KAN-259: abre el archivo en otra pestaña. El backend lo sirve solo con el
   * token, asi que se baja como blob y se abre su URL local (como los PDF de
   * Mis pedidos).
   */
  async ver(d: DocumentoExigido): Promise<void> {
    const a = d.actual;
    if (!a || this.viendo() !== null) return;
    this.viendo.set(a.id);
    this.errorVer.set(null);
    try {
      const blob = await this.panel.archivoDocumento(a.id);
      const url = URL.createObjectURL(blob);
      this.document.defaultView?.open(url, "_blank", "noopener");
      // El navegador ya abrio el archivo; la URL se libera un rato despues.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      this.errorVer.set({ tipo: d.tipo, texto: textoErrorArchivo(await codigoDeErrorBlob(err)) });
    } finally {
      this.viendo.set(null);
    }
  }

  abrir(tipo: TipoDocumento): void {
    this.abierto.set(this.abierto() === tipo ? null : tipo);
    this.error.set(null);
  }

  elegirArchivo(tipo: TipoDocumento, ev: Event): void {
    this.subidas[tipo].archivo = (ev.target as HTMLInputElement).files?.[0] ?? null;
    this.error.set(null);
  }

  /** Lo que falta para poder subir (null = listo). */
  falta(d: DocumentoExigido): string | null {
    const s = this.subidas[d.tipo];
    if (!s.archivo) return "Elige el archivo.";
    if (s.archivo.size > TAMANO_MAXIMO) return ERRORES["ARCHIVO_MUY_GRANDE"]!;
    if (d.requiereVencimiento && !s.venceEn) return "Indica la fecha de vencimiento.";
    if (s.venceEn && s.venceEn < this.minimo()) return ERRORES["DOCUMENTO_VENCIDO"]!;
    return null;
  }

  async subir(d: DocumentoExigido): Promise<void> {
    const problema = this.falta(d);
    if (problema) return this.error.set({ tipo: d.tipo, texto: problema });
    if (this.subiendo()) return;
    const s = this.subidas[d.tipo];
    this.subiendo.set(d.tipo);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await this.panel.subirDocumento(d.tipo, s.archivo!, s.venceEn || null);
      this.subidas[d.tipo] = { archivo: null, venceEn: "" };
      this.abierto.set(null);
      this.aviso.set(`Recibimos tu ${d.nombre.toLowerCase()}. Queda pendiente de revisión del equipo de Cotizapp.`);
      await this.docs.cargar().catch(() => undefined);
      this.programarRefresco();
    } catch (err) {
      const code = err instanceof HttpErrorResponse ? (err.error as { error?: { code?: string } } | null)?.error?.code : undefined;
      const texto = (code && ERRORES[code]) ?? (err instanceof HttpErrorResponse && err.status === 413 ? ERRORES["ARCHIVO_MUY_GRANDE"]! : "No pudimos subir el documento. Inténtalo de nuevo.");
      this.error.set({ tipo: d.tipo, texto });
    } finally {
      this.subiendo.set(null);
    }
  }
}
