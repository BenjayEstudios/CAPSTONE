import { Component, computed, DestroyRef, ElementRef, inject, signal, viewChild } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Subject, debounceTime, distinctUntilChanged } from "rxjs";
import {
  AccionPublicacion,
  EstadoProducto,
  ProductoListadoItem,
  ResultadoPublicacion,
  SolicitudPublicacion
} from "../../core/models/catalogo.models";
import { CatalogoService, etiquetasCategorias, formatearPrecio } from "./catalogo.service";
import { ETIQUETA_ESTADO, mensajeResultado, omitidosPorMotivo } from "./catalogo-publicacion.util";
import { CargandoComponent } from "../../shared/ui/cargando.component";

const TAMANO = 20;

/** Accion pendiente de confirmar (con motivo) en el panel de arriba de la tabla. */
interface AccionPendiente {
  accion: AccionPublicacion;
  titulo: string;
  detalle: string;
  solicitud: Omit<SolicitudPublicacion, "motivo">;
}

@Component({
  selector: "app-catalogo-list",
  standalone: true,
  imports: [CargandoComponent, RouterLink],
  templateUrl: "./catalogo-list.component.html",
  styleUrl: "./catalogo-list.component.css"
})
export class CatalogoListComponent {
  private readonly svc = inject(CatalogoService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly busqueda$ = new Subject<string>();
  private solicitud = 0;
  private readonly motivoInput = viewChild<ElementRef<HTMLTextAreaElement>>("motivoInput");

  readonly formatearPrecio = formatearPrecio;
  readonly etiquetaEstado = ETIQUETA_ESTADO;
  readonly estados: EstadoProducto[] = ["publicado", "archivado", "borrador"];

  readonly items = signal<ProductoListadoItem[]>([]);
  readonly categorias = signal<{ id: string; etiqueta: string }[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly total = signal(0);
  readonly totalPaginas = signal(0);

  // Estado de filtros: fuente de verdad = query params de la URL.
  readonly estado = signal("");
  readonly categoriaId = signal("");
  readonly q = signal("");
  readonly sinImagen = signal(false);
  readonly pagina = signal(1);

  // Seleccion multiple (ids de la pagina actual; se limpia al cambiar filtros).
  readonly seleccion = signal<ReadonlySet<string>>(new Set());
  readonly pendiente = signal<AccionPendiente | null>(null);
  readonly motivo = signal("");
  readonly enviando = signal(false);
  readonly errorAccion = signal<string | null>(null);
  readonly resultado = signal<ResultadoPublicacion | null>(null);
  /** Cuantas fichas toca una accion masiva (null = contando o no aplica). */
  readonly alcance = signal<number | null>(null);

  readonly hayFiltros = computed(() => !!(this.estado() || this.categoriaId() || this.q() || this.sinImagen()));
  readonly todosMarcados = computed(() => this.items().length > 0 && this.items().every((p) => this.seleccion().has(String(p.id))));
  readonly seleccionados = computed(() => this.items().filter((p) => this.seleccion().has(String(p.id))));
  readonly nombreCategoria = computed(() => this.categorias().find((c) => c.id === this.categoriaId())?.etiqueta ?? "");
  readonly mensajeResultado = computed(() => {
    const r = this.resultado();
    return r ? mensajeResultado(r) : "";
  });
  readonly omitidos = computed(() => {
    const r = this.resultado();
    return r ? omitidosPorMotivo(r) : [];
  });

  constructor() {
    this.svc.categorias().subscribe({
      next: (c) => this.categorias.set(etiquetasCategorias(c)),
      error: () => this.categorias.set([])
    });

    this.busqueda$
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((q) => this.navegar({ q: q.trim() || null, pagina: null }));

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((p) => {
      this.estado.set(p.get("estado") ?? "");
      this.categoriaId.set(p.get("categoriaId") ?? "");
      this.q.set(p.get("q") ?? "");
      this.sinImagen.set(p.get("sinImagen") === "1");
      this.pagina.set(Math.max(1, Number(p.get("pagina")) || 1));
      this.seleccion.set(new Set());
      this.cargar();
    });
  }

  onBusqueda(valor: string): void {
    this.q.set(valor);
    this.busqueda$.next(valor);
  }

  onEstado(valor: string): void {
    this.navegar({ estado: valor || null, pagina: null });
  }

  onCategoria(valor: string): void {
    this.navegar({ categoriaId: valor || null, pagina: null });
  }

  onSinImagen(valor: boolean): void {
    this.navegar({ sinImagen: valor ? "1" : null, pagina: null });
  }

  limpiarFiltros(): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  irAPagina(n: number): void {
    if (n < 1 || n > this.totalPaginas() || n === this.pagina()) return;
    this.navegar({ pagina: n === 1 ? null : n });
  }

  reintentar(): void {
    this.cargar();
  }

  // --- Seleccion ---------------------------------------------------------

  marcado(p: ProductoListadoItem): boolean {
    return this.seleccion().has(String(p.id));
  }

  alternar(p: ProductoListadoItem, valor: boolean): void {
    const s = new Set(this.seleccion());
    if (valor) s.add(String(p.id));
    else s.delete(String(p.id));
    this.seleccion.set(s);
  }

  alternarTodos(valor: boolean): void {
    this.seleccion.set(valor ? new Set(this.items().map((p) => String(p.id))) : new Set());
  }

  // --- Despublicar / publicar ------------------------------------------

  pedirUno(p: ProductoListadoItem): void {
    const accion: AccionPublicacion = p.estado === "publicado" ? "despublicar" : "publicar";
    this.abrir({
      accion,
      titulo: `${accion === "despublicar" ? "Despublicar" : "Publicar"} «${p.nombre}»`,
      detalle:
        accion === "despublicar"
          ? "Deja de verse en la tienda (catálogo, búsqueda, ficha y carro). Se conserva con sus ofertas e historial."
          : "Vuelve a la tienda si cumple los mínimos (precio de referencia e imagen principal).",
      solicitud: { accion, ids: [Number(p.id)] }
    });
  }

  pedirSeleccion(accion: AccionPublicacion): void {
    const n = this.seleccionados().length;
    if (n === 0) return;
    this.abrir({
      accion,
      titulo: `${accion === "despublicar" ? "Despublicar" : "Publicar"} ${n} ${n === 1 ? "producto seleccionado" : "productos seleccionados"}`,
      detalle:
        accion === "despublicar"
          ? "Solo cambian los que están publicados. Se conservan con sus ofertas e historial."
          : "Solo se publican los que cumplen los mínimos (precio de referencia e imagen principal).",
      solicitud: { accion, ids: this.seleccionados().map((p) => Number(p.id)) }
    });
  }

  pedirSinImagen(): void {
    this.abrir({
      accion: "despublicar",
      titulo: "Despublicar todos los productos sin imagen",
      detalle: "Afecta a todos los productos publicados que no tienen ninguna imagen, no solo a esta página.",
      solicitud: { accion: "despublicar", seleccion: { sinImagen: true } }
    });
    this.contarAlcance({ sinImagen: true });
  }

  pedirCategoria(): void {
    const id = Number(this.categoriaId());
    if (!id) return;
    this.abrir({
      accion: "despublicar",
      titulo: `Despublicar la categoría «${this.nombreCategoria()}» completa`,
      detalle:
        "Afecta a todos los productos publicados de la categoría y sus subcategorías. Para que no aparezca vacía en el menú, ocúltala después en Categorías.",
      solicitud: { accion: "despublicar", seleccion: { categoriaId: id } }
    });
    this.contarAlcance({ categoriaId: String(id) });
  }

  /** Antes de confirmar una accion masiva se dice cuantas fichas publicadas toca. */
  private contarAlcance(f: { sinImagen?: boolean; categoriaId?: string }): void {
    this.svc.listar({ estado: "publicado", ...f, pagina: 1, tamano: 1 }).subscribe({
      next: (r) => this.alcance.set(r.total),
      error: () => this.alcance.set(null)
    });
  }

  cancelar(): void {
    this.pendiente.set(null);
    this.errorAccion.set(null);
  }

  confirmar(): void {
    const p = this.pendiente();
    const motivo = this.motivo().trim();
    if (!p || this.enviando()) return;
    if (motivo.length < 3) {
      this.errorAccion.set("Escribe el motivo (mínimo 3 caracteres): queda en la auditoría.");
      this.motivoInput()?.nativeElement.focus();
      return;
    }
    this.enviando.set(true);
    this.errorAccion.set(null);
    this.svc.cambiarPublicacion({ ...p.solicitud, motivo }).subscribe({
      next: (r) => {
        this.enviando.set(false);
        this.pendiente.set(null);
        this.resultado.set(r);
        this.seleccion.set(new Set());
        this.cargar();
      },
      error: (e) => {
        this.enviando.set(false);
        this.errorAccion.set(e?.error?.error?.message ?? "No se pudo aplicar el cambio. Intenta de nuevo.");
      }
    });
  }

  cerrarResultado(): void {
    this.resultado.set(null);
  }

  private abrir(a: AccionPendiente): void {
    this.resultado.set(null);
    this.errorAccion.set(null);
    this.motivo.set("");
    this.alcance.set(null);
    this.pendiente.set(a);
    setTimeout(() => this.motivoInput()?.nativeElement.focus());
  }

  private navegar(params: Record<string, string | number | null>): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: params, queryParamsHandling: "merge" });
  }

  private cargar(): void {
    const id = ++this.solicitud;
    this.cargando.set(true);
    this.error.set(null);
    this.svc
      .listar({
        estado: this.estado() as EstadoProducto | "",
        categoriaId: this.categoriaId(),
        q: this.q(),
        sinImagen: this.sinImagen(),
        pagina: this.pagina(),
        tamano: TAMANO
      })
      .subscribe({
        next: (r) => {
          if (id !== this.solicitud) return;
          this.items.set(r.items);
          this.total.set(r.total);
          this.totalPaginas.set(r.totalPaginas);
          this.cargando.set(false);
        },
        error: (e) => {
          if (id !== this.solicitud) return;
          this.items.set([]);
          this.error.set(e?.error?.error?.message ?? "No se pudo cargar el catálogo.");
          this.cargando.set(false);
        }
      });
  }
}
