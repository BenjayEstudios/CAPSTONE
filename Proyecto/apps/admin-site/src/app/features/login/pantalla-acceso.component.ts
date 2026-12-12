import { ChangeDetectionStrategy, Component } from "@angular/core";
import { BRAND } from "../../core/config/brand";
import { MarcaComponent } from "../../shared/ui/marca.component";
import { OndasComponent } from "../../shared/ui/ondas.component";

// Marco "Laguna" de las pantallas sin sesion (login, recuperar y restablecer
// la contrasena): panel marino con ondas y sol a la izquierda y la tarjeta
// clara a la derecha, donde se proyecta el contenido. Los estilos del
// contenido de la tarjeta (titulo, formulario, mensajes) estan en acceso.css,
// que cada pantalla agrega a sus styleUrls.
@Component({
  selector: "app-pantalla-acceso",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MarcaComponent, OndasComponent],
  templateUrl: "./pantalla-acceso.component.html",
  styleUrl: "./pantalla-acceso.component.css"
})
export class PantallaAccesoComponent {
  readonly brand = BRAND;
}
