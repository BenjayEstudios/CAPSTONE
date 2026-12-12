import { ViewportScroller } from "@angular/common";
import { Component } from "@angular/core";
import { fakeAsync, TestBed, tick } from "@angular/core/testing";
import { NavigationEnd, provideRouter, Router, Scroll, withInMemoryScrolling } from "@angular/router";
import { DesplazamientoAlNavegar, provideDesplazamientoAlNavegar, rutaSinQuery } from "./desplazamiento";

@Component({ standalone: true, template: "pagina" })
class PaginaComponent {}

describe("Scroll al navegar (KAN-249)", () => {
  let scroller: jasmine.SpyObj<ViewportScroller>;
  let posicion: [number, number];

  beforeEach(() => {
    posicion = [0, 0];
    scroller = jasmine.createSpyObj<ViewportScroller>("ViewportScroller", ["scrollToPosition", "scrollToAnchor", "getScrollPosition", "setHistoryScrollRestoration", "setOffset", "scrollToElement" as keyof ViewportScroller]);
    scroller.getScrollPosition.and.callFake(() => posicion);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [{ path: "", component: PaginaComponent }, { path: "catalogo", component: PaginaComponent }, { path: "producto/:id", component: PaginaComponent }],
          withInMemoryScrolling({ scrollPositionRestoration: "disabled" })
        ),
        provideDesplazamientoAlNavegar(),
        { provide: ViewportScroller, useValue: scroller }
      ]
    });
  });

  const scroll = (url: string, position: [number, number] | null = null, anchor: string | null = null) =>
    new Scroll(new NavigationEnd(1, url, url), position, anchor);

  it("rutaSinQuery separa la página de sus filtros", () => {
    expect(rutaSinQuery("/catalogo?categoria=8&pagina=2")).toBe("/catalogo");
    expect(rutaSinQuery("/producto/5#comparar")).toBe("/producto/5");
    expect(rutaSinQuery("/")).toBe("/");
    expect(rutaSinQuery("?x=1")).toBe("/");
  });

  it("deja la restauración del navegador en manual", () => {
    TestBed.inject(Router);
    TestBed.inject(DesplazamientoAlNavegar);
    expect(scroller.setHistoryScrollRestoration).toHaveBeenCalledWith("manual");
  });

  it("otra página sube; cambiar query params (filtros, página) no mueve", () => {
    const d = TestBed.inject(DesplazamientoAlNavegar);
    d.alDesplazar(scroll("/catalogo"));
    d.alDesplazar(scroll("/catalogo?categoria=8"));
    d.alDesplazar(scroll("/catalogo?categoria=8&pagina=2"));
    expect(scroller.scrollToPosition).not.toHaveBeenCalled();
    d.alDesplazar(scroll("/producto/5"));
    expect(scroller.scrollToPosition).toHaveBeenCalledOnceWith([0, 0]);
  });

  it("Atrás vuelve a la posición guardada, reintentando mientras la página crece", fakeAsync(() => {
    const d = TestBed.inject(DesplazamientoAlNavegar);
    d.alDesplazar(scroll("/producto/5"));
    // La pagina todavia no alcanza 1800 px: el primer intento queda corto.
    posicion = [0, 400];
    d.alDesplazar(scroll("/catalogo?categoria=8", [0, 1800]));
    expect(scroller.scrollToPosition).toHaveBeenCalledWith([0, 1800]);
    scroller.scrollToPosition.calls.reset();
    posicion = [0, 1800];
    tick(100);
    expect(scroller.scrollToPosition).toHaveBeenCalledOnceWith([0, 1800]);
    tick(1000);
    expect(scroller.scrollToPosition).toHaveBeenCalledTimes(1);
  }));

  it("deja de reintentar al navegar a otra página", fakeAsync(() => {
    const d = TestBed.inject(DesplazamientoAlNavegar);
    d.alDesplazar(scroll("/producto/5"));
    posicion = [0, 0];
    d.alDesplazar(scroll("/catalogo", [0, 1800]));
    d.alDesplazar(scroll("/carro"));
    scroller.scrollToPosition.calls.reset();
    tick(3000);
    expect(scroller.scrollToPosition).not.toHaveBeenCalled();
  }));

  it("con fragmento va al ancla; la primera navegación no mueve", () => {
    const d = TestBed.inject(DesplazamientoAlNavegar);
    d.alDesplazar(scroll("/"));
    expect(scroller.scrollToPosition).not.toHaveBeenCalled();
    d.alDesplazar(scroll("/producto/5#comparar", null, "comparar"));
    expect(scroller.scrollToAnchor).toHaveBeenCalledWith("comparar");
  });
});
