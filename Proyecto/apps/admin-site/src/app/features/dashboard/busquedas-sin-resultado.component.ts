import { Component, computed, input } from "@angular/core";
import { BusquedasSinResultado } from "../../core/models/dashboard.models";
import { formatoTasa } from "./dashboard.util";

// Panel "Búsquedas sin resultado" (KAN-223, KAN-220): lo que los compradores
// buscan y el catálogo no tiene. Lo usan el dashboard del editor de catálogo
// y el del administrador.
@Component({
  selector: "app-busquedas-sin-resultado",
  standalone: true,
  templateUrl: "./busquedas-sin-resultado.component.html",
  styleUrl: "./dashboard.component.css"
})
export class BusquedasSinResultadoComponent {
  readonly busquedas = input.required<BusquedasSinResultado>();
  readonly tasa = formatoTasa;
  readonly maxVeces = computed(() => Math.max(1, ...this.busquedas().terminos.map((t) => t.veces)));
}
