import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { ResultadoImportacionOfertas } from "../../core/proveedor/ofertas-proveedor.service";
import { detalleFila, ImportarOfertasComponent, textoProducto } from "./importar-ofertas.component";
import { MisProductosComponent } from "./productos.component";

const API = environment.apiUrl;

const SIMULACION: ResultadoImportacionOfertas = {
  simulacion: true,
  totalFilas: 3,
  resumen: { creadas: 1, actualizadas: 1, sinCambios: 0, errores: 1 },
  filas: [
    { fila: 2, sku: "ACE-0001", ean: null, producto: "Aceite vegetal", accion: "actualizar", ofertaId: 1, estado: "publicada", cambios: ["precio $12.990 -> $12.490", "cajas 40 -> 35"] },
    { fila: 3, sku: null, ean: "7801234567890", producto: "Arroz grado 1", accion: "crear", estado: "publicada", cambios: ["precio $21.990", "cajas sin cifra"] },
    { fila: 4, sku: "NO-EXISTE", ean: null, accion: "error", error: { codigo: "PRODUCTO_NO_EXISTE", mensaje: "No hay un producto con SKU NO-EXISTE en el catalogo de Cotizapp" } }
  ]
};
const APLICADA: ResultadoImportacionOfertas = {
  ...SIMULACION,
  simulacion: false,
  filas: SIMULACION.filas.map((f) => (f.accion === "crear" ? { ...f, ofertaId: 77 } : f))
};

const xlsx = (nombre = "ofertas.xlsx") => new File(["PK"], nombre);
const entrada = (archivo: File) => ({ files: [archivo], value: "" }) as unknown as HTMLInputElement;
const texto = (el: Element | null) => el?.textContent?.replace(/\s+/g, " ").trim() ?? "";

