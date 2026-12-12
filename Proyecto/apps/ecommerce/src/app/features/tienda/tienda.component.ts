import { Component, computed, ElementRef, inject, OnInit, signal, viewChild, WritableSignal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { CatalogoService } from "../../core/catalogo/catalogo.service";
import { FiltrosCatalogo, PaginaCatalogo } from "../../core/models/catalogo.models";
import { SessionState } from "../../core/state/session.state";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { CarruselComponent } from "../../shared/carrusel/carrusel.component";
import { PanelCategoriasComponent } from "../../shared/panel-categorias/panel-categorias.component";
import { TarjetaProductoComponent } from "../../shared/tarjeta-producto/tarjeta-producto.component";
import { FranjaBienvenidaComponent } from "./franja-bienvenida.component";

/** Una fila de la tienda: lo que pide al API y lo que tiene cargado. */
interface Seccion {
  filtros: FiltrosCatalogo;
  pagina: WritableSignal<PaginaCatalogo | null>;
  error: WritableSignal<boolean>;
}

function seccion(filtros: FiltrosCatalogo): Seccion {
  return { filtros, pagina: signal<PaginaCatalogo | null>(null), error: signal(false) };
}

export const PRODUCTOS_TIENDA = 24;

// La portada (/; fue /tienda hasta el 2026-12-12, que ahora redirige aqui).
// Arriba, la franja delgada de bienvenida (FranjaBienvenidaComponent) que
// enlaza a /como-funciona. Debajo, panel de categorias a la izquierda y, a la
// derecha, carruseles (donde mas se ahorra eligiendo bien, categorias,
// entrega en 24 h) y despues el catalogo. Solo productos con stock: el
// backend ya filtra las ofertas que no se pueden comprar.
@Component({
  selector: "app-tienda",
  standalone: true,
  imports: [CargandoComponent, CarruselComponent, FranjaBienvenidaComponent, PanelCategoriasComponent, RouterLink, TarjetaProductoComponent],
  templateUrl: "./tienda.component.html",
  styleUrl: "./tienda.component.css"
})
export class TiendaComponent implements OnInit {
  private readonly catalogo = inject(CatalogoService);
  readonly session = inject(SessionState);
  readonly resumen = this.catalogo.resumen;
  private readonly titulo = viewChild<ElementRef<HTMLElement>>("titulo");

  readonly categorias = computed(() => (this.resumen()?.categorias ?? []).filter((c) => c.productos > 0));
  readonly destacados = seccion({ orden: "diferencia", porPagina: 12 });
  readonly rapidos = seccion({ plazoMaxHoras: 24, orden: "precio", porPagina: 12 });
  readonly todos = seccion({ orden: "precio", porPagina: PRODUCTOS_TIENDA });

  ngOnInit(): void {
    void this.catalogo.cargarResumen();
    for (const s of [this.destacados, this.rapidos, this.todos]) void this.cargar(s);
  }

  /** Al cerrar la franja su boton desaparece: el foco pasa al titulo de la pagina, no al <body>. */
  enfocarTitulo(): void {
    this.titulo()?.nativeElement.focus({ preventScroll: true });
  }

  async cargar(s: Seccion): Promise<void> {
    s.error.set(false);
    try {
      s.pagina.set(await this.catalogo.listar(s.filtros));
    } catch {
      s.error.set(true);
    }
  }
}
