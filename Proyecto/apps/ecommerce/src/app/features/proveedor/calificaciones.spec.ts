import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { CalificacionesRecibidas, CalificacionRecibida } from "../../core/proveedor/calificaciones-proveedor.service";
import { CalificacionesProveedorComponent, estrellas, filasDistribucion, textoPorcentaje, textoPromedio } from "./calificaciones.component";
import { PESTANAS_PROVEEDOR } from "./panel-proveedor.component";

const API = environment.apiUrl;
const url = (pagina: number) => `${API}/calificaciones/recibidas?pagina=${pagina}&tamano=20`;

const calif = (id: number, extra: Partial<CalificacionRecibida> = {}): CalificacionRecibida => ({
  id, ordenEnvioId: id + 10, ordenCodigo: `CM-${10000 + id}`, cliente: "El Fogón", puntaje: 5, comentario: null, creadaEn: "2026-10-15T14:45:00.000Z", ...extra
});
const ITEMS = [
  calif(15),
  calif(1, { comentario: "Llegó todo antes de la hora de corte y bien embalado.", creadaEn: "2026-10-08T14:15:00.000Z" }),
  calif(13, { cliente: "Dulce Hogar", puntaje: 4, comentario: "Faltó una botella; la repusieron al día siguiente.", creadaEn: "2026-10-01T19:10:00.000Z" })
];
const respuesta = (extra: Partial<CalificacionesRecibidas> = {}): CalificacionesRecibidas => ({
  resumen: { promedio: 4.45, cantidad: 11, distribucion: { "1": 0, "2": 1, "3": 0, "4": 3, "5": 7 } },
  entregasATiempoPct: 96.5, items: ITEMS, total: 3, pagina: 1, tamano: 20, ...extra
});

