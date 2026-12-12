import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "../../../environments/environment";
import { ReembolsosService, construirParamsReembolsos } from "./reembolsos.service";
import { filtrosReembolsosActivos, mensajeErrorReembolsos, normalizarFolio, textoDevolucion, validarReembolso } from "./reembolsos.util";
import { textoEstadoOrdenPago } from "../ordenes/ordenes.util";

const base = environment.apiUrl;

describe("ReembolsosService", () => {
  let svc: ReembolsosService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(ReembolsosService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it("lista los reembolsos con filtros (2026-12-12)", () => {
    svc.listar({ devolucion: "fallido", tipo: "", desde: "2026-12-01", q: " CM-1 ", pagina: 2 }).subscribe();
    const req = http.expectOne((r) => r.urlWithParams.startsWith(`${base}/reembolsos?`));
    const u = new URL(req.request.urlWithParams, "http://x");
    expect(u.searchParams.get("devolucion")).toBe("fallido");
    expect(u.searchParams.has("tipo")).toBeFalse();
    expect(u.searchParams.get("desde")).toBe("2026-12-01");
    expect(u.searchParams.get("q")).toBe("CM-1");
    expect(u.searchParams.get("pagina")).toBe("2");
    req.flush({ items: [], pagina: 2, tamano: 20, total: 0, totalPaginas: 1, resumen: { cantidad: 0, monto: 0, porDevolverAMano: 0 } });
  });
  it("sin filtros solo manda pagina y tamano", () => {
    expect(construirParamsReembolsos({}).keys().sort()).toEqual(["pagina", "tamano"]);
  });
  it("busca por codigo con encoding", () => {
    svc.buscar(" CM-1 2").subscribe();
    http.expectOne(`${base}/reembolsos/buscar?codigo=CM-1%202`).flush({});
  });
  it("crea el reembolso con POST", () => {
    svc.crear(5, { monto: 100, motivo: "x" }).subscribe();
    const req = http.expectOne(`${base}/ordenes/5/reembolsos`);
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({ monto: 100, motivo: "x" });
    req.flush({});
  });
  it("descarga el pdf como blob", () => {
    svc.pdf("/documentos-tributarios/3/pdf").subscribe();
    const req = http.expectOne(`${base}/documentos-tributarios/3/pdf`);
    expect(req.request.responseType).toBe("blob");
    req.flush(new Blob(["%PDF"]));
  });
});

describe("reembolsos.util", () => {
  it("total usa el saldo y exige motivo", () => {
    expect(validarReembolso("total", "", "motivo", 5000)).toEqual({ monto: 5000, errorMotivo: undefined });
    expect(validarReembolso("total", "", "  ", 5000).errorMotivo).toBeTruthy();
    expect(validarReembolso("total", "", "x".repeat(301), 5000).errorMotivo).toBeTruthy();
  });
  it("parcial valida entero, rango y saldo", () => {
    expect(validarReembolso("parcial", "1.500", "m", 5000).monto).toBe(1500);
    expect(validarReembolso("parcial", "abc", "m", 5000).error).toBeTruthy();
    expect(validarReembolso("parcial", "0", "m", 5000).error).toBeTruthy();
    expect(validarReembolso("parcial", "5001", "m", 5000).error).toContain("excede");
    expect(validarReembolso("parcial", "12,5", "m", 5000).error).toBeTruthy();
  });
  it("textoDevolucion muestra el resultado de la devolucion por pasarela (KAN-148)", () => {
    expect(textoDevolucion({ resultado: "ok", referencia: "123456", error: null })).toBe("Devuelto por la pasarela (ref. 123456)");
    expect(textoDevolucion({ resultado: "ok", referencia: null, error: null })).toBe("Devuelto por la pasarela");
    expect(textoDevolucion({ resultado: "error", referencia: null, error: "Webpay 422: monto" })).toBe("Falló: Webpay 422: monto. Devolver a mano");
    expect(textoDevolucion({ resultado: "no_integrada", referencia: null, error: null })).toContain("a mano");
    expect(textoDevolucion(undefined)).toContain("No integrada");
  });
  it("estado de la orden y del pago con las etiquetas del admin (no el codigo crudo)", () => {
    expect(textoEstadoOrdenPago("en_preparacion", "pagado")).toBe("En preparación · Pagado");
    expect(textoEstadoOrdenPago("reembolsada", "reembolsado")).toBe("Reembolsada · Reembolsado");
    expect(textoEstadoOrdenPago("pendiente_pago", "autorizado")).toBe("Pendiente de pago · Pago pendiente");
    expect(textoEstadoOrdenPago("otro", "raro")).toBe("otro · raro");
  });
  it("normaliza el folio y cuenta los filtros activos", () => {
    expect(normalizarFolio(" cm-904 12 ")).toBe("CM-90412");
    expect(filtrosReembolsosActivos({ devolucion: "manual", tipo: "", q: " x " })).toBe(2);
  });
  it("mapea errores del servidor", () => {
    expect(mensajeErrorReembolsos({ status: 409, error: { error: { code: "MONTO_EXCEDE_SALDO", message: "excede $10" } } })).toBe("excede $10");
    expect(mensajeErrorReembolsos({ status: 409, error: { error: { code: "ORDEN_NO_PAGADA" } } })).toContain("no está pagada");
    expect(mensajeErrorReembolsos({ status: 403 })).toContain("permiso");
    expect(mensajeErrorReembolsos({ status: 0 })).toContain("conexión");
  });
});
