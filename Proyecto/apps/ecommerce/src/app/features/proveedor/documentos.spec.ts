import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { DOCUMENT } from "@angular/common";
import { TestBed } from "@angular/core/testing";
import { environment } from "../../../environments/environment";
import { RELOJ } from "../../core/reloj";
import { DocumentoExigido, ResumenDocumentos } from "../../core/proveedor/panel-proveedor.service";
import { DocumentosProveedorComponent, estadoRevision, REFRESCO_DOCUMENTOS_MS, textoBotonSubir, textoErrorArchivo, textoVigencia } from "./documentos.component";
import { resumenDocumentos, revisionDe } from "./documentos.state";

const API = environment.apiUrl;
const HOY = new Date("2026-11-20T15:00:00Z");
const subido = (id: number, over: Partial<NonNullable<DocumentoExigido["actual"]>> = {}): NonNullable<DocumentoExigido["actual"]> => ({
  id, url: `http://x/${id}.pdf`, venceEn: null, vigencia: "al_dia", diasParaVencer: null, revisionEstado: "pendiente", motivoRechazo: null, revisadoEn: null, ...over
});
// El admin rechazo el 1 (inicio de actividades) y aprobo el 2 (resolucion sanitaria); el 3 falta.
const DOCS: DocumentoExigido[] = [
  {
    tipo: "inicio_actividades", nombre: "Inicio de actividades", descripcion: "Comprobante del SII de que la empresa declaró el inicio de sus actividades.",
    dondeObtener: "En sii.cl, con el RUT y la clave tributaria de la empresa.", requiereVencimiento: false, estado: "al_dia", revision: "rechazado", anteriores: 0,
    actual: subido(1, { revisionEstado: "rechazado", motivoRechazo: "El documento está ilegible", revisadoEn: "2026-11-19T12:00:00Z" })
  },
  {
    tipo: "resolucion_sanitaria", nombre: "Resolución sanitaria", descripcion: "Autorización de la SEREMI de Salud.", dondeObtener: "En seremienlinea.minsal.cl.",
    requiereVencimiento: true, estado: "por_vencer", revision: "aprobado", anteriores: 1,
    actual: subido(3, { venceEn: "2026-12-08", vigencia: "por_vencer", diasParaVencer: 18, revisionEstado: "aprobado" })
  },
  {
    tipo: "vigencia", nombre: "Certificado de vigencia", descripcion: "Certifica que la sociedad existe y está vigente.", dondeObtener: "En registrodeempresasysociedades.cl.",
    requiereVencimiento: true, estado: "falta", revision: "sin_subir", anteriores: 0, actual: null
  }
];
const RESUMEN: ResumenDocumentos = { aprobados: 1, pendientes: 0, rechazados: 1, sinSubir: 1, completo: false };
const CON_PENDIENTE: DocumentoExigido[] = [DOCS[0]!, DOCS[1]!, { ...DOCS[2]!, estado: "al_dia", revision: "pendiente", actual: subido(9, { venceEn: "2027-01-10" }) }];

