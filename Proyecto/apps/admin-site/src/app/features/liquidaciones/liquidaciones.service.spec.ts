import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "../../../environments/environment";
import { LiquidacionesService, construirParams, construirParamsSolicitudes } from "./liquidaciones.service";
import {
  mensajeErrorSolicitud, validarMotivoRechazo,
  clp, estadoCorreoNomina, fechaCorta, mensajeErrorLiquidaciones, nombreArchivoNomina, normalizarLiquidacion, semanaAnteriorYmd,
  validarFechaPago, validarRango
} from "./liquidaciones.util";
import { Liquidacion } from "../../core/models/liquidaciones.models";

const base = environment.apiUrl;

describe("LiquidacionesService", () => {
  let svc: LiquidacionesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(LiquidacionesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it("lista con query params", () => {
    svc.listar({ proveedorId: 12, estado: "pendiente", desde: "2026-10-12", hasta: "2026-10-18", pagina: 2 }).subscribe();
    const req = http.expectOne((r) => r.urlWithParams.startsWith(`${base}/liquidaciones?`));
    const url = new URL(req.request.urlWithParams, "http://x");
    expect(url.searchParams.get("proveedorId")).toBe("12");
    expect(url.searchParams.get("estado")).toBe("pendiente");
    expect(url.searchParams.get("desde")).toBe("2026-10-12");
    expect(url.searchParams.get("hasta")).toBe("2026-10-18");
    expect(url.searchParams.get("pagina")).toBe("2");
    expect(url.searchParams.get("tamano")).toBe("20");
    req.flush({ items: [], pagina: 2, tamano: 20, total: 0, totalPaginas: 1 });
  });

  it("omite filtros vacios", () => {
    const p = construirParams({ proveedorId: "", estado: "", desde: "", hasta: "" });
    expect(p.has("proveedorId")).toBeFalse();
    expect(p.has("estado")).toBeFalse();
    expect(p.has("desde")).toBeFalse();
  });

  it("detalle, pagar y generar", () => {
    svc.obtener(3).subscribe();
    const g = http.expectOne(`${base}/liquidaciones/3`);
    expect(g.request.method).toBe("GET");
    g.flush({});
    svc.pagar(3, "2026-10-20").subscribe();
    const p = http.expectOne(`${base}/liquidaciones/3/pagar`);
    expect(p.request.method).toBe("POST");
    expect(p.request.body).toEqual({ fechaPago: "2026-10-20" });
    p.flush({});
    svc.generar("2026-10-12", "2026-10-18").subscribe();
    const n = http.expectOne(`${base}/liquidaciones/generar`);
    expect(n.request.body).toEqual({ desde: "2026-10-12", hasta: "2026-10-18" });
    n.flush({});
  });

  it("2026-12-12: filtra por tipo y completa tipo/comisionAnticipo/corridaId de un backend anterior", () => {
    let items: Liquidacion[] = [];
    svc.listar({ tipo: "anticipada" }).subscribe((r) => (items = r.items));
    const req = http.expectOne((r) => r.urlWithParams.startsWith(`${base}/liquidaciones?`));
    expect(new URL(req.request.urlWithParams, "http://x").searchParams.get("tipo")).toBe("anticipada");
    req.flush({ items: [{ id: 1, montoNeto: 10 }], pagina: 1, tamano: 20, total: 1, totalPaginas: 1 });
    expect(items[0]!.tipo).toBe("semanal");
    expect(items[0]!.comisionAnticipo).toBe(0);
    expect(items[0]!.corridaId).toBeNull();
    expect(construirParams({ tipo: "" }).has("tipo")).toBeFalse();
  });

  it("2026-12-12: lista las nominas y baja el Excel con el nombre de Content-Disposition", () => {
    svc.corridas(2, 10).subscribe();
    http.expectOne(`${base}/liquidaciones/corridas?pagina=2&tamano=10`).flush({ items: [], pagina: 2, tamano: 10, total: 0, totalPaginas: 0 });
    let nombre = "";
    svc.nomina(7).subscribe((r) => (nombre = r.nombre));
    const req = http.expectOne(`${base}/liquidaciones/corridas/7/nomina`);
    expect(req.request.responseType).toBe("blob");
    req.flush(new Blob(["xlsx"]), { headers: { "Content-Disposition": 'attachment; filename="nomina-2026-12-08.xlsx"' } });
    expect(nombre).toBe("nomina-2026-12-08.xlsx");
    svc.nomina(8).subscribe((r) => (nombre = r.nombre));
    http.expectOne(`${base}/liquidaciones/corridas/8/nomina`).flush(new Blob(["xlsx"]));
    expect(nombre).toBe("nomina-pago-8.xlsx");
  });
});

describe("liquidaciones.util", () => {
  it("formatea CLP y fechas", () => {
    expect(clp(1234567).replace(/\s/g, "")).toBe("$1.234.567");
    expect(clp(null)).toBe("—");
    expect(fechaCorta("2026-10-12")).toBe("12-10-2026");
    expect(fechaCorta(null)).toBe("—");
  });
  it("semana anterior lunes a domingo", () => {
    expect(semanaAnteriorYmd(new Date(2026, 9, 20, 10))).toEqual({ desde: "2026-10-12", hasta: "2026-10-18" }); // martes
    expect(semanaAnteriorYmd(new Date(2026, 9, 19, 10))).toEqual({ desde: "2026-10-12", hasta: "2026-10-18" }); // lunes
    expect(semanaAnteriorYmd(new Date(2026, 9, 18, 10))).toEqual({ desde: "2026-10-05", hasta: "2026-10-11" }); // domingo
  });
  it("valida rango y fecha de pago", () => {
    expect(validarRango("", "2026-10-18")).toBeTruthy();
    expect(validarRango("2026-10-18", "2026-10-12")).toBeTruthy();
    expect(validarRango("2026-01-01", "2026-12-31")).toBeTruthy();
    expect(validarRango("2026-10-12", "2026-10-18")).toBeNull();
    expect(validarFechaPago("")).toBeTruthy();
    expect(validarFechaPago("2026-10-20")).toBeNull();
  });
  it("mensajes de error", () => {
    expect(mensajeErrorLiquidaciones({ status: 409, error: { error: { code: "LIQUIDACION_YA_PAGADA", message: "" } } })).toContain("ya estaba pagada");
    expect(mensajeErrorLiquidaciones({ status: 403 })).toContain("permiso");
  });
  it("2026-12-12: nombre del Excel, estado del correo y normalizacion", () => {
    expect(nombreArchivoNomina(null, 3)).toBe("nomina-pago-3.xlsx");
    expect(nombreArchivoNomina("attachment; filename*=UTF-8''n%C3%B3mina%203.xlsx", 3)).toBe("nómina 3.xlsx");
    expect(nombreArchivoNomina('attachment; filename="../x/y.xlsx"', 3)).toBe("y.xlsx");
    expect(nombreArchivoNomina("attachment", 3)).toBe("nomina-pago-3.xlsx");
    expect(estadoCorreoNomina({ correoEnviadoA: "pagos@cotizapp.cl", correoError: null })).toEqual({ texto: "Enviado a pagos@cotizapp.cl", tono: "ok" });
    expect(estadoCorreoNomina({ correoEnviadoA: null, correoError: null }).texto).toBe("No enviado");
    expect(estadoCorreoNomina({ correoEnviadoA: null, correoError: "SMTP caído" })).toEqual({ texto: "Error al enviar: SMTP caído", tono: "error" });
    const l = normalizarLiquidacion({ id: 1, tipo: "anticipada", comisionAnticipo: 7195, corridaId: 4 } as Liquidacion);
    expect([l.tipo, l.comisionAnticipo, l.corridaId]).toEqual(["anticipada", 7195, 4]);
  });
});

// 2026-12-12 (contrato v2): solicitudes de deposito anticipado.
describe("LiquidacionesService: solicitudes de anticipo", () => {
  let svc: LiquidacionesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(LiquidacionesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it("solicitudes: lista con filtros, detalle, aprobar y rechazar", () => {
    svc.solicitudes({ estado: "pendiente", proveedorId: 2, desde: "2026-12-01", hasta: "", pagina: 2 }).subscribe();
    const lista = http.expectOne((r) => r.urlWithParams.startsWith(`${base}/liquidaciones/solicitudes?`));
    const url = new URL(lista.request.urlWithParams, "http://x");
    expect(url.searchParams.get("estado")).toBe("pendiente");
    expect(url.searchParams.get("proveedorId")).toBe("2");
    expect(url.searchParams.get("desde")).toBe("2026-12-01");
    expect(url.searchParams.has("hasta")).toBeFalse();
    expect(url.searchParams.get("pagina")).toBe("2");
    lista.flush({ items: [], pagina: 2, tamano: 20, total: 0, totalPaginas: 0 });

    svc.solicitud(4).subscribe();
    http.expectOne(`${base}/liquidaciones/solicitudes/4`).flush({});
    svc.aprobarSolicitud(4, 128254).subscribe();
    const ap = http.expectOne(`${base}/liquidaciones/solicitudes/4/aprobar`);
    expect(ap.request.method).toBe("POST");
    expect(ap.request.body).toEqual({ netoConfirmado: 128254 });
    ap.flush({});
    svc.rechazarSolicitud(4, "Faltan guías").subscribe();
    const re = http.expectOne(`${base}/liquidaciones/solicitudes/4/rechazar`);
    expect(re.request.body).toEqual({ motivo: "Faltan guías" });
    re.flush({});
    expect(construirParamsSolicitudes({ estado: "" }).has("estado")).toBeFalse();
  });

  it("validarMotivoRechazo: obligatorio, de 5 a 300 caracteres sin contar espacios al borde", () => {
    expect(validarMotivoRechazo("   ")).toContain("Escribe el motivo");
    expect(validarMotivoRechazo("  abcd ")).toBe("El motivo debe tener al menos 5 caracteres.");
    expect(validarMotivoRechazo("abcde")).toBeNull();
    expect(validarMotivoRechazo("x".repeat(300))).toBeNull();
    expect(validarMotivoRechazo("x".repeat(301))).toBe("El motivo puede tener hasta 300 caracteres.");
  });

  it("mensajeErrorSolicitud traduce los 409 de aprobar", () => {
    const e = (code: string, detalle?: unknown) => ({ status: 409, error: { error: { code, message: "x", detalle } } });
    expect(mensajeErrorSolicitud(e("LIQUIDACION_EN_CURSO"))).toContain("Reintenta en unos minutos");
    expect(mensajeErrorSolicitud(e("SOLICITUD_NO_PENDIENTE"))).toContain("ya se resolvió");
    expect(mensajeErrorSolicitud(e("ENVIO_NO_ELEGIBLE", { envios: [{ envioId: 15, motivo: "YA_LIQUIDADO" }, { envioId: 99 }] })))
      .toBe("Algunos envíos ya no se pueden liquidar: #15 (ya está liquidado), #99. Rechaza la solicitud para liberar el resto.");
    expect(mensajeErrorSolicitud({ status: 403 })).toBe("No tienes permiso para esta acción.");
  });
});
