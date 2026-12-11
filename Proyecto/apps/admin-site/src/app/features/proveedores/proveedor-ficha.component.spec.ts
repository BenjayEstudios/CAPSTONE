import { DOCUMENT } from "@angular/common";
import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap, provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { DocumentoProveedor, ProveedorFicha } from "../../core/models/proveedores.models";
import { ProveedorFichaComponent } from "./proveedor-ficha.component";

const base = environment.apiUrl;

const doc = (id: string, tipo: DocumentoProveedor["tipo"], revisionEstado: DocumentoProveedor["revisionEstado"]): DocumentoProveedor => ({
  id, proveedorId: "7", tipo, url: "https://ejemplo.test/doc.pdf", venceEn: null, vigencia: "al_dia", revisionEstado,
  motivoRechazo: null, revisadoPor: null, revisadoEn: null
});

const FICHA: ProveedorFicha = {
  id: "7", razonSocial: "Distribuidora Prueba Ltda.", nombreFantasia: "Prueba Foods", rut: "76555444-6", giro: null,
  emailContacto: null, telefono: null, estado: "en_revision", comisionPct: null, banco: null, cuentaBancaria: null,
  creadaEn: "2026-12-10T12:00:00Z",
  // La vigencia tiene una version anterior (rechazada) y la vigente, pendiente.
  documentos: [doc("1", "carpeta_tributaria", "aprobado"), doc("2", "vigencia", "rechazado"), doc("5", "vigencia", "pendiente")],
  requisitos: { documentosFaltantes: ["resolucion_sanitaria", "vigencia"], puedeAprobar: false }
};

// KAN-259: ficha del proveedor en admin-site (KAN-115): ver el archivo y que falta para aprobar.
describe("Ficha del proveedor (KAN-115, KAN-259)", () => {
  let http: HttpTestingController;

  function montar(ficha: ProveedorFicha = FICHA) {
    TestBed.configureTestingModule({
      imports: [ProveedorFichaComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: "7" }) } } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(ProveedorFichaComponent);
    f.detectChanges();
    http.expectOne(`${base}/proveedores/7`).flush(ficha);
    f.detectChanges();
    return f;
  }
  const texto = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
  const botonesVer = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>("button.ver-doc"));

  afterEach(() => http.verify());

  it("resume que falta para aprobar y deja Aprobar deshabilitado con la explicacion", () => {
    const el = montar().nativeElement as HTMLElement;
    expect(texto(el.querySelector("[data-testid='requisitos']"))).toContain(
      "Para aprobar faltan: Resolución sanitaria (sin subir), Vigencia (pendiente de revisión)."
    );
    const aprobar = Array.from(el.querySelectorAll<HTMLButtonElement>("button")).find((b) => texto(b) === "Aprobar proveedor")!;
    expect(aprobar.disabled).toBeTrue();
    expect(aprobar.getAttribute("aria-describedby")).toBe("aprobar-deshabilitado");
    expect(texto(el.querySelector("#aprobar-deshabilitado"))).toContain("faltan Resolución sanitaria (sin subir), Vigencia (pendiente de revisión)");
    // La vigencia rechazada es una version anterior.
    expect(el.querySelectorAll(".badge.anterior").length).toBe(1);
  });

  it("con los tres aprobados, Aprobar queda habilitado y no hay resumen de faltantes", () => {
    const el = montar({
      ...FICHA,
      documentos: [doc("1", "carpeta_tributaria", "aprobado"), doc("3", "resolucion_sanitaria", "aprobado"), doc("5", "vigencia", "aprobado")],
      requisitos: { documentosFaltantes: [], puedeAprobar: true }
    }).nativeElement as HTMLElement;
    expect(texto(el.querySelector("[data-testid='requisitos']"))).toContain("Cumple todos los requisitos documentales");
    const aprobar = Array.from(el.querySelectorAll<HTMLButtonElement>("button")).find((b) => texto(b) === "Aprobar proveedor")!;
    expect(aprobar.disabled).toBeFalse();
    expect(el.querySelector("#aprobar-deshabilitado")).toBeNull();
  });

  it("Ver documento baja el archivo con el token y lo abre en otra pestaña; no enlaza la URL publica", () => {
    const f = montar();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector("a[href='https://ejemplo.test/doc.pdf']")).toBeNull();
    const abrir = spyOn(TestBed.inject(DOCUMENT).defaultView!, "open").and.returnValue(null);
    spyOn(URL, "createObjectURL").and.returnValue("blob:doc-5");
    const ver = botonesVer(el);
    expect(ver.length).toBe(3);
    expect(texto(ver[2]!)).toBe("Ver documento");
    ver[2]!.click();
    const req = http.expectOne(`${base}/proveedores/7/documentos/5/archivo`);
    expect(req.request.responseType).toBe("blob");
    req.flush(new Blob(["%PDF"], { type: "application/pdf" }));
    expect(abrir).toHaveBeenCalledWith("blob:doc-5", "_blank", "noopener");
  });

  it("un documento sin archivo (dato de ejemplo) muestra el 404 junto al documento", async () => {
    const f = montar();
    const abrir = spyOn(TestBed.inject(DOCUMENT).defaultView!, "open");
    botonesVer(f.nativeElement)[0]!.click();
    const cuerpo = new Blob([JSON.stringify({ error: { code: "ARCHIVO_NO_DISPONIBLE", message: "x" } })], { type: "application/json" });
    http.expectOne(`${base}/proveedores/7/documentos/1/archivo`).flush(cuerpo, { status: 404, statusText: "Not Found" });
    // El codigo se lee del Blob (asincrono).
    await new Promise((r) => setTimeout(r, 20));
    f.detectChanges();
    expect(abrir).not.toHaveBeenCalled();
    const primero = f.nativeElement.querySelectorAll("article.doc")[0] as HTMLElement;
    expect(texto(primero.querySelector(".error-ver"))).toBe("Este documento no tiene archivo (dato de ejemplo).");
    expect(f.componentInstance.viendo()).toBeNull();
  });
});
