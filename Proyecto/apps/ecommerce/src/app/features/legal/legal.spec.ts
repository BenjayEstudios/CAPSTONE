import { provideHttpClient } from "@angular/common/http";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { Type } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { AppComponent } from "../../app.component";
import { routes } from "../../app.routes";
import { RegistroComponent } from "../cuenta/registro.component";
import { VenderComponent } from "../cuenta/vender.component";

const texto = (el: Element) => el.textContent!.replace(/\s+/g, " ").trim();
const enlaces = (el: Element) => Array.from(el.querySelectorAll<HTMLAnchorElement>("a")).map((a) => [texto(a), a.getAttribute("href")]);

describe("Privacidad, Términos y 404 (KAN-247)", () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()] });
  });

  async function ir(url: string) {
    const h = await RouterTestingHarness.create();
    await h.navigateByUrl(url);
    h.detectChanges();
    return h;
  }

  it("una URL inexistente muestra la 404 con enlaces al inicio y al catálogo, sin redirigir", async () => {
    const h = await ir("/xyz/abc");
    const el = h.routeNativeElement!;
    expect(texto(el.querySelector("h1")!)).toBe("No encontramos esta página");
    expect(texto(el)).toContain("/xyz/abc");
    expect(enlaces(el)).toEqual([["Ir al inicio", "/"], ["Ver el catálogo", "/catalogo"]]);
    expect(document.title).toBe("Página no encontrada · Cotizapp");
  });

  it("/privacidad: borrador, Ley 21.719, pasarela y agregados anónimos, con enlace a Términos", async () => {
    const h = await ir("/privacidad");
    const el = h.routeNativeElement!;
    const t = texto(el);
    expect(texto(el.querySelector("h1")!)).toBe("Política de privacidad");
    expect(texto(el.querySelector(".borrador")!)).toContain("Borrador para la demo.");
    expect(t).toContain("Ley 21.719");
    expect(t).toContain("nunca pasan por Cotizapp");
    expect(t).toContain("agregados y anónimos");
    expect(enlaces(el)).toContain(["Términos y condiciones", "/terminos"]);
    expect(document.title).toBe("Política de privacidad · Cotizapp");
  });

  it("/terminos: borrador, compradores y distribuidores (datos suyos, 6 meses de gracia), con enlace a Privacidad", async () => {
    const h = await ir("/terminos");
    const el = h.routeNativeElement!;
    const t = texto(el);
    expect(texto(el.querySelector("h1")!)).toBe("Términos y condiciones");
    expect(texto(el.querySelector(".borrador")!)).toContain("Borrador para la demo.");
    expect(Array.from(el.querySelectorAll("h2")).map(texto)).toEqual(["Qué es Cotizapp", "Para compradores", "Para distribuidores", "Datos personales"]);
    expect(t).toContain("Tus datos son tuyos.");
    expect(t).toContain("6 meses de gracia");
    expect(t).toContain("exportar tus datos y pedir que se borren");
    expect(enlaces(el)).toContain(["Política de privacidad", "/privacidad"]);
  });

  it("el pie enlaza la tienda (portada), Cómo funciona, Términos y Privacidad", () => {
    const f = TestBed.createComponent(AppComponent);
    f.detectChanges();
    const pie = (f.nativeElement as HTMLElement).querySelector("footer")!;
    expect(enlaces(pie)).toEqual([["Tienda", "/"], ["Catálogo", "/catalogo"], ["Cómo funciona", "/como-funciona"], ["Vender en Cotizapp", "/vender"], ["Términos", "/terminos"], ["Privacidad", "/privacidad"]]);
  });

  const formularios: Array<[string, Type<unknown>]> = [["registro", RegistroComponent], ["vender", VenderComponent]];
  for (const [nombre, componente] of formularios) {
    it(`/${nombre} avisa que al enviar se aceptan Términos y Privacidad`, () => {
      const f = TestBed.createComponent(componente);
      f.detectChanges();
      const linea = (f.nativeElement as HTMLElement).querySelector(".legal-form")!;
      expect(texto(linea)).toContain("aceptas los Términos y condiciones y la Política de privacidad");
      expect(enlaces(linea)).toEqual([["Términos y condiciones", "/terminos"], ["Política de privacidad", "/privacidad"]]);
    });
  }
});
