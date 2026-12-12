import { Injectable, signal } from "@angular/core";

// Si el carro lateral (CarroDrawerComponent, en el shell) esta abierto. Lo
// abren el boton del carro de la cabecera y el aviso "Ver carro" de la ficha;
// el propio panel lo cierra (X, Esc, clic en el fondo o al navegar).
@Injectable({ providedIn: "root" })
export class CarroDrawerState {
  readonly abierto = signal(false);

  abrir(): void {
    this.abierto.set(true);
  }

  cerrar(): void {
    this.abierto.set(false);
  }
}
