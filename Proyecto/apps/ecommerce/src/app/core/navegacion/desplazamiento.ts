import { ViewportScroller } from "@angular/common";
import { EnvironmentProviders, inject, Injectable, makeEnvironmentProviders, ENVIRONMENT_INITIALIZER } from "@angular/core";
import { Router, Scroll } from "@angular/router";

/** "/catalogo?categoria=8#x" -> "/catalogo": lo que distingue una pagina de otra. */
export function rutaSinQuery(url: string): string {
  return url.split(/[?#]/)[0] || "/";
}

/** Reintentos al restaurar: el contenido de la pagina puede llegar despues (HTTP). */
const INTENTOS_RESTAURAR = 20;
const ESPERA_RESTAURAR_MS = 100;

// Scroll al navegar (KAN-249). El router lo emite como evento Scroll
// (withInMemoryScrolling con la restauracion "disabled": Angular no mueve
// nada y lo decide esta clase):
// - Atras/Adelante: vuelve a la posicion guardada, reintentando mientras la
//   pagina crece (el catalogo, por ejemplo, carga por HTTP).
// - Cambio de pagina (otro path): arriba.
// - Mismo path con otros query params (filtros, paginas, orden): no se mueve.
@Injectable({ providedIn: "root" })
export class DesplazamientoAlNavegar {
  private readonly router = inject(Router);
  private readonly scroller = inject(ViewportScroller);
  private rutaAnterior: string | null = null;
  private restaurando: ReturnType<typeof setTimeout> | null = null;

  iniciar(): void {
    // Sin esto el navegador tambien restaura por su cuenta y pelean.
    this.scroller.setHistoryScrollRestoration("manual");
    this.router.events.subscribe((e) => {
      if (e instanceof Scroll) this.alDesplazar(e);
    });
  }

  alDesplazar(e: Scroll): void {
    const ev = e.routerEvent;
    const ruta = rutaSinQuery("urlAfterRedirects" in ev ? ev.urlAfterRedirects : ev.url);
    const otraPagina = this.rutaAnterior !== null && ruta !== this.rutaAnterior;
    this.rutaAnterior = ruta;
    this.cancelarRestauracion();
    if (e.position) this.restaurar(e.position);
    else if (e.anchor) this.scroller.scrollToAnchor(e.anchor);
    else if (otraPagina) this.scroller.scrollToPosition([0, 0]);
  }

  private restaurar([x, y]: [number, number]): void {
    let intentos = 0;
    const paso = () => {
      this.scroller.scrollToPosition([x, y]);
      this.restaurando = null;
      if (Math.abs(this.scroller.getScrollPosition()[1] - y) > 2 && ++intentos < INTENTOS_RESTAURAR) {
        this.restaurando = setTimeout(paso, ESPERA_RESTAURAR_MS);
      }
    };
    paso();
  }

  private cancelarRestauracion(): void {
    if (this.restaurando !== null) clearTimeout(this.restaurando);
    this.restaurando = null;
  }
}

/** Va junto a withInMemoryScrolling({ scrollPositionRestoration: "disabled" }) en provideRouter. */
export function provideDesplazamientoAlNavegar(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: ENVIRONMENT_INITIALIZER, multi: true, useValue: () => inject(DesplazamientoAlNavegar).iniciar() }
  ]);
}
