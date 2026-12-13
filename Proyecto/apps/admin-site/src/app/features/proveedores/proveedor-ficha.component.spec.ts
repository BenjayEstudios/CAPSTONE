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
  emailContacto: null, telefono: null, estado: "en_revision", comisionPct: null, banco: "BancoEstado", cuentaBancaria: "12345678", tipoCuentaBancaria: "vista",
  creadaEn: "2026-12-10T12:00:00Z",
  // La vigencia tiene una version anterior (rechazada) y la vigente, pendiente.
  documentos: [doc("1", "inicio_actividades", "aprobado"), doc("2", "vigencia", "rechazado"), doc("5", "vigencia", "pendiente")],
  requisitos: { documentosFaltantes: ["resolucion_sanitaria", "vigencia"], puedeAprobar: false }
};

// Ficha del proveedor en admin-site (KAN-115, KAN-259; reordenada el 2026-12-12).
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
  const tarjetas = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>(".checklist > li"));
  const boton = (el: Element, etiqueta: string) => Array.from(el.querySelectorAll<HTMLButtonElement>("button")).find((b) => texto(b) === etiqueta)!;
  const botonesVer = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>("button.ver-doc"));

  afterEach(() => http.verify());

  it("datos de la empresa con banco, tipo de cuenta y numero", () => {
    const el = montar().nativeElement as HTMLElement;
    const cuenta = texto(el.querySelector("[data-testid='cuenta-bancaria']"));
    expect(cuenta).toContain("BancoEstado");
    expect(cuenta).toContain("Cuenta vista");
    expect(cuenta).toContain("12345678");
  });

  it("checklist de los tres documentos en orden, con su estado; la vigencia se llama Certificado de vigencia", () => {
    const el = montar().nativeElement as HTMLElement;
    const t = tarjetas(el);
    expect(t.map((li) => texto(li.querySelector("h4")))).toEqual(["Inicio de actividades", "Resolución sanitaria", "Certificado de vigencia"]);
    expect(texto(t[0]!.querySelector(".estado-doc"))).toBe("✓ Aprobado");
    expect(texto(t[1]!.querySelector(".estado-doc"))).toBe("Sin subir");
    expect(texto(t[2]!.querySelector(".estado-doc"))).toBe("Pendiente de revisión");
    expect(texto(el.querySelector("[data-testid='progreso-docs']"))).toBe("1 de 3 aprobados");
    // La vigencia rechazada es una version anterior, plegada.
    expect(texto(t[2]!.querySelector(".anteriores summary"))).toBe("Versiones anteriores (1)");
    expect(t[0]!.querySelector(".anteriores")).toBeNull();
    // Sin subir: ni Ver ni Aprobar.
    expect(t[1]!.querySelector("button.ver-doc")).toBeNull();
    expect(boton(t[0]!, "Aprobar").disabled).toBeTrue();
    expect(el.textContent).not.toContain("Carpeta tributaria");
  });

  it("un documento rechazado muestra su motivo destacado", () => {
    const rechazado = { ...doc("5", "vigencia", "rechazado"), motivoRechazo: "Tiene más de 60 días" };
    const el = montar({ ...FICHA, documentos: [doc("1", "inicio_actividades", "aprobado"), rechazado] }).nativeElement as HTMLElement;
    const t = tarjetas(el)[2]!;
    expect(texto(t.querySelector(".estado-doc"))).toBe("Rechazado");
    expect(texto(t.querySelector(".motivo"))).toBe("Motivo del rechazo: Tiene más de 60 días");
  });

  it("explica que falta para aprobar y deja Aprobar proveedor deshabilitado, sin comillas", () => {
    const el = montar().nativeElement as HTMLElement;
    const req = texto(el.querySelector("[data-testid='requisitos']"));
    expect(req).toContain("Para aprobar falta: Resolución sanitaria (sin subir), Certificado de vigencia (pendiente de revisión).");
    expect(req).not.toContain('"');
    const aprobar = boton(el, "Aprobar proveedor");
    expect(aprobar.disabled).toBeTrue();
    expect(aprobar.getAttribute("aria-describedby")).toBe("aprobar-deshabilitado");
  });

  it("con los tres aprobados, Aprobar proveedor se habilita, pide comision opcional y confirma", () => {
    const f = montar({
      ...FICHA,
      documentos: [doc("1", "inicio_actividades", "aprobado"), doc("3", "resolucion_sanitaria", "aprobado"), doc("5", "vigencia", "aprobado")],
      requisitos: { documentosFaltantes: [], puedeAprobar: true }
    });
    const el = f.nativeElement as HTMLElement;
    expect(texto(el.querySelector("[data-testid='requisitos']"))).toContain("Los tres documentos están aprobados");
    expect(el.querySelector("#aprobar-deshabilitado")).toBeNull();
    boton(el, "Aprobar proveedor").click();
    f.detectChanges();
    f.componentInstance.comision.set("12");
    boton(el, "Continuar").click();
    f.detectChanges();
    boton(el, "Sí, aprobar").click();
    const req = http.expectOne(`${base}/proveedores/7/aprobar`);
    expect(req.request.body).toEqual({ comisionPct: 12 });
    req.flush({ id: "7", estado: "activa", comisionPct: "12.00" });
    http.expectOne(`${base}/proveedores/7`).flush({ ...FICHA, estado: "activa" });
    f.detectChanges();
    expect(texto(el.querySelector(".ok[role='status']"))).toBe("Proveedor aprobado.");
  });

  it("aprobar un documento llama al PATCH, recarga la ficha y avisa que se le escribio al proveedor", () => {
    const f = montar();
    const el = f.nativeElement as HTMLElement;
    boton(tarjetas(el)[2]!, "Aprobar").click();
    const req = http.expectOne(`${base}/proveedores/7/documentos/5/revision`);
    expect(req.request.body).toEqual({ decision: "aprobado" });
    req.flush({});
    http.expectOne(`${base}/proveedores/7`).flush(FICHA);
    f.detectChanges();
    expect(texto(el.querySelector("[data-testid='aviso-doc']"))).toBe("Certificado de vigencia aprobado. Le avisamos al proveedor por correo.");
  });

  it("rechazar un documento abre el motivo en la misma tarjeta, lo exige y lo envia", () => {
    const f = montar();
    const el = f.nativeElement as HTMLElement;
    boton(tarjetas(el)[2]!, "Rechazar").click();
    f.detectChanges();
    const tarjeta = tarjetas(el)[2]!;
    const area = tarjeta.querySelector("textarea")!;
    expect(area.getAttribute("maxlength")).toBe("240");
    boton(tarjeta, "Confirmar rechazo").click();
    f.detectChanges();
    expect(texto(tarjeta.querySelector(".err"))).toBe("El motivo es obligatorio.");
    http.expectNone(`${base}/proveedores/7/documentos/5/revision`);
    area.value = "Ilegible";
    area.dispatchEvent(new Event("input"));
    f.detectChanges();
    boton(tarjeta, "Confirmar rechazo").click();
    const req = http.expectOne(`${base}/proveedores/7/documentos/5/revision`);
    expect(req.request.body).toEqual({ decision: "rechazado", motivo: "Ilegible" });
    req.flush({});
    http.expectOne(`${base}/proveedores/7`).flush(FICHA);
    f.detectChanges();
    expect(texto(el.querySelector("[data-testid='aviso-doc']"))).toBe("Certificado de vigencia rechazado. Le avisamos al proveedor por correo.");
  });

  it("otras acciones: Rechazar solicitud (solo en revision, explica que suspende) y Suspender", () => {
    let el = montar().nativeElement as HTMLElement;
    const otras = texto(el.querySelector("[data-testid='otras-acciones']"));
    expect(otras).toContain("deja la empresa suspendida");
    expect(otras).toContain("basta con rechazar el documento");
    expect(boton(el, "Rechazar solicitud")).toBeTruthy();
    expect(boton(el, "Suspender")).toBeTruthy();
    TestBed.resetTestingModule();
    el = montar({ ...FICHA, estado: "activa", requisitos: { documentosFaltantes: [], puedeAprobar: true } }).nativeElement as HTMLElement;
    expect(boton(el, "Rechazar solicitud")).toBeUndefined();
    expect(boton(el, "Suspender")).toBeTruthy();
    expect(texto(el.querySelector("[data-testid='bloque-aprobar']"))).toContain("ya está aprobada");
  });

  it("Ver / descargar baja el archivo con el token y lo abre en otra pestaña; no enlaza la URL publica", () => {
    const f = montar();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector("a[href='https://ejemplo.test/doc.pdf']")).toBeNull();
    const abrir = spyOn(TestBed.inject(DOCUMENT).defaultView!, "open").and.returnValue(null);
    spyOn(URL, "createObjectURL").and.returnValue("blob:doc-5");
    const ver = botonesVer(el);
    // inicio (1), vigencia vigente (5) y su version anterior (2).
    expect(ver.length).toBe(3);
    expect(texto(ver[1]!)).toBe("Ver / descargar");
    ver[1]!.click();
    const req = http.expectOne(`${base}/proveedores/7/documentos/5/archivo`);
    expect(req.request.responseType).toBe("blob");
    req.flush(new Blob(["%PDF"], { type: "application/pdf" }));
    expect(abrir).toHaveBeenCalledWith("blob:doc-5", "_blank", "noopener");
  });

  it("un documento sin archivo (dato de ejemplo) muestra el 404 en su tarjeta", async () => {
    const f = montar();
    const abrir = spyOn(TestBed.inject(DOCUMENT).defaultView!, "open");
    botonesVer(f.nativeElement)[0]!.click();
    const cuerpo = new Blob([JSON.stringify({ error: { code: "ARCHIVO_NO_DISPONIBLE", message: "x" } })], { type: "application/json" });
    http.expectOne(`${base}/proveedores/7/documentos/1/archivo`).flush(cuerpo, { status: 404, statusText: "Not Found" });
    // El codigo se lee del Blob (asincrono): se espera a que termine, sin depender de un tiempo fijo.
    for (let i = 0; i < 100 && f.componentInstance.viendo() !== null; i++) await new Promise((r) => setTimeout(r, 10));
    f.detectChanges();
    expect(abrir).not.toHaveBeenCalled();
    const primero = tarjetas(f.nativeElement)[0]!;
    expect(texto(primero.querySelector(".error-ver"))).toBe("Este documento no tiene archivo (dato de ejemplo).");
    expect(f.componentInstance.viendo()).toBeNull();
  });
});
