import { Component, inject } from "@angular/core";
import { Title } from "@angular/platform-browser";
import { RouterOutlet } from "@angular/router";
import { BRAND } from "./core/config/brand";
import { SessionState } from "./core/state/session.state";
import { CargandoComponent } from "./shared/ui/cargando.component";

@Component({
  selector: "app-root",
  standalone: true,
  imports: [CargandoComponent, RouterOutlet],
  templateUrl: "./app.component.html",
  styleUrl: "./app.component.css"
})
export class AppComponent {
  readonly session = inject(SessionState);

  constructor() {
    inject(Title).setTitle(`${BRAND.nombre} · ${BRAND.producto}`);
  }
}
