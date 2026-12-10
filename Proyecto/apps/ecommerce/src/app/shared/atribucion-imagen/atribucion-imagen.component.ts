import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { AtribucionImagen } from "../../core/models/catalogo.models";

// Atribucion de una foto ajena bajo la imagen (KAN-222). El texto sale tal
// cual de los datos: "Foto: <fuente> (<autor>) · <licencia>". La fuente es la
// real (p. ej. Open Food Facts, Jumbo.cl o Unsplash) y enlaza a urlFuente si
// existe; la licencia enlaza solo si trae licenciaUrl (las CC BY-SA, que exigen
// nombrar fuente, autor y licencia donde se ve la foto). El autor va solo si
// viene y es distinto de la fuente. Sin atribucion (foto propia) no muestra nada.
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
        @if (autor(); as autor) { <span class="autor"> ({{ autor }})</span> }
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
  /** El autor solo si viene y no repite la fuente (p. ej. autor "Jumbo.cl" con fuente "Jumbo.cl"). */
  readonly autor = computed(() => {
    const a = this.atribucion();
    const autor = a?.autor?.trim();
    return autor && autor.toLowerCase() !== a!.fuente.trim().toLowerCase() ? autor : null;
  });
}
