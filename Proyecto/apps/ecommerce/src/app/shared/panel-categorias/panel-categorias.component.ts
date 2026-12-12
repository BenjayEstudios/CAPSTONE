import { NgTemplateOutlet } from "@angular/common";
import { Component, computed, effect, ElementRef, inject, input, signal, untracked, viewChild } from "@angular/core";
import { RouterLink } from "@angular/router";
import { CatalogoService } from "../../core/catalogo/catalogo.service";
import { CargandoComponent } from "../cargando/cargando.component";
import { IconoComponent } from "../icono/icono.component";

// Panel vertical de categorias (2026-12-12), como el de un supermercado en
// linea: "Todas" arriba, cada categoria con su contador y sus subcategorias
// desplegables. Reemplaza la barra horizontal de la cabecera. En escritorio va
// a la izquierda de la tienda y del catalogo; bajo 900 px queda el boton
// "Categorias", que abre la misma lista en un panel lateral (<dialog> modal:
// foco atrapado, Escape y clic en el fondo lo cierran).
@Component({
  selector: "app-panel-categorias",
  standalone: true,
  imports: [CargandoComponent, IconoComponent, NgTemplateOutlet, RouterLink],
  templateUrl: "./panel-categorias.component.html",
  styleUrl: "./panel-categorias.component.css"
})
export class PanelCategoriasComponent {
  private readonly catalogo = inject(CatalogoService);
  /** Categoria elegida (nivel 1 o 2); undefined = todas. */
  readonly seleccionada = input<number | undefined>(undefined);
  /** En /catalogo los enlaces conservan los otros filtros de la URL (plazo, minimo, orden). */
  readonly mezclar = input(false);

  readonly cargado = computed(() => this.catalogo.resumen() !== null);
  /** Solo categorias con productos visibles: un enlace a una categoria vacia no ayuda. */
  readonly categorias = computed(() =>
    (this.catalogo.resumen()?.categorias ?? [])
      .filter((c) => c.productos > 0)
      .map((c) => ({ ...c, hijos: c.hijos.filter((h) => h.productos > 0) }))
  );
  readonly nombreSeleccionada = computed(() => {
    const id = this.seleccionada();
    return id === undefined ? null : this.catalogo.categoriasPorId().get(id)?.nombre ?? null;
  });
  readonly total = computed(() => this.categorias().reduce((s, c) => s + c.productos, 0));
  readonly abiertas = signal<ReadonlySet<number>>(new Set());
  private readonly dialogo = viewChild<ElementRef<HTMLDialogElement>>("dialogo");

  constructor() {
    void this.catalogo.cargarResumen();
    // La categoria elegida (o la madre de la subcategoria elegida) queda desplegada.
    effect(() => {
      const id = this.seleccionada();
      const madre = id === undefined ? undefined : this.catalogo.categoriasPorId().get(id);
      const raiz = madre?.padre?.id ?? madre?.id;
      if (raiz !== undefined) untracked(() => this.abiertas.update((s) => new Set(s).add(raiz)));
    });
  }

  estaAbierta(id: number): boolean {
    return this.abiertas().has(id);
  }

  alternar(id: number): void {
    this.abiertas.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  /** queryParams del enlace: la categoria y vuelta a la pagina 1. */
  params(id: number | null): Record<string, number | null> {
    return { categoria: id, pagina: null };
  }

  abrirMovil(): void {
    const d = this.dialogo()?.nativeElement;
    if (!d) return;
    d.showModal();
    d.querySelector<HTMLElement>("button.cerrar")?.focus();
  }

  cerrarMovil(): void {
    const d = this.dialogo()?.nativeElement;
    if (d?.open) d.close();
  }

  /** Clic en el fondo del panel movil (target = el propio <dialog>). */
  alClicDialogo(e: MouseEvent): void {
    if (e.target === this.dialogo()?.nativeElement) this.cerrarMovil();
  }
}
