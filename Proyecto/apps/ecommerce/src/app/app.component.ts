import { Component, computed, inject, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { IsActiveMatchOptions, Router, RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { AuthService } from "./core/auth/auth.service";
import { CatalogoService } from "./core/catalogo/catalogo.service";
import { CarroDrawerState } from "./core/state/carro-drawer.state";
import { AvisosVentasService, textoBadgeVentas } from "./core/proveedor/avisos-ventas.service";
import { AvisoNuevaVentaComponent } from "./features/proveedor/aviso-nueva-venta.component";
import { CarroState } from "./core/state/carro.state";
import { SessionState } from "./core/state/session.state";
import { CarroDrawerComponent } from "./features/carro/carro-drawer.component";
import { fechaLarga, formatearClp, formatearEntero } from "./shared/formato";
import { IconoComponent } from "./shared/icono/icono.component";

// Shell del ecommerce, como la cabecera del mockup del cliente: franja con la
// fecha y los proveedores activos, marca con buscador y carro, y la barra de
// secciones. Desde el 2026-12-12 las categorias ya no van aqui (estan en el
// panel vertical de la tienda y el catalogo) y el boton del carro abre el
// carro lateral (CarroDrawerComponent) en vez de navegar a /carro. Desde la
// "tienda en portada" (2026-12-12) el logo y "Tienda" llevan a / para todos
// (la portada es la tienda) y "Cómo funciona" tiene su propia entrada.
@Component({
  selector: "app-root",
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule, IconoComponent, CarroDrawerComponent, AvisoNuevaVentaComponent],
  templateUrl: "./app.component.html",
  styleUrl: "./app.component.css"
})
export class AppComponent implements OnInit {
  readonly session = inject(SessionState);
  readonly carro = inject(CarroState);
  readonly drawer = inject(CarroDrawerState);
  /** Badge de "Mi panel" y aviso de nueva orden del proveedor (2026-12-12). */
  readonly avisos = inject(AvisosVentasService);
  readonly textoBadge = textoBadgeVentas;
  private readonly catalogo = inject(CatalogoService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly fecha = fechaLarga();
  readonly clp = formatearClp;
  readonly entero = formatearEntero;
  readonly resumen = this.catalogo.resumen;
  /** "Tienda" se marca solo en la portada, con o sin query params (p. ej. /?utm=...). */
  readonly soloPortada: IsActiveMatchOptions = { paths: "exact", queryParams: "ignored", fragment: "ignored", matrixParams: "ignored" };
  /** Lo que lee un lector de pantalla en el boton del carro. */
  readonly etiquetaCarro = computed(() => {
    const n = this.carro.productos();
    if (n === 0) return "Abrir el carro (vacío)";
    return `Abrir el carro: ${n} ${n === 1 ? "producto" : "productos"}, ${formatearClp(this.carro.total())}`;
  });
  busqueda = "";

  /**
   * "Saltar al contenido" (KAN-249): lleva el foco al <main> sin pasar por el
   * router (un href="#contenido" solo cambiaria la URL y no movería el foco).
   */
  saltarAlContenido(e: Event): void {
    e.preventDefault();
    const main = document.getElementById("contenido");
    main?.focus({ preventScroll: true });
    main?.scrollIntoView({ block: "start" });
  }

  ngOnInit(): void {
    void this.catalogo.cargarResumen();
  }

  buscar(): void {
    const q = this.busqueda.trim();
    void this.router.navigate(q ? ["/buscar"] : ["/catalogo"], { queryParams: q ? { q } : {} });
  }

  salir(): void {
    this.auth.salir();
    void this.router.navigateByUrl("/");
  }
}
