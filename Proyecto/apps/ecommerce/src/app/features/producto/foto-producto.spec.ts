import { ComponentFixture, TestBed } from "@angular/core/testing";
import { AtribucionImagen } from "../../core/models/catalogo.models";
import { AUMENTO_LUPA, FotoProductoComponent, lupaPermitida } from "./foto-producto.component";

const OFF: AtribucionImagen = {
  fuente: "Open Food Facts", autor: "contribuidor-off", licencia: "CC BY-SA 3.0",
  urlFuente: "https://world.openfoodfacts.org/product/1", licenciaUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.es"
};

/** Simula el entorno: con o sin mouse, con o sin "reducir movimiento". */
function entorno({ mouse = true, menosMovimiento = false } = {}) {
  spyOn(window, "matchMedia").and.callFake((consulta: string) => {
    const matches = consulta.includes("prefers-reduced-motion") ? menosMovimiento : mouse;
    return { matches, media: consulta } as MediaQueryList;
  });
}

describe("Foto de la ficha: lupa y vista ampliada", () => {
  let fixture: ComponentFixture<FotoProductoComponent>;
  let el: HTMLElement;

  function montar() {
    fixture = TestBed.createComponent(FotoProductoComponent);
    fixture.componentRef.setInput("url", "data:image/gif;base64,R0lGODlhAQABAAAAACw=");
    fixture.componentRef.setInput("nombre", "Bebida cola");
    fixture.componentRef.setInput("atribucion", OFF);
    el = fixture.nativeElement as HTMLElement;
    el.style.width = "400px";
    fixture.detectChanges();
  }

  const boton = () => el.querySelector<HTMLButtonElement>("button.foto")!;
  const foto = () => boton().querySelector("img")!;
  const dialogo = () => el.querySelector<HTMLDialogElement>("dialog")!;

  function moverMouse(fx: number, fy: number, pointerType = "mouse") {
    const caja = boton().getBoundingClientRect();
    boton().dispatchEvent(new PointerEvent("pointermove", {
      bubbles: true, pointerType, clientX: caja.left + caja.width * fx, clientY: caja.top + caja.height * fy
    }));
    fixture.detectChanges();
  }

  function tecla(key: string, shiftKey = false): KeyboardEvent {
    const evento = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
    (document.activeElement ?? dialogo()).dispatchEvent(evento);
    fixture.detectChanges();
    return evento;
  }

  afterEach(() => {
    if (dialogo()?.open) dialogo().close();
  });

  describe("lupa", () => {
    it("amplia la zona bajo el cursor y se va al salir", () => {
      entorno();
      montar();
      moverMouse(0.25, 0.75);
      expect(foto().style.transform).toBe(`scale(${AUMENTO_LUPA})`);
      expect(foto().style.transformOrigin).toBe("25% 75%");
      expect(boton().classList).toContain("con-lupa");

      boton().dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
      fixture.detectChanges();
      expect(foto().style.transform).toBe("");
      expect(boton().classList).not.toContain("con-lupa");
    });

    it("no se activa con el dedo ni en pantallas tactiles", () => {
      entorno({ mouse: false });
      montar();
      moverMouse(0.5, 0.5);
      expect(foto().style.transform).toBe("");
      moverMouse(0.5, 0.5, "touch");
      expect(foto().style.transform).toBe("");
    });

    it("no se activa con prefers-reduced-motion", () => {
      entorno({ menosMovimiento: true });
      montar();
      moverMouse(0.5, 0.5);
      expect(foto().style.transform).toBe("");
      expect(lupaPermitida()).toBeFalse();
    });
  });

  describe("vista ampliada", () => {
    beforeEach(() => {
      entorno();
      montar();
    });

    it("se abre al hacer clic en la foto: modal, con la foto grande, la atribucion CC BY-SA y el foco en Cerrar", () => {
      expect(dialogo().open).toBeFalse();
      boton().focus();
      boton().click();
      fixture.detectChanges();
      expect(dialogo().open).toBeTrue();
      expect(dialogo().getAttribute("aria-modal")).toBe("true");
      expect(dialogo().querySelector(".lienzo img")?.getAttribute("alt")).toBe("Bebida cola");
      expect(dialogo().textContent).toContain("Open Food Facts");
      expect(document.activeElement).toBe(dialogo().querySelector("button.cerrar"));
    });

    it("foto referencial (sin licenciaUrl): la vista ampliada muestra solo el nombre, sin atribucion", () => {
      fixture.componentRef.setInput("atribucion", { fuente: "Unsplash", autor: "John Vid", licencia: "Licencia Unsplash", urlFuente: "https://unsplash.com/photos/x" });
      boton().click();
      fixture.detectChanges();
      expect(dialogo().querySelector(".atribucion")).toBeNull();
      expect(dialogo().querySelector(".lienzo figcaption")!.textContent!.trim()).toBe("Bebida cola");
    });

    it("Escape la cierra y devuelve el foco a la foto", () => {
      boton().click();
      fixture.detectChanges();
      const evento = tecla("Escape");
      expect(evento.defaultPrevented).toBeTrue();
      expect(dialogo().open).toBeFalse();
      expect(document.activeElement).toBe(boton());
    });

    it("la X la cierra y devuelve el foco a la foto", () => {
      boton().click();
      fixture.detectChanges();
      dialogo().querySelector<HTMLButtonElement>("button.cerrar")!.click();
      fixture.detectChanges();
      expect(dialogo().open).toBeFalse();
      expect(document.activeElement).toBe(boton());
    });

    it("un clic fuera de la foto la cierra; un clic en la foto no", () => {
      boton().click();
      fixture.detectChanges();
      dialogo().querySelector<HTMLImageElement>(".lienzo img")!.click();
      expect(dialogo().open).toBeTrue();
      dialogo().click();
      fixture.detectChanges();
      expect(dialogo().open).toBeFalse();
      expect(document.activeElement).toBe(boton());
    });

    it("atrapa el foco: Tab y Shift+Tab no salen de la vista ampliada", () => {
      boton().click();
      fixture.detectChanges();
      const enfocables = Array.from(dialogo().querySelectorAll<HTMLElement>("button, a[href]"));
      const ultimo = enfocables.at(-1)!;
      ultimo.focus();
      expect(tecla("Tab").defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(enfocables[0]!);
      expect(tecla("Tab", true).defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(ultimo);
    });
  });
});
