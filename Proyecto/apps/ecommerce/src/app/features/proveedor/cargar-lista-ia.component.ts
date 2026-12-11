import { HttpErrorResponse } from "@angular/common/http";
import { Component, computed, inject, output, signal } from "@angular/core";
import {
  AccionFilaIA,
  FilaImportacionIA,
  NivelConfianza,
  OfertasProveedorService,
  ResultadoImportacionIA
} from "../../core/proveedor/ofertas-proveedor.service";
import { formatearClp, formatearEntero } from "../../shared/formato";
import { CargandoComponent } from "../../shared/cargando/cargando.component";

/** 5 MB: el mismo tope que el backend para la foto o el PDF. */
export const MAX_BYTES_LISTA = 5 * 1024 * 1024;
const EXTENSIONES = /\.(jpe?g|png|pdf|txt|csv)$/i;

export const MENSAJE_IA_NO_CONFIGURADA = "La carga con IA no está configurada en este entorno";

export const ETIQUETA_ACCION_IA: Record<AccionFilaIA, { simulacion: string; aplicada: string }> = {
  crear: { simulacion: "Se crea", aplicada: "Creada" },
  actualizar: { simulacion: "Se actualiza", aplicada: "Actualizada" },
  sin_cambios: { simulacion: "Sin cambios", aplicada: "Sin cambios" },
  error: { simulacion: "Error", aplicada: "Error" },
  no_encontrado: { simulacion: "No encontrado", aplicada: "No encontrado" }
};

export const ETIQUETA_CONFIANZA: Record<NivelConfianza, string> = { alta: "Confianza alta", media: "Confianza media", baja: "Confianza baja" };

/** "Aceite vegetal · Belmont · Bidón 5 L" */
export function textoExtraido(f: FilaImportacionIA): string {
  const e = f.extraida;
  return [e.nombre, e.marca, e.formato].filter(Boolean).join(" · ");
}

