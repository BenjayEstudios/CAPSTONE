import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "../../../environments/environment";
import { TareasProgramadasService, construirParamsEjecuciones } from "./tareas-programadas.service";

const base = environment.apiUrl;

describe("TareasProgramadasService", () => {
  let svc: TareasProgramadasService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(TareasProgramadasService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it("lista las tareas", () => {
    svc.listar().subscribe();
    const req = http.expectOne(`${base}/tareas-programadas`);
    expect(req.request.method).toBe("GET");
    req.flush({ planificadorActivo: true, items: [] });
  });

  it("previsualiza codificando la expresion y la zona", () => {
    svc.previsualizar("*/15 8-18 * * 1-5", "America/Santiago").subscribe();
    const req = http.expectOne((r) => r.url.startsWith(`${base}/tareas-programadas/previsualizar?`));
    expect(req.request.method).toBe("GET");
    const url = new URL(req.request.urlWithParams, "http://x");
    expect(url.searchParams.get("expresion")).toBe("*/15 8-18 * * 1-5");
    expect(url.searchParams.get("zona")).toBe("America/Santiago");
    req.flush({ valida: true, descripcion: "x", proximas: [] });
  });

  it("actualiza con PATCH solo los campos enviados", () => {
    svc.actualizar("liquidaciones", { activa: false }).subscribe();
    const a = http.expectOne(`${base}/tareas-programadas/liquidaciones`);
    expect(a.request.method).toBe("PATCH");
    expect(a.request.body).toEqual({ activa: false });
    a.flush({});
    svc.actualizar("vigencia-documentos", { expresionCron: "0 5 * * *", zonaHoraria: "UTC" }).subscribe();
    const b = http.expectOne(`${base}/tareas-programadas/vigencia-documentos`);
    expect(b.request.body).toEqual({ expresionCron: "0 5 * * *", zonaHoraria: "UTC" });
    b.flush({});
  });

  it("ejecuta con POST y cuerpo vacio", () => {
    svc.ejecutar("webhooks").subscribe();
    const req = http.expectOne(`${base}/tareas-programadas/webhooks/ejecutar`);
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({});
    req.flush({ estado: "ok", ejecucion: {} });
  });

  it("pide el historial con filtro y paginacion", () => {
    svc.ejecuciones({ clave: "particiones", pagina: 3, tamano: 20 }).subscribe();
    const req = http.expectOne((r) => r.url.startsWith(`${base}/tareas-programadas/ejecuciones?`));
    const url = new URL(req.request.urlWithParams, "http://x");
    expect(url.searchParams.get("clave")).toBe("particiones");
    expect(url.searchParams.get("pagina")).toBe("3");
    expect(url.searchParams.get("tamano")).toBe("20");
    req.flush({ items: [], pagina: 3, tamano: 20, total: 0, totalPaginas: 0 });
  });

  it("omite la clave vacia y usa pagina 1 y tamano 20 por defecto", () => {
    const p = construirParamsEjecuciones({ clave: "" });
    expect(p.has("clave")).toBeFalse();
    expect(p.get("pagina")).toBe("1");
    expect(p.get("tamano")).toBe("20");
  });
});
