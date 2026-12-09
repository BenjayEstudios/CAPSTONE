import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { AtribucionImagen } from "../../core/models/catalogo.models";

// Atribucion de una foto ajena bajo la imagen (KAN-222). Las fotos de Open
// Food Facts son CC BY-SA 3.0: la licencia exige nombrar la fuente, el autor
// y la licencia donde se ve la foto. Sin atribucion (foto propia) no muestra
// nada. Ej.: "Foto: Open Food Facts (autor) · CC BY-SA 3.0", con enlaces.
@Component({
  selector: "app-atribucion-imagen",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (atribucion(); as a) {
      <small class="atribucion">
        Foto:
        @if (a.urlFuente) {
          <a [href]="a.urlFuente" target="_blank" rel="noopener noreferrer">{{ a.fuente }}</a>
        } @else {
          {{ a.fuente }}
        }
        @if (a.autor) { <span class="autor"> ({{ a.autor }})</span> }
        ·
        @if (a.licenciaUrl) {
          <a [href]="a.licenciaUrl" target="_blank" rel="noopener noreferrer license">{{ a.licencia }}</a>
        } @else {
          {{ a.licencia }}
        }
      </small>
    }
  `,
  styles: `
    .atribucion { display: block; font-size: 11.5px; line-height: 1.4; color: var(--color-text-soft); margin-top: 4px; }
    .atribucion a { color: inherit; text-decoration: underline; }
  `
})
export class AtribucionImagenComponent {
  readonly atribucion = input<AtribucionImagen | null | undefined>(null);
}
