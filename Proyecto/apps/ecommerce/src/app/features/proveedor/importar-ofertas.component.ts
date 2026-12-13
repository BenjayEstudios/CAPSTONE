import { HttpErrorResponse } from "@angular/common/http";
import { Component, computed, inject, output, signal } from "@angular/core";
import {
  AccionImportacionOferta,
  FilaImportacionOferta,
  OfertasProveedorService,
  ResultadoImportacionOfertas
} from "../../core/proveedor/ofertas-proveedor.service";
import { CargandoComponent } from "../../shared/cargando/cargando.component";

export const ETIQUETA_ACCION: Record<AccionImportacionOferta, { simulacion: string; aplicada: string }> = {
  crear: { simulacion: "Se crea", aplicada: "Creada" },
  actualizar: { simulacion: "Se actualiza", aplicada: "Actualizada" },
  sin_cambios: { simulacion: "Sin cambios", aplicada: "Sin cambios" },
  error: { simulacion: "Error", aplicada: "Error" }
};

/** "Aceite vegetal · SKU ACE-0001" o, si no se encontro el producto, los codigos de la fila. */
export function textoProducto(f: Pick<FilaImportacionOferta, "producto" | "sku" | "ean">): string {
  const codigo = f.sku ? `SKU ${f.sku}` : f.ean ? `EAN ${f.ean}` : "sin código";
  return f.producto ? `${f.producto} · ${codigo}` : codigo;
}

/** Lo que pasa con la fila, en una linea: los cambios, el aviso, la revision de precio o el error. */
export function detalleFila(f: FilaImportacionOferta): string {
  if (f.error) return f.error.mensaje;
  const partes = [...(f.cambios ?? [])].map((c) => c.replace(/ -> /g, " → "));
  if (f.aviso) partes.push(f.aviso);
  if (f.revisionPrecio) partes.push("El precio por unidad supera el tope de la ficha: el equipo de Cotizapp lo revisará");
  return partes.join(" · ");
}

/** Mensaje legible para un error de toda la carga (no de una fila). */
export function mensajeErrorImportacion(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 413) return "La planilla supera el tamaño máximo permitido.";
    if (e.status === 403) return "Tu usuario no tiene permiso para publicar precios y stock.";
    const m = (e.error as { error?: { message?: string } } | null)?.error?.message;
    if (m) return m;
  }
  return "No pudimos procesar la planilla. Revisa tu conexión e inténtalo de nuevo.";
}

// Importar ofertas desde Excel (KAN-227), dentro de "Mis productos": bajar la
// plantilla, elegir el archivo, simular (no guarda nada, muestra el resultado
// fila a fila) y recien entonces aplicar. Al aplicar avisa con `aplicado`
// para que la pantalla recargue la lista de ofertas.
@Component({
  selector: "app-importar-ofertas",
  standalone: true,
  imports: [CargandoComponent],
  templateUrl: "./importar-ofertas.component.html",
  styleUrl: "./importar-ofertas.component.css"
})
export class ImportarOfertasComponent {
  private readonly servicio = inject(OfertasProveedorService);

  readonly aplicado = output<ResultadoImportacionOfertas>();
  readonly cerrar = output<void>();

  readonly archivo = signal<File | null>(null);
  readonly trabajando = signal<"simulando" | "aplicando" | "descargando" | null>(null);
  readonly error = signal<string | null>(null);
  readonly resultado = signal<ResultadoImportacionOfertas | null>(null);
  readonly soloErrores = signal(false);

  readonly textoProducto = textoProducto;
  readonly detalleFila = detalleFila;

  /** Solo se aplica lo que se acaba de simular, y si hay algo que guardar. */
  readonly puedeAplicar = computed(() => {
    const r = this.resultado();
    return !!r && r.simulacion && r.resumen.creadas + r.resumen.actualizadas > 0 && this.trabajando() === null;
  });

  readonly filasVisibles = computed(() => {
    const r = this.resultado();
    if (!r) return [];
    return this.soloErrores() ? r.filas.filter((f) => f.accion === "error") : r.filas;
  });

  etiqueta(f: FilaImportacionOferta): string {
    const e = ETIQUETA_ACCION[f.accion];
    return this.resultado()?.simulacion === false ? e.aplicada : e.simulacion;
  }

  onArchivo(input: HTMLInputElement): void {
    const f = input.files?.[0] ?? null;
    this.resultado.set(null);
    this.error.set(null);
    if (f && !f.name.toLowerCase().endsWith(".xlsx")) {
      this.archivo.set(null);
      input.value = "";
      this.error.set("El archivo debe ser una planilla Excel (.xlsx). Descarga la plantilla para partir de ella.");
      return;
    }
    this.archivo.set(f);
  }

  async descargarPlantilla(): Promise<void> {
    if (this.trabajando() !== null) return;
    this.error.set(null);
    this.trabajando.set("descargando");
    try {
      const blob = await this.servicio.plantillaImportacion();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "plantilla-ofertas.xlsx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      this.error.set(mensajeErrorImportacion(e));
    } finally {
      this.trabajando.set(null);
    }
  }

  simular(): Promise<void> {
    return this.ejecutar(true);
  }

  aplicar(): Promise<void> {
    if (!this.puedeAplicar()) return Promise.resolve();
    return this.ejecutar(false);
  }

  private async ejecutar(simular: boolean): Promise<void> {
    const archivo = this.archivo();
    if (!archivo || this.trabajando() !== null) return;
    this.error.set(null);
    this.trabajando.set(simular ? "simulando" : "aplicando");
    try {
      const r = await this.servicio.importar(archivo, simular);
      this.resultado.set(r);
      this.soloErrores.set(false);
      if (!simular) this.aplicado.emit(r);
    } catch (e) {
      this.error.set(mensajeErrorImportacion(e));
    } finally {
      this.trabajando.set(null);
    }
  }
}
