import { DatePipe, DOCUMENT } from "@angular/common";
import { HttpErrorResponse } from "@angular/common/http";
import { Component, computed, inject, signal } from "@angular/core";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { DocumentoProveedor, ProveedorFicha } from "../../core/models/proveedores.models";
import { ProveedoresService } from "./proveedores.service";
import {
  ETIQUETA_ESTADO, accionesPermitidas, codigoDeErrorBlob, documentosVigentes, etiquetaDoc, faltantesParaAprobar,
  formatearComision, mensajeErrorArchivo, mensajeErrorProveedor, textoFaltantes, validarComision, validarMotivo
} from "./proveedores.util";
import { CargandoComponent } from "../../shared/ui/cargando.component";

export type AccionProveedor = "aprobar" | "rechazar" | "suspender";

@Component({
  selector: "app-proveedor-ficha",
  standalone: true,
  imports: [CargandoComponent, RouterLink, DatePipe],
  templateUrl: "./proveedor-ficha.component.html",
  styleUrl: "./proveedor-ficha.component.css"
})
export class ProveedorFichaComponent {
  private readonly svc = inject(ProveedoresService);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private readonly id = this.route.snapshot.paramMap.get("id") ?? "";

  readonly etiquetaDoc = etiquetaDoc;
  readonly etiquetaEstado = ETIQUETA_ESTADO;
  readonly formatearComision = formatearComision;
  readonly maxMotivo = 240;

  readonly ficha = signal<ProveedorFicha | null>(null);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly enCurso = signal(false);

  // Accion del proveedor en curso (panel en la pagina) y su paso de confirmacion.
  readonly accion = signal<AccionProveedor | null>(null);
  readonly confirmando = signal(false);
  readonly comision = signal("");
  readonly motivo = signal("");
  readonly errorForm = signal<string | null>(null);

  // Rechazo de un documento.
  readonly docRechazando = signal<string | null>(null);
  readonly docMotivo = signal("");
  readonly docError = signal<string | null>(null);

  readonly permitidas = computed(() => {
    const f = this.ficha();
    return f ? accionesPermitidas(f.estado) : { aprobar: false, rechazar: false, suspender: false };
  });
  /** KAN-259: que falta para aprobar, con el motivo de cada documento. */
  readonly faltantes = computed(() => {
    const f = this.ficha();
    return f ? faltantesParaAprobar(f) : [];
  });
  readonly textoFaltantes = computed(() => textoFaltantes(this.faltantes()));
  readonly puedeAprobar = computed(() => this.ficha()?.requisitos.puedeAprobar === true);
  /** Ids de los documentos vigentes (el ultimo de cada tipo); el resto son versiones anteriores. */
  readonly vigentes = computed(() => new Set([...documentosVigentes(this.ficha()?.documentos ?? []).values()].map((d) => d.id)));

  // KAN-259: abrir el archivo de un documento (blob con el token).
  readonly viendo = signal<string | null>(null);
  readonly errorVer = signal<{ id: string; texto: string } | null>(null);

  constructor() {
    this.cargar(true);
  }

  cargar(inicial = false): void {
    if (inicial) this.cargando.set(true);
    this.svc.obtener(this.id).subscribe({
      next: (f) => {
        this.ficha.set(f);
        this.cargando.set(false);
      },
      error: (e) => {
        this.error.set(mensajeErrorProveedor(e));
        this.cargando.set(false);
      }
    });
  }

  // --- Documentos ---
  /** Abre el archivo en otra pestaña: se baja como blob (va con el token) y se abre su URL local. */
  verDocumento(d: DocumentoProveedor): void {
    if (this.viendo() !== null) return;
    this.viendo.set(d.id);
    this.errorVer.set(null);
    this.svc.archivoDocumento(this.id, d.id).subscribe({
      next: (blob) => {
        this.viendo.set(null);
        const url = URL.createObjectURL(blob);
        this.document.defaultView?.open(url, "_blank", "noopener");
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (e: unknown) => {
        const status = e instanceof HttpErrorResponse ? e.status : undefined;
        // Con responseType blob el cuerpo del error es un Blob: se lee para saber el codigo.
        void codigoDeErrorBlob(e).then((code) => {
          this.errorVer.set({ id: d.id, texto: mensajeErrorArchivo(status, code) });
          this.viendo.set(null);
        });
      }
    });
  }

  aprobarDocumento(d: DocumentoProveedor): void {
    this.limpiar();
    this.enCurso.set(true);
    this.svc.revisarDocumento(this.id, d.id, "aprobado").subscribe({
      next: () => this.terminar("Documento aprobado."),
      error: (e) => this.fallar(e)
    });
  }

  abrirRechazoDoc(d: DocumentoProveedor): void {
    this.docRechazando.set(d.id);
    this.docMotivo.set("");
    this.docError.set(null);
  }

  cancelarRechazoDoc(): void {
    this.docRechazando.set(null);
  }

  confirmarRechazoDoc(d: DocumentoProveedor): void {
    const err = validarMotivo(this.docMotivo());
    if (err) return void this.docError.set(err);
    this.limpiar();
    this.enCurso.set(true);
    this.svc.revisarDocumento(this.id, d.id, "rechazado", this.docMotivo().trim()).subscribe({
      next: () => {
        this.docRechazando.set(null);
        this.terminar("Documento rechazado.");
      },
      error: (e) => this.fallar(e)
    });
  }

  // --- Proveedor ---
  abrirAccion(a: AccionProveedor): void {
    this.limpiar();
    this.accion.set(a);
    this.confirmando.set(false);
    this.comision.set("");
    this.motivo.set("");
    this.errorForm.set(null);
  }

  cancelarAccion(): void {
    this.accion.set(null);
    this.confirmando.set(false);
  }

  continuar(): void {
    const a = this.accion();
    const err = a === "aprobar" ? validarComision(this.comision()).error : validarMotivo(this.motivo());
    this.errorForm.set(err);
    if (!err) this.confirmando.set(true);
  }

  ejecutar(): void {
    const a = this.accion();
    if (!a) return;
    this.enCurso.set(true);
    const obs =
      a === "aprobar"
        ? this.svc.aprobar(this.id, validarComision(this.comision()).valor)
        : a === "rechazar"
          ? this.svc.rechazar(this.id, this.motivo().trim())
          : this.svc.suspender(this.id, this.motivo().trim());
    obs.subscribe({
      next: () => {
        this.cancelarAccion();
        this.terminar(
          a === "aprobar" ? "Proveedor aprobado." : a === "rechazar" ? "Proveedor rechazado." : "Proveedor suspendido."
        );
      },
      error: (e) => {
        this.confirmando.set(false);
        this.fallar(e);
      }
    });
  }

  private limpiar(): void {
    this.error.set(null);
    this.aviso.set(null);
  }

  private terminar(msg: string): void {
    this.enCurso.set(false);
    this.aviso.set(msg);
    this.cargar();
  }

  private fallar(e: unknown): void {
    this.enCurso.set(false);
    this.error.set(mensajeErrorProveedor(e));
  }
}