describe("Calificaciones recibidas en el panel del proveedor (KAN-246)", () => {
  let ctrl: HttpTestingController;

  async function montar(r: CalificacionesRecibidas | null = respuesta()) {
    TestBed.configureTestingModule({ imports: [CalificacionesProveedorComponent], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(CalificacionesProveedorComponent);
    f.detectChanges();
    const req = ctrl.expectOne(url(1));
    if (r) req.flush(r);
    else req.flush({ error: { code: "ERROR_INTERNO" } }, { status: 500, statusText: "x" });
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  const texto = (el: Element) => el.textContent!.replace(/\s+/g, " ").trim();

  it("es una pestaña del panel", () => {
    expect(PESTANAS_PROVEEDOR.find((p) => p.ruta === "/proveedor/calificaciones")?.etiqueta).toBe("Calificaciones");
  });

  it("resumen: promedio, cantidad, % de entregas a tiempo y distribución de 5 a 1", async () => {
    const f = await montar();
    const el = f.nativeElement as HTMLElement;
    expect(texto(el.querySelector("h2")!)).toContain("11 calificaciones");
    expect(texto(el.querySelector(".promedio .valor")!)).toBe("4,45");
    expect(texto(el.querySelector(".promedio")!)).toContain("promedio de 5, con 11 calificaciones");
    expect(texto(el.querySelector(".a-tiempo .valor")!)).toBe("96,5 %");
    expect(texto(el.querySelector(".a-tiempo")!)).toContain("de entregas a tiempo");

    const filas = Array.from(el.querySelectorAll(".distribucion tbody tr"));
    expect(filas.map((tr) => [texto(tr.querySelector("th")!), texto(tr.querySelector(".num")!)])).toEqual([
      ["5 ★estrellas", "7"], ["4 ★estrellas", "3"], ["3 ★estrellas", "0"], ["2 ★estrellas", "1"], ["1 ★estrella", "0"]
    ]);
    // La barra de 5 estrellas: 7 de 11 = 64 %.
    expect((filas[0]!.querySelector(".barra span") as HTMLElement).style.width).toBe("64%");
    expect(el.querySelector(".distribucion caption")).not.toBeNull();
  });

  it("lista: estrellas, cliente, folio, fecha y comentario, de la más nueva a la más antigua", async () => {
    const f = await montar();
    const items = Array.from((f.nativeElement as HTMLElement).querySelectorAll(".lista li"));
    expect(items).toHaveSize(3);
    expect(items[0]!.querySelector(".estrellas")!.getAttribute("aria-label")).toBe("5 de 5 estrellas");
    expect(texto(items[0]!)).toContain("El Fogón");
    expect(texto(items[0]!)).toContain("CM-10015 · 15 oct 2026");
    expect(texto(items[0]!)).toContain("Sin comentario.");
    expect(texto(items[1]!)).toContain("Llegó todo antes de la hora de corte y bien embalado.");
    expect(texto(items[2]!.querySelector(".estrellas")!)).toBe("★★★★☆");
    expect(texto(items[2]!)).toContain("Dulce Hogar");
    expect((f.nativeElement as HTMLElement).querySelector(".mas")).toBeNull();
  });

  it("con más de una página, Ver más agrega la siguiente sin repetir", async () => {
    const f = await montar(respuesta({ items: [ITEMS[0]!], total: 21 }));
    const el = f.nativeElement as HTMLElement;
    expect(texto(el.querySelector(".mas")!)).toContain("1 de 21");
    el.querySelector<HTMLButtonElement>(".mas button")!.click();
    ctrl.expectOne(url(2)).flush(respuesta({ items: [ITEMS[0]!, ITEMS[1]!], total: 21, pagina: 2 }));
    await f.whenStable();
    f.detectChanges();
    expect(el.querySelectorAll(".lista li")).toHaveSize(2);
    expect(texto(el.querySelector(".mas")!)).toContain("2 de 21");
  });

  it("si falla Ver más, avisa y deja el botón", async () => {
    const f = await montar(respuesta({ items: [ITEMS[0]!], total: 21 }));
    const el = f.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>(".mas button")!.click();
    ctrl.expectOne(url(2)).flush({}, { status: 500, statusText: "x" });
    await f.whenStable();
    f.detectChanges();
    expect(texto(el.querySelector(".mas [role=alert]")!)).toContain("No pudimos cargar más");
    expect(el.querySelector<HTMLButtonElement>(".mas button")!.disabled).toBeFalse();
  });

  it("sin calificaciones muestra el vacío", async () => {
    const f = await montar(respuesta({ resumen: { promedio: null, cantidad: 0, distribucion: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 } }, items: [], total: 0 }));
    const el = f.nativeElement as HTMLElement;
    expect(texto(el.querySelector(".vacio")!)).toContain("Todavía no tienes calificaciones");
    expect(el.querySelector(".resumen")).toBeNull();
  });

  it("si falla la carga, avisa y Reintentar vuelve a pedirla", async () => {
    const f = await montar(null);
    const el = f.nativeElement as HTMLElement;
    expect(texto(el.querySelector(".mensaje.error")!)).toContain("No pudimos cargar tus calificaciones.");
    el.querySelector<HTMLButtonElement>(".mensaje.error button")!.click();
    ctrl.expectOne(url(1)).flush(respuesta());
    await f.whenStable();
    f.detectChanges();
    expect(el.querySelector(".mensaje.error")).toBeNull();
    expect(texto(el.querySelector(".promedio .valor")!)).toBe("4,45");
  });

  it("sin % de entregas a tiempo no lo muestra", async () => {
    const f = await montar(respuesta({ entregasATiempoPct: null }));
    expect((f.nativeElement as HTMLElement).querySelector(".a-tiempo")).toBeNull();
  });

  it("funciones de formato", () => {
    expect(textoPromedio(4.67)).toBe("4,67");
    expect(textoPromedio(5)).toBe("5");
    expect(textoPromedio(null)).toBe("—");
    expect(textoPorcentaje(96.5)).toBe("96,5 %");
    expect(textoPorcentaje(null)).toBeNull();
    expect(estrellas(4.45)).toBe("★★★★☆");
    expect(estrellas(0)).toBe("☆☆☆☆☆");
    expect(estrellas(9)).toBe("★★★★★");
    expect(filasDistribucion({ promedio: null, cantidad: 0, distribucion: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 } }).map((d) => d.pct)).toEqual([0, 0, 0, 0, 0]);
  });
});
