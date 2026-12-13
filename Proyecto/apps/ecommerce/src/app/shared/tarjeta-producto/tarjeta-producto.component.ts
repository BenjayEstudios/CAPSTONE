import { Component, computed, inject, input } from "@angular/core";
import { RouterLink } from "@angular/router";
import { CatalogoService } from "../../core/catalogo/catalogo.service";
import { OrigenVisita, ProductoCatalogo } from "../../core/models/catalogo.models";
import { formatearClp, plazo, precioPorMedida } from "../formato";

// Tarjeta de producto de la tienda y del catalogo (2026-12-12): la foto entera
// (object-fit: contain sobre blanco, en un cuadrado fijo: no se corta un envase
// alto ni uno ancho), categoria, nombre, precio por unidad desde, precio por
// kg/L y plazo, y el boton para comparar distribuidores. La foto, el nombre y
// el boton llevan a la ficha con ?origen= para la analitica (KAN-92).
@Component({
  selector: "app-tarjeta-producto",
  standalone: true,
  imports: [RouterLink],
  styleUrl: "./tarjeta-producto.component.css",
  template: `
    <article class="tarjeta">
      <a [routerLink]="['/producto', producto().id]" [queryParams]="{ origen: origen() }" class="imagen" tabindex="-1" aria-hidden="true">
        @if (producto().imagenUrl) { <img [src]="producto().imagenUrl" alt="" loading="lazy" /> }
        @else { <span class="sin-foto">{{ producto().formato }}</span> }
        @if (ahorro() > 0) { <span class="insignia-ahorro">Ahorra hasta {{ clp(ahorro()) }} c/u</span> }
      </a>
      <p class="categoria">{{ categoria() }}</p>
      <h3 class="nombre"><a [routerLink]="['/producto', producto().id]" [queryParams]="{ origen: origen() }">{{ producto().nombre }}</a></h3>
      <p class="formato">{{ producto().formato }}@if (producto().marca) { · {{ producto().marca }} }</p>
      <p class="precio"><span class="desde">Desde</span> {{ clp(producto().precioPorUnidadDesde) }} <span class="desde">c/u</span></p>
      <p class="detalle">{{ porMedida(producto().precioPorUnidadDesde, producto().contenido, producto().unidad) }} · se vende por caja · entrega desde {{ plazo(producto().plazoMinHoras) }}</p>
      <a [routerLink]="['/producto', producto().id]" [queryParams]="{ origen: origen() }" class="btn btn-primary btn-block comparar">
        Comparar {{ producto().ofertas }} {{ producto().ofertas === 1 ? "distribuidor" : "distribuidores" }}
      </a>
    </article>
  `
})
export class TarjetaProductoComponent {
  private readonly catalogo = inject(CatalogoService);
  readonly producto = input.required<ProductoCatalogo>();
  readonly origen = input<OrigenVisita>("catalogo");

  readonly categoria = computed(() => this.catalogo.categoriasPorId().get(this.producto().categoriaId)?.nombre ?? "");
  /** Diferencia por unidad entre el mas barato y el mas caro (0 con un solo distribuidor). */
  readonly ahorro = computed(() => this.producto().precioPorUnidadHasta - this.producto().precioPorUnidadDesde);

  readonly clp = formatearClp;
  readonly plazo = plazo;
  readonly porMedida = precioPorMedida;
}