describe("Documentos del proveedor (KAN-110, 2026-12-12)", () => {
  let ctrl: HttpTestingController;

  const esperar = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };

  async function montar(items: DocumentoExigido[] = DOCS, resumen: ResumenDocumentos | undefined = RESUMEN) {
    TestBed.configureTestingModule({
      imports: [DocumentosProveedorComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: RELOJ, useValue: () => HOY }]
    });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(DocumentosProveedorComponent);
    f.detectChanges();
    ctrl.expectOne(`${API}/proveedor/documentos`).flush({ items, resumen });
    await esperar();
    f.detectChanges();
    return f;
  }
  const texto = (el: Element) => el.textContent!.replace(/\s+/g, " ").trim();
  const tarjetas = (el: HTMLElement) => Array.from(el.querySelectorAll(".documentos > li"));
  const pdf = () => new File(["%PDF-1.4"], "vigencia.pdf", { type: "application/pdf" });

  afterEach(() => ctrl.verify());

  it("rechazo el 1 y apruebo el 2: el proveedor ve exactamente eso, con que es y donde se obtiene cada uno", async () => {
    const el = (await montar()).nativeElement as HTMLElement;
    const [inicio, resolucion, vigencia] = tarjetas(el);
    expect(tarjetas(el).map((li) => texto(li.querySelector("h3")!))).toEqual(["Inicio de actividades", "Resolución sanitaria", "Certificado de vigencia"]);

    expect(texto(inicio!.querySelector(".estado-revision")!)).toBe("Estado: Rechazado");
    expect(texto(inicio!.querySelector("[data-testid='motivo-rechazo']")!)).toContain("El documento está ilegible");
    expect(texto(inicio!.querySelector("button.subir")!)).toBe("Volver a subir");
    expect(texto(inicio!)).toContain("Comprobante del SII");
    expect(texto(inicio!)).toContain("Dónde se obtiene: En sii.cl");

    expect(texto(resolucion!.querySelector(".estado-revision")!)).toBe("Estado: Aprobado ✓");
    expect(texto(resolucion!.querySelector(".icono")!)).toBe("✓");
    expect(resolucion!.querySelector("[data-testid='motivo-rechazo']")).toBeNull();
    expect(texto(resolucion!)).toContain("Vence en 18 días");
    expect(texto(resolucion!)).toContain("Vence el 8 de diciembre de 2026");
    expect(texto(resolucion!)).toContain("1 versión anterior");

    expect(texto(vigencia!.querySelector(".estado-revision")!)).toBe("Estado: Sin subir");
    expect(texto(vigencia!)).toContain("Todavía no lo subes.");
    expect(texto(vigencia!.querySelector("button.subir")!)).toBe("Subir documento");
    expect(vigencia!.querySelector("button.ver")).toBeNull();

    expect(texto(el.querySelector("[data-testid='resumen-documentos']")!)).toBe("1 de 3 documentos aprobados · 1 rechazado · 1 sin subir");
  });

  it("Volver a subir abre el formulario del documento rechazado", async () => {
    const f = await montar();
    (tarjetas(f.nativeElement)[0]!.querySelector("button.subir") as HTMLButtonElement).click();
    f.detectChanges();
    expect(f.componentInstance.abierto()).toBe("inicio_actividades");
    expect(tarjetas(f.nativeElement)[0]!.querySelector("form.subida")).not.toBeNull();
  });

  it("con un backend anterior (sin revision ni resumen) calcula el estado desde la version actual", async () => {
    const viejos = DOCS.map((d) => ({ ...d, revision: undefined }));
    const el = (await montar(viejos, undefined)).nativeElement as HTMLElement;
    expect(texto(tarjetas(el)[0]!.querySelector(".estado-revision")!)).toBe("Estado: Rechazado");
    expect(texto(el.querySelector("[data-testid='resumen-documentos']")!)).toContain("1 de 3 documentos aprobados");
  });

  it("mientras haya uno en revision refresca solo cada 30 s y al volver a la pestaña; al destruir deja de refrescar", async () => {
    jasmine.clock().install();
    try {
      const f = await montar(CON_PENDIENTE, { ...RESUMEN, pendientes: 1, sinSubir: 0 });
      expect(texto(tarjetas(f.nativeElement)[2]!.querySelector(".estado-revision")!)).toBe("Estado: En revisión");
      expect(f.componentInstance.refrescoActivo()).toBeTrue();

      jasmine.clock().tick(REFRESCO_DOCUMENTOS_MS - 1);
      ctrl.expectNone(`${API}/proveedor/documentos`);
      jasmine.clock().tick(1);
      // El admin aprobo el 3: ya no quedan pendientes y se detiene el intervalo.
      ctrl.expectOne(`${API}/proveedor/documentos`).flush({ items: [DOCS[0]!, DOCS[1]!, { ...CON_PENDIENTE[2]!, revision: "aprobado", actual: subido(9, { revisionEstado: "aprobado" }) }] });
      await esperar();
      f.detectChanges();
      expect(texto(tarjetas(f.nativeElement)[2]!.querySelector(".estado-revision")!)).toBe("Estado: Aprobado ✓");
      expect(f.componentInstance.refrescoActivo()).toBeFalse();
      jasmine.clock().tick(REFRESCO_DOCUMENTOS_MS * 2);
      ctrl.expectNone(`${API}/proveedor/documentos`);
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it("al volver el foco con documentos pendientes refresca; destruido no deja intervalos ni escucha", async () => {
    const f = await montar(CON_PENDIENTE);
    const documento = TestBed.inject(DOCUMENT);
    documento.dispatchEvent(new Event("visibilitychange"));
    ctrl.expectOne(`${API}/proveedor/documentos`).flush({ items: CON_PENDIENTE });
    await esperar();
    expect(f.componentInstance.refrescoActivo()).toBeTrue();
    f.destroy();
    expect(f.componentInstance.refrescoActivo()).toBeFalse();
    documento.dispatchEvent(new Event("visibilitychange"));
    ctrl.expectNone(`${API}/proveedor/documentos`);
  });

  it("sin pendientes no programa el refresco", async () => {
    const f = await montar();
    expect(f.componentInstance.refrescoActivo()).toBeFalse();
    TestBed.inject(DOCUMENT).dispatchEvent(new Event("visibilitychange"));
    ctrl.expectNone(`${API}/proveedor/documentos`);
  });

  it("sube el archivo con tipo y vencimiento, avisa que queda pendiente y recarga", async () => {
    const f = await montar();
    const c = f.componentInstance;
    c.abrir("vigencia");
    c.subidas.vigencia = { archivo: pdf(), venceEn: "2027-01-10" };
    const p = c.subir(DOCS[2]!);
    const req = ctrl.expectOne(`${API}/proveedor/documentos?tipo=vigencia&venceEn=2027-01-10`);
    expect(req.request.method).toBe("POST");
    expect(req.request.body instanceof FormData).toBeTrue();
    expect((req.request.body as FormData).get("archivo")).toBeInstanceOf(File);
    req.flush({ id: 9, tipo: "vigencia", nombre: "Certificado de vigencia", revisionEstado: "pendiente" });
    await esperar();
    ctrl.expectOne(`${API}/proveedor/documentos`).flush({ items: CON_PENDIENTE });
    await p;
    f.detectChanges();
    expect(texto(f.nativeElement.querySelector(".mensaje.ok"))).toContain("Recibimos tu certificado de vigencia. Queda pendiente de revisión");
    expect(c.abierto()).toBeNull();
    expect(c.refrescoActivo()).toBeTrue();
    f.destroy();
  });

  it("no sube sin archivo ni con un vencimiento pasado; un error del backend se muestra en su documento", async () => {
    const f = await montar();
    const c = f.componentInstance;
    await c.subir(DOCS[2]!);
    expect(c.error()).toEqual({ tipo: "vigencia", texto: "Elige el archivo." });
    c.subidas.vigencia = { archivo: pdf(), venceEn: "" };
    await c.subir(DOCS[2]!);
    expect(c.error()?.texto).toBe("Indica la fecha de vencimiento.");
    c.subidas.vigencia.venceEn = "2026-11-01";
    await c.subir(DOCS[2]!);
    expect(c.error()?.texto).toContain("ya pasó");
    ctrl.expectNone(`${API}/proveedor/documentos?tipo=vigencia&venceEn=2026-11-01`);

    c.subidas.inicio_actividades = { archivo: new File(["hola"], "a.txt"), venceEn: "" };
    const p = c.subir(DOCS[0]!);
    ctrl.expectOne(`${API}/proveedor/documentos?tipo=inicio_actividades`).flush({ error: { code: "FORMATO_NO_SOPORTADO" } }, { status: 400, statusText: "x" });
    await p;
    f.detectChanges();
    expect(c.error()).toEqual({ tipo: "inicio_actividades", texto: "Solo se aceptan archivos PDF, JPG o PNG." });
    expect(texto(tarjetas(f.nativeElement)[0]!)).toContain("Solo se aceptan archivos PDF, JPG o PNG.");
  });

  it("KAN-259: Ver baja el archivo con el token como blob y lo abre en otra pestaña", async () => {
    const f = await montar();
    const abrir = spyOn(TestBed.inject(DOCUMENT).defaultView!, "open").and.returnValue(null);
    spyOn(URL, "createObjectURL").and.returnValue("blob:doc-3");
    const ver = spyOn(f.componentInstance, "ver").and.callThrough();
    (f.nativeElement.querySelectorAll("button.ver")[1] as HTMLButtonElement).click();
    expect(ver).toHaveBeenCalledWith(DOCS[1]!);
    const req = ctrl.expectOne(`${API}/proveedor/documentos/3/archivo`);
    expect(req.request.responseType).toBe("blob");
    req.flush(new Blob(["%PDF"], { type: "application/pdf" }));
    await ver.calls.mostRecent().returnValue;
    expect(abrir).toHaveBeenCalledWith("blob:doc-3", "_blank", "noopener");
    expect(f.componentInstance.errorVer()).toBeNull();
    // Ya no se enlaza la URL publica del archivo.
    expect(f.nativeElement.querySelector("a[href='http://x/1.pdf']")).toBeNull();
  });

  it("KAN-259: Ver de un documento sin archivo (dato de ejemplo) explica el 404 en su tarjeta", async () => {
    const f = await montar();
    const abrir = spyOn(TestBed.inject(DOCUMENT).defaultView!, "open");
    const p = f.componentInstance.ver(DOCS[0]!);
    const cuerpo = new Blob([JSON.stringify({ error: { code: "ARCHIVO_NO_DISPONIBLE", message: "x" } })], { type: "application/json" });
    ctrl.expectOne(`${API}/proveedor/documentos/1/archivo`).flush(cuerpo, { status: 404, statusText: "Not Found" });
    await p;
    f.detectChanges();
    expect(abrir).not.toHaveBeenCalled();
    expect(texto(tarjetas(f.nativeElement)[0]!.querySelector(".error-ver")!)).toContain("no tiene un archivo guardado (es un dato de ejemplo)");
  });
});

// Funciones puras: no montan el componente, por eso van fuera del describe cuyo afterEach verifica el HttpTestingController.
describe("Documentos del proveedor: textos y cálculos (KAN-110)", () => {
  it("textos y calculos", () => {
    expect(estadoRevision("aprobado")).toEqual({ texto: "Aprobado", tono: "ok", icono: "✓" });
    expect(estadoRevision("pendiente").texto).toBe("En revisión");
    expect(estadoRevision("sin_subir").texto).toBe("Sin subir");
    expect(textoBotonSubir(DOCS[1]!)).toBe("Subir nueva versión");
    expect(textoBotonSubir(CON_PENDIENTE[2]!)).toBe("Reemplazar archivo");
    expect(revisionDe({ actual: null })).toBe("sin_subir");
    expect(resumenDocumentos(DOCS)).toEqual(RESUMEN);
    expect(resumenDocumentos(DOCS.map((d) => ({ ...d, revision: "aprobado" as const }))).completo).toBeTrue();
    expect(textoErrorArchivo("DOCUMENTO_NO_ENCONTRADO")).toContain("No encontramos este documento");
    expect(textoErrorArchivo(undefined)).toBe("No pudimos abrir el archivo. Inténtalo de nuevo.");
    expect(textoVigencia({ estado: "por_vencer", actual: { ...DOCS[1]!.actual!, diasParaVencer: 1 } }).texto).toBe("Vence en 1 día");
    expect(textoVigencia({ estado: "vencido", actual: null })).toEqual({ texto: "Vencido", tono: "alerta" });
  });
});
