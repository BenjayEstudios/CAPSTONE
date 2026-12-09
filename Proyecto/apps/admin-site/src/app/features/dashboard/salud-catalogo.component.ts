import { Component, computed, input } from "@angular/core";
import { RouterLink } from "@angular/router";
import { SaludCatalogo } from "../../core/models/dashboard.models";
import { ETIQUETA_PROBLEMA } from "./dashboard.util";

// Panel "Salud del catálogo" (KAN-113): lo comparten el dashboard del
// administrador y el del editor de catálogo (KAN-223).
@Component({
  selector: "app-salud-catalogo",
  standalone: true,
  imports: [RouterLink],
  templateUrl: "./salud-catalogo.component.html",
  styleUrl: "./dashboard.component.css"
})
export class SaludCatalogoComponent {
  readonly salud = input.required<SaludCatalogo>();
  readonly etiquetaProblema = ETIQUETA_PROBLEMA;
  readonly total = computed(() => {
    const s = this.salud();
    return s.sinImagen + s.sinOfertas + s.duplicadas;
  });
}