/** "$48.960 la caja · 4 un. · 35 cajas" */
export function datosExtraidos(f: FilaImportacionIA): string {
  const e = f.extraida;
  return [
    `${formatearClp(e.precioCaja)} la caja`,
    e.unidadesPorCaja !== null ? `${formatearEntero(e.unidadesPorCaja)} un.` : null,
    e.cajasDisponibles !== null ? `${formatearEntero(e.cajasDisponibles)} cajas` : null
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Los cambios, la nota de la IA, el aviso, la revision de precio o el error, en una linea. */
export function detalleFilaIA(f: FilaImportacionIA): string {
  if (f.error) return f.error.mensaje;
  const partes = [...(f.cambios ?? [])].map((c) => c.replace(/ -> /g, " → "));
  if (f.extraida.nota) partes.push(`IA: ${f.extraida.nota}`);
  if (f.aviso) partes.push(f.aviso);
  if (f.revisionPrecio) partes.push("El precio por unidad supera el tope de la ficha: el equipo de Cotizapp lo revisará");
  return partes.join(" · ");
}

/** Una fila se puede aplicar si la importacion la crearia o actualizaria. */
export const aplicable = (f: FilaImportacionIA) => f.accion === "crear" || f.accion === "actualizar";

/** Mensaje legible para un error de toda la carga. */
export function mensajeErrorIA(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    const err = (e.error as { error?: { code?: string; message?: string } } | null)?.error;
    if (err?.code === "IA_NO_CONFIGURADA") return MENSAJE_IA_NO_CONFIGURADA;
    if (e.status === 429) return "Llegaste al límite de lecturas con IA por ahora. Intenta de nuevo en unos minutos.";
    if (e.status === 413) return "El archivo supera el tamaño máximo (5 MB). Usa una foto más liviana o divide el PDF.";
    if (e.status === 403) return "Tu usuario no tiene permiso para publicar precios y stock.";
    if (e.status === 504 || e.status === 0) return "La lectura tardó demasiado. Prueba con una lista más corta o una foto más nítida.";
    if (err?.message) return err.message;
  }
  return "No pudimos leer la lista. Revisa tu conexión e inténtalo de nuevo.";
}

// Cargar la lista de precios con IA (KAN-236), dentro de "Mis productos":
// subir una foto, un PDF o un .txt/.csv, o pegar el texto -> la IA la lee y el
// backend asocia cada fila a un producto del catalogo y la simula con las
// mismas reglas de "Importar desde Excel" -> el proveedor revisa fila a fila,
// desmarca lo que no quiera y aplica. Aplicar reenvia las filas marcadas (no
// vuelve a leer el archivo, que el backend no guarda).
@Component({
  selector: "app-cargar-lista-ia",
  standalone: true,
  imports: [CargandoComponent],
  templateUrl: "./cargar-lista-ia.component.html",
  styleUrl: "./cargar-lista-ia.component.css"
})
export class CargarListaIAComponent {
  private readonly servicio = inject(OfertasProveedorService);

  readonly aplicado = output<ResultadoImportacionIA>();
  readonly cerrar = output<void>();

  readonly modo = signal<"archivo" | "texto">("archivo");
  readonly archivo = signal<File | null>(null);
  readonly texto = signal("");
  readonly trabajando = signal<"leyendo" | "aplicando" | null>(null);
  readonly error = signal<string | null>(null);
  readonly resultado = signal<ResultadoImportacionIA | null>(null);
  /** Filas marcadas para aplicar (numero de fila). */
  readonly marcadas = signal<ReadonlySet<number>>(new Set());

  readonly textoExtraido = textoExtraido;
  readonly datosExtraidos = datosExtraidos;
  readonly detalleFila = detalleFilaIA;
  readonly aplicable = aplicable;
  readonly etiquetaConfianza = ETIQUETA_CONFIANZA;

  readonly puedeLeer = computed(
    () => this.trabajando() === null && (this.modo() === "archivo" ? this.archivo() !== null : this.texto().trim() !== "")
  );

  readonly aplicables = computed(() => this.resultado()?.filas.filter(aplicable) ?? []);
  readonly seleccionadas = computed(() => this.aplicables().filter((f) => this.marcadas().has(f.fila)));
  readonly puedeAplicar = computed(() => !!this.resultado()?.simulacion && this.seleccionadas().length > 0 && this.trabajando() === null);

  etiqueta(f: FilaImportacionIA): string {
    const e = ETIQUETA_ACCION_IA[f.accion];
    return this.resultado()?.simulacion === false ? e.aplicada : e.simulacion;
  }

  cambiarModo(m: "archivo" | "texto"): void {
    this.modo.set(m);
    this.error.set(null);
  }

  onArchivo(input: HTMLInputElement): void {
    const f = input.files?.[0] ?? null;
    this.resultado.set(null);
    this.error.set(null);
    if (f && !EXTENSIONES.test(f.name)) {
      this.archivo.set(null);
      input.value = "";
      this.error.set("Sube una foto (JPG o PNG), un PDF, o la lista como .txt o .csv.");
      return;
    }
    if (f && f.size > MAX_BYTES_LISTA) {
      this.archivo.set(null);
      input.value = "";
      this.error.set("El archivo supera el tamaño máximo (5 MB). Usa una foto más liviana o divide el PDF.");
      return;
    }
    this.archivo.set(f);
  }

  alternar(fila: number): void {
    const s = new Set(this.marcadas());
    if (s.has(fila)) s.delete(fila);
    else s.add(fila);
    this.marcadas.set(s);
  }

  marcarTodas(marcar: boolean): void {
    this.marcadas.set(new Set(marcar ? this.aplicables().map((f) => f.fila) : []));
  }

  async leer(): Promise<void> {
    if (!this.puedeLeer()) return;
    const archivo = this.archivo();
    this.error.set(null);
    this.trabajando.set("leyendo");
    try {
      const r = await this.servicio.leerListaConIA(this.modo() === "archivo" && archivo ? { archivo } : { texto: this.texto() });
      this.resultado.set(r);
      // Se proponen las filas aplicables, salvo las de confianza baja: esas las marca el proveedor si las revisa.
      this.marcadas.set(new Set(r.filas.filter((f) => aplicable(f) && f.confianza !== "baja").map((f) => f.fila)));
    } catch (e) {
      this.resultado.set(null);
      this.error.set(mensajeErrorIA(e));
    } finally {
      this.trabajando.set(null);
    }
  }

  async aplicar(): Promise<void> {
    if (!this.puedeAplicar()) return;
    const filas = this.seleccionadas().map((f) => ({ fila: f.fila, productoId: f.productoAsociado!.id, extraida: f.extraida, confianza: f.confianza }));
    this.error.set(null);
    this.trabajando.set("aplicando");
    try {
      const r = await this.servicio.aplicarListaConIA(filas);
      this.resultado.set(r);
      this.aplicado.emit(r);
    } catch (e) {
      this.error.set(mensajeErrorIA(e));
    } finally {
      this.trabajando.set(null);
    }
  }

  volverAEmpezar(): void {
    this.resultado.set(null);
    this.marcadas.set(new Set());
    this.archivo.set(null);
    this.texto.set("");
    this.error.set(null);
  }
}
