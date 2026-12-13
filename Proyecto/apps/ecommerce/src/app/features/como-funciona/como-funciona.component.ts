import { Component, computed, inject, OnInit, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { CatalogoService } from "../../core/catalogo/catalogo.service";
import { ProductoCatalogo } from "../../core/models/catalogo.models";
import { formatearClp, formatearEntero } from "../../shared/formato";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { SessionState } from "../../core/state/session.state";

/** 1248 -> "1.248"; 34000 -> "34 mil" (como los contadores del mockup). */
export function contador(n: number): string {
  return n >= 10_000 ? `${formatearEntero(Math.round(n / 1000))} mil` : formatearEntero(n);
}

// "Como funciona" (/como-funciona, desde el 2026-12-12 "tienda en portada"):
// la bienvenida que antes era / (KAN-89), sin cambios de contenido. Propuesta
// de valor con las cifras reales, como funciona, que gana cada perfil
// (comprador y distribuidor) y "Mayor diferencia de precio hoy" como prueba
// con datos de hoy. La portada (/) ahora es la tienda, con una franja delgada
// que enlaza aqui.
@Component({
  selector: "app-como-funciona",
  standalone: true,
  imports: [CargandoComponent, RouterLink],
  templateUrl: "./como-funciona.component.html",
  styleUrl: "./como-funciona.component.css"
})
export class ComoFuncionaComponent implements OnInit {
  private readonly catalogo = inject(CatalogoService);
  private readonly router = inject(Router);
  readonly session = inject(SessionState);

  readonly resumen = this.catalogo.resumen;
  readonly categorias = computed(() =>
    (this.resumen()?.categorias ?? []).filter((c) => c.productos > 0).map((c) => ({ ...c, hijos: c.hijos.filter((h) => h.productos > 0) }))
  );
  readonly diferencias = signal<ProductoCatalogo[] | null>(null);
  readonly errorDiferencias = signal(false);
  readonly clp = formatearClp;
  readonly contador = contador;
  /** Busqueda de ejemplo: un producto que en el seed tiene ofertas. */
  readonly ejemplo = "arroz";

  ngOnInit(): void {
    void this.catalogo.cargarResumen();
    void this.cargarDiferencias();
  }

  async cargarDiferencias(): Promise<void> {
    this.errorDiferencias.set(false);
    try {
      this.diferencias.set(await this.catalogo.mayorDiferencia(5));
    } catch {
      this.errorDiferencias.set(true);
    }
  }

  buscarEjemplo(): void {
    void this.router.navigate(["/buscar"], { queryParams: { q: this.ejemplo } });
  }
}
