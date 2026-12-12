import { Component, inject } from "@angular/core";
import { Router, RouterLink } from "@angular/router";

// Ruta comodin (KAN-247): antes una URL inexistente redirigia a la portada
// sin avisar. Ahora dice que la pagina no existe y ofrece el inicio y el
// catalogo. La URL queda como la escribio el usuario.
@Component({
  selector: "app-no-encontrada",
  standalone: true,
  imports: [RouterLink],
  styleUrl: "./legal.css",
  template: `
    <section class="contenedor no-encontrada" aria-labelledby="titulo-404">
      <p class="codigo" aria-hidden="true">404</p>
      <h1 id="titulo-404">No encontramos esta página</h1>
      <p>La dirección <code>{{ url }}</code> no existe o cambió. Puedes volver al inicio o buscar en el catálogo.</p>
      <div class="acciones">
        <a routerLink="/" class="btn btn-primary">Ir al inicio</a>
        <a routerLink="/catalogo" class="btn btn-secondary">Ver el catálogo</a>
      </div>
    </section>
  `
})
export class NoEncontradaComponent {
  readonly url = inject(Router).url;
}
