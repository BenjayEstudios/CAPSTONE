import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import { etiquetaMes, mesesHasta } from "./fechas";

// Selector de mes en espanol ("diciembre 2026"). Reemplaza al <input
// type="month"> nativo, que el navegador muestra en su idioma ("December 2026").
@Component({
  selector: "app-selector-mes",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <select [id]="idCampo()" class="input" (change)="cambio.emit($any($event.target).value)">
      @for (m of opciones(); track m.valor) {
        <option [value]="m.valor" [selected]="m.valor === valor()">{{ m.etiqueta }}</option>
      }
    </select>
  `,
  styles: [`:host { display: inline-block; } select { text-transform: capitalize; }`]
})
export class SelectorMesComponent {
  /** id del <select>, para el <label for>. */
  readonly idCampo = input.required<string>();
  /** Mes elegido, "AAAA-MM". */
  readonly valor = input.required<string>();
  /** Ultimo mes que se puede elegir, "AAAA-MM". */
  readonly max = input.required<string>();
  /** Cuantos meses hacia atras ofrece. */
  readonly cantidad = input(24);
  readonly cambio = output<string>();

  readonly opciones = computed(() => {
    const meses = mesesHasta(this.max(), this.cantidad());
    // Si el valor actual quedo fuera del rango, igual se muestra.
    if (this.valor() && !meses.includes(this.valor())) meses.push(this.valor());
    return meses.map((m) => ({ valor: m, etiqueta: etiquetaMes(m) ?? m }));
  });
}
