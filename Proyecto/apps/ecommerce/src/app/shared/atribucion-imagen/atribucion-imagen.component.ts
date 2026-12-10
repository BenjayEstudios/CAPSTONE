import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { AtribucionImagen } from "../../core/models/catalogo.models";

// Atribucion de una foto ajena bajo la imagen (KAN-222). Solo se muestra
// cuando la licencia la exige, es decir, cuando trae licenciaUrl (las CC BY-SA
// de Open Food Facts piden nombrar fuente, autor y licencia donde se ve la
// foto). Las fotos referenciales (Jumbo.cl, Unsplash) no traen licenciaUrl y
// no muestran nada, igual que una foto propia sin atribucion. El texto sale de
// los datos: "Foto: <fuente> (<autor>) · <licencia>", con la fuente enlazada a
// urlFuente si existe y el autor solo si es distinto de la fuente.
@Component({
  selector: "app-atribucion-imagen",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (exigida(); as a) {
      <small class="atribucion">
        Foto:
        @if (a.urlFuente) {
          <a [href]="a.urlFuente" target="_blank" rel="noopener noreferrer">{{ a.fuente }}</a>
        } @else {
          {{ a.fuente }}
        }
        @if (autor(); as autor) { <span class="autor"> ({{ autor }})</span> }
        ·
        <a [href]="a.licenciaUrl" target="_blank" rel="noopener noreferrer license">{{ a.licencia }}</a>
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
  /** La atribucion solo si su licencia la exige (trae licenciaUrl); si no, null y no se muestra. */
  readonly exigida = computed(() => {
    const a = this.atribucion();
    return a?.licenciaUrl ? a : null;
  });
  /** El autor solo si viene y no repite la fuente (p. ej. autor "Jumbo.cl" con fuente "Jumbo.cl"). */
  readonly autor = computed(() => {
    const a = this.atribucion();
    const autor = a?.autor?.trim();
    return autor && autor.toLowerCase() !== a!.fuente.trim().toLowerCase() ? autor : null;
  });
}
