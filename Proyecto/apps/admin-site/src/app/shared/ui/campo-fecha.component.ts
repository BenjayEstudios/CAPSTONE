import { ChangeDetectionStrategy, Component, OnChanges, SimpleChanges, input, output, signal } from "@angular/core";
import { isoATexto, textoAIso } from "./fechas";

// Campo de fecha en formato chileno (dd-mm-aaaa). El <input type="date">
// nativo muestra "mm/dd/yyyy" si el navegador esta en ingles; este campo
// escribe y muestra la fecha en es-CL y deja el calendario nativo detras del
// boton. Emite la fecha ISO ("AAAA-MM-DD"), o "" si se borra.
@Component({
  selector: "app-campo-fecha",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="campo">
      <input
        [id]="idCampo()"
        class="input"
        type="text"
        inputmode="numeric"
        placeholder="dd-mm-aaaa"
        maxlength="10"
        autocomplete="off"
        [value]="texto()"
        [disabled]="deshabilitado()"
        [attr.aria-invalid]="invalido() || null"
        (input)="escribir($any($event.target).value)"
        (blur)="confirmar()"
      />
      <button type="button" class="calendario" aria-label="Abrir calendario" [disabled]="deshabilitado()" (click)="abrir(nativo)">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2" />
          <path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      </button>
      <input #nativo class="nativo" type="date" tabindex="-1" aria-hidden="true" [value]="valor()" [min]="min() || null" [max]="max() || null"
        (change)="elegir($any($event.target).value)" />
    </div>
    @if (invalido()) { <small class="err">Usa el formato dd-mm-aaaa.</small> }
  `,
  styles: [
    `
      :host { display: block; }
      .campo { position: relative; display: flex; align-items: center; }
      .campo .input { flex: 1; padding-right: 2.5rem; }
      .calendario { position: absolute; right: 0.4rem; border: 0; background: transparent; color: var(--color-text-soft, #4d6f80); cursor: pointer; padding: 0.25rem; line-height: 0; }
      .nativo { position: absolute; right: 0; bottom: 0; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
      .err { color: var(--color-accent-2-600, #a63a2a); font-size: 12px; }
    `
  ]
})
export class CampoFechaComponent implements OnChanges {
  /** id del campo de texto, para el <label for>. */
  readonly idCampo = input.required<string>();
  /** Fecha ISO "AAAA-MM-DD" o "". */
  readonly valor = input<string>("");
  readonly min = input<string>("");
  readonly max = input<string>("");
  readonly deshabilitado = input(false);
  readonly cambio = output<string>();

  readonly texto = signal("");
  readonly invalido = signal(false);
  /** Ultima fecha conocida (la de afuera o la ultima emitida), para no emitir repetidos. */
  private ultimo = "";

  // Cuando el valor cambia desde afuera (filtros limpiados, fecha por defecto), se refleja en el texto.
  ngOnChanges(cambios: SimpleChanges): void {
    if (cambios["valor"]) {
      this.ultimo = this.valor();
      this.texto.set(isoATexto(this.valor()));
      this.invalido.set(false);
    }
  }

  escribir(t: string): void {
    this.texto.set(t);
    const iso = textoAIso(t);
    this.invalido.set(false);
    // Emite apenas el texto es una fecha completa y valida (o se borro).
    if (iso !== null && iso !== this.ultimo) {
      this.ultimo = iso;
      this.cambio.emit(iso);
    }
  }

  confirmar(): void {
    this.invalido.set(textoAIso(this.texto()) === null);
  }

  elegir(iso: string): void {
    this.texto.set(isoATexto(iso));
    this.invalido.set(false);
    this.ultimo = iso;
    this.cambio.emit(iso);
  }

  abrir(nativo: HTMLInputElement): void {
    try {
      nativo.showPicker();
    } catch {
      nativo.focus();
    }
  }
}