describe("Importar ofertas desde Excel (KAN-227)", () => {
  let ctrl: HttpTestingController;

  function montar() {
    TestBed.configureTestingModule({ imports: [ImportarOfertasComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(ImportarOfertasComponent);
    f.detectChanges();
    return f;
  }
  const boton = (el: HTMLElement, rotulo: string) =>
    Array.from(el.querySelectorAll("button")).find((b) => texto(b).startsWith(rotulo)) as HTMLButtonElement | undefined;

  afterEach(() => ctrl.verify());

  it("descarga la plantilla del backend", async () => {
    const f = montar();
    const click = spyOn(HTMLAnchorElement.prototype, "click");
    const p = f.componentInstance.descargarPlantilla();
    const req = ctrl.expectOne(`${API}/ofertas/importar/plantilla`);
    expect(req.request.method).toBe("GET");
    expect(req.request.responseType).toBe("blob");
    req.flush(new Blob(["PK"]));
    await p;
    expect(click).toHaveBeenCalled();
    expect(f.componentInstance.trabajando()).toBeNull();
  });

  it("simula primero: muestra el resultado fila a fila y no aplica hasta confirmar", async () => {
    const f = montar();
    const el = f.nativeElement as HTMLElement;
    expect(boton(el, "Simular")!.disabled).toBeTrue();
    f.componentInstance.onArchivo(entrada(xlsx()));
    f.detectChanges();
    expect(boton(el, "Simular")!.disabled).toBeFalse();

    boton(el, "Simular")!.click();
    const req = ctrl.expectOne(`${API}/ofertas/importar?simular=true`);
    expect(req.request.method).toBe("POST");
    expect((req.request.body as FormData).get("archivo")).toBeInstanceOf(File);
    req.flush(SIMULACION);
    await f.whenStable();
    f.detectChanges();

    expect(texto(el.querySelector(".resultado > .nota"))).toBe("Simulación: todavía no se guardó nada.");
    expect(Array.from(el.querySelectorAll(".resumen li")).map(texto)).toEqual(["1 por crear", "1 por actualizar", "0 sin cambios", "1 con error"]);
    const filas = Array.from(el.querySelectorAll("tbody tr")).map((tr) => Array.from(tr.querySelectorAll("td")).map(texto));
    expect(filas).toEqual([
      ["2", "Aceite vegetal · SKU ACE-0001", "Se actualiza", "precio $12.990 → $12.490 · cajas 40 → 35"],
      ["3", "Arroz grado 1 · EAN 7801234567890", "Se crea", "precio $21.990 · cajas sin cifra"],
      ["4", "SKU NO-EXISTE", "Error", "No hay un producto con SKU NO-EXISTE en el catalogo de Cotizapp"]
    ]);
    expect(boton(el, "Aplicar 2 cambios")!.disabled).toBeFalse();
    expect(texto(el.querySelector(".confirmar .nota"))).toBe("Las 1 filas con error se omitirán.");

    // Solo errores.
    (el.querySelector(".solo-errores input") as HTMLInputElement).click();
    f.detectChanges();
    expect(el.querySelectorAll("tbody tr").length).toBe(1);
  });

  it("aplicar envia simular=false, muestra lo guardado y avisa para recargar", async () => {
    const f = montar();
    const el = f.nativeElement as HTMLElement;
    const aplicados: ResultadoImportacionOfertas[] = [];
    f.componentInstance.aplicado.subscribe((r) => aplicados.push(r));
    f.componentInstance.onArchivo(entrada(xlsx()));
    const s = f.componentInstance.simular();
    ctrl.expectOne(`${API}/ofertas/importar?simular=true`).flush(SIMULACION);
    await s;
    f.detectChanges();

    boton(el, "Aplicar")!.click();
    ctrl.expectOne(`${API}/ofertas/importar?simular=false`).flush(APLICADA);
    await f.whenStable();
    f.detectChanges();
    expect(aplicados.length).toBe(1);
    expect(texto(el.querySelector(".mensaje.ok"))).toBe("Importación aplicada: 1 ofertas creadas y 1 actualizadas. 1 filas con error no se guardaron.");
    expect(boton(el, "Aplicar")).toBeUndefined();
    expect(texto(el.querySelector("tbody tr"))).toContain("Actualizada");
  });

  it("sin nada que guardar no deja aplicar", async () => {
    const f = montar();
    f.componentInstance.onArchivo(entrada(xlsx()));
    const s = f.componentInstance.simular();
    ctrl.expectOne(`${API}/ofertas/importar?simular=true`).flush({ ...SIMULACION, resumen: { creadas: 0, actualizadas: 0, sinCambios: 0, errores: 1 }, filas: [SIMULACION.filas[2]] });
    await s;
    f.detectChanges();
    expect(f.componentInstance.puedeAplicar()).toBeFalse();
    await f.componentInstance.aplicar();
    ctrl.expectNone(`${API}/ofertas/importar?simular=false`);
    expect(texto((f.nativeElement as HTMLElement).querySelector(".confirmar .nota"))).toBe("No hay nada que guardar.");
  });

  it("rechaza un archivo que no es .xlsx sin llamar al backend, y muestra el error de toda la carga", async () => {
    const f = montar();
    const el = f.nativeElement as HTMLElement;
    f.componentInstance.onArchivo(entrada(xlsx("ofertas.csv")));
    f.detectChanges();
    expect(f.componentInstance.archivo()).toBeNull();
    expect(texto(el.querySelector(".mensaje.error"))).toContain("debe ser una planilla Excel (.xlsx)");

    f.componentInstance.onArchivo(entrada(xlsx()));
    const s = f.componentInstance.simular();
    ctrl
      .expectOne(`${API}/ofertas/importar?simular=true`)
      .flush({ error: { code: "PLANTILLA_INVALIDA", message: "No se encontro la columna sku ni la columna ean" } }, { status: 400, statusText: "Bad Request" });
    await s;
    f.detectChanges();
    expect(texto(el.querySelector(".mensaje.error"))).toBe("No se encontro la columna sku ni la columna ean");
  });
});

// Funciones puras: no montan el componente, por eso van fuera del describe cuyo afterEach verifica el HttpTestingController.
describe("Importar ofertas desde Excel: textos (KAN-227)", () => {
  it("textos de producto y detalle", () => {
    expect(textoProducto({ producto: "Aceite", sku: "ACE-0001", ean: null })).toBe("Aceite · SKU ACE-0001");
    expect(textoProducto({ sku: null, ean: "780", producto: undefined })).toBe("EAN 780");
    expect(detalleFila({ fila: 2, sku: "A", ean: null, accion: "crear", cambios: ["precio $5.000"], aviso: "Se crea como borrador", revisionPrecio: true })).toBe(
      "precio $5.000 · Se crea como borrador · El precio por unidad supera el tope de la ficha: el equipo de Cotizapp lo revisará"
    );
  });
});

describe("Mis productos: Importar desde Excel (KAN-227)", () => {
  it("abre el panel y al aplicar recarga la lista de ofertas", async () => {
    TestBed.configureTestingModule({ imports: [MisProductosComponent], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(MisProductosComponent);
    f.detectChanges();
    ctrl.expectOne(`${API}/ofertas?pagina=1&tamano=100`).flush({ items: [], total: 0 });
    await f.whenStable();
    ctrl.expectOne(`${API}/ofertas/comparacion`).flush({ items: [] });
    await new Promise((r) => setTimeout(r));
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector("app-importar-ofertas")).toBeNull();

    const abrir = Array.from(el.querySelectorAll("button")).find((b) => texto(b) === "Importar desde Excel")!;
    abrir.click();
    f.detectChanges();
    expect(abrir.getAttribute("aria-expanded")).toBe("true");
    expect(el.querySelector("app-importar-ofertas")).not.toBeNull();

    // Aplicar dentro del panel -> GET /ofertas otra vez.
    const hijo = f.debugElement.query((d) => d.componentInstance instanceof ImportarOfertasComponent).componentInstance as ImportarOfertasComponent;
    hijo.aplicado.emit(APLICADA);
    ctrl.expectOne(`${API}/ofertas?pagina=1&tamano=100`).flush({ items: [], total: 0 });
    await f.whenStable();
    ctrl.expectOne(`${API}/ofertas/comparacion`).flush({ items: [] });
    ctrl.verify();
  });
});
