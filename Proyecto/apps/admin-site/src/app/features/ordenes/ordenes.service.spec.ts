import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "../../../environments/environment";
import { EnvioOrden } from "../../core/models/ordenes.models";
import { OrdenesService, construirParams } from "./ordenes.service";
import {
  filtrosActivos, formatoClp, formatoPct, formatoPlazo, medioPagoEtiqueta, mensajeErrorDocumentos, mensajeErrorOrdenes,
  paramsSinFiltros, textoDireccion, textoMedioPago, tonoEstado, totalesEnvios
} from "./ordenes.util";

const base = environment.apiUrl;
const envio = (extra: Partial<EnvioOrden>): EnvioOrden => ({
  id: 1, proveedorId: 1, proveedorNombre: "P", modalidad: "despacho", plazoHoras: 48, costoDespacho: 1000, subtotal: 5000,
  comisionPct: "10.00", comisionMonto: 500, montoEnvio: 6000, montoALiquidar: 5500, estado: "por_despachar", ...extra
});

describe("OrdenesService", () => {
  let svc: OrdenesService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(OrdenesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it("lista desde el endpoint del panel con todos los filtros, pagina y tamano", () => {
    svc.listar({ estado: "pagada", medioPago: "tarjeta", comunaId: "13101", desde: "2026-11-01", hasta: "2026-11-30", q: " fogón ", pagina: 3 }).subscribe();
    const req = http.expectOne((r) => r.urlWithParams.startsWith(`${base}/admin/ordenes?`));
    const u = new URL(req.request.urlWithParams, "http://x");
    expect(u.searchParams.get("estado")).toBe("pagada");
    expect(u.searchParams.get("medioPago")).toBe("tarjeta");
    expect(u.searchParams.get("comunaId")).toBe("13101");
    expect(u.searchParams.get("desde")).toBe("2026-11-01");
    expect(u.searchParams.get("hasta")).toBe("2026-11-30");
    expect(u.searchParams.get("q")).toBe("fogón");
    expect(u.searchParams.get("pagina")).toBe("3");
    expect(u.searchParams.get("tamano")).toBe("20");
    req.flush({ items: [], pagina: 3, tamano: 20, total: 0, totalPaginas: 1, comunas: [] });
  });

  it("omite los filtros vacios", () => {
    const p = construirParams({ estado: "", medioPago: "", comunaId: "", desde: "", hasta: "", q: "   " });
    expect(p.keys().sort()).toEqual(["pagina", "tamano"]);
  });

  it("lista los documentos de la orden", () => {
    svc.documentos(7).subscribe();
    const req = http.expectOne(`${base}/documentos-tributarios?ordenId=7&tamano=100`);
    expect(req.request.method).toBe("GET");
    req.flush({ items: [], pagina: 1, tamano: 100, total: 0, totalPaginas: 1 });
  });

  it("emite los documentos de la orden con POST", () => {
    svc.emitirDocumentos(7).subscribe();
    const req = http.expectOne(`${base}/ordenes/7/documentos`);
    expect(req.request.method).toBe("POST");
    req.flush({ ordenId: 7, ordenCodigo: "CM-7", nuevos: 2, documentos: [] });
  });

  it("descarga el pdf como blob", () => {
    svc.pdf("/documentos-tributarios/3/pdf").subscribe();
    const req = http.expectOne(`${base}/documentos-tributarios/3/pdf`);
    expect(req.request.responseType).toBe("blob");
    req.flush(new Blob(["%PDF"]));
  });

  it("obtiene el detalle", () => {
    let codigo = "";
    svc.obtener(7).subscribe((d) => (codigo = d.codigo));
    http.expectOne(`${base}/ordenes/7`).flush({ codigo: "CM-1" });
    expect(codigo).toBe("CM-1");
  });
});

describe("ordenes.util", () => {
  it("formatea CLP", () => {
    expect(formatoClp(1234567)).toContain("1.234.567");
    expect(formatoClp(null)).toBe("—");
  });
  it("formatea plazo, porcentaje y medio de pago", () => {
    expect(formatoPlazo(12)).toBe("12 h");
    expect(formatoPlazo(24)).toBe("1 día");
    expect(formatoPlazo(54)).toBe("2 días 6 h");
    expect(formatoPlazo(null)).toBe("—");
    expect(formatoPct("10.00")).toBe("10 %");
    expect(formatoPct(null)).toBe("—");
    expect(medioPagoEtiqueta("linea_credito")).toBe("Línea de crédito");
    expect(medioPagoEtiqueta(null)).toBe("—");
  });
  it("totaliza comision y neto sin envios cancelados", () => {
    const t = totalesEnvios([envio({}), envio({ id: 2, estado: "cancelado" }), envio({ id: 3, comisionMonto: 100, montoALiquidar: 900 })]);
    expect(t).toEqual({ comision: 600, aLiquidar: 6400 });
  });
  it("mapea errores", () => {
    expect(mensajeErrorOrdenes({ status: 403 })).toContain("permiso");
    expect(mensajeErrorOrdenes({ status: 0 })).toContain("conexión");
  });
  it("cada estado tiene siempre el mismo tono de chip (2026-12-12)", () => {
    expect(tonoEstado("pendiente_pago")).toBe("espera");
    expect(tonoEstado("pagada")).toBe("pagado");
    expect(tonoEstado("pagado")).toBe("pagado");
    expect(tonoEstado("en_preparacion")).toBe("proceso");
    expect(tonoEstado("por_despachar")).toBe("proceso");
    expect(tonoEstado("despachada")).toBe(tonoEstado("despachado"));
    expect(tonoEstado("entregada")).toBe("exito");
    expect(tonoEstado("reembolsada")).toBe("cerrado");
    expect(tonoEstado("cancelado")).toBe("cerrado");
    expect(tonoEstado("fallido")).toBe("alerta");
    expect(tonoEstado("devuelto")).toBe("exito");
    expect(tonoEstado("otro")).toBe("neutro");
    expect(tonoEstado(null)).toBe("neutro");
  });
  it("medio de pago con pasarela, direccion y filtros activos", () => {
    expect(textoMedioPago("tarjeta", "webpay")).toBe("Tarjeta (Webpay)");
    expect(textoMedioPago("tarjeta", "simulada")).toBe("Tarjeta (pago de prueba)");
    expect(textoMedioPago("transferencia", "webpay")).toBe("Transferencia");
    expect(textoMedioPago(null)).toBe("—");
    expect(textoDireccion({ calle: "Av. Irarrázaval", numero: "3450", complemento: "local 2" })).toBe("Av. Irarrázaval 3450, local 2");
    expect(textoDireccion(null)).toBe("—");
    expect(filtrosActivos({ estado: "pagada", q: "  ", desde: "2026-11-01" })).toBe(2);
    const limpio = paramsSinFiltros();
    expect(Object.keys(limpio).sort()).toEqual(["comuna", "desde", "estado", "hasta", "medioPago", "pagina", "problema", "q"]);
    expect(Object.values(limpio).every((v) => v === null)).toBeTrue();
  });
  it("mapea errores de documentos", () => {
    expect(mensajeErrorDocumentos({ status: 409, error: { error: { code: "ORDEN_NO_PAGADA" } } })).toContain("no está pagada");
    expect(mensajeErrorDocumentos({ status: 403 })).toContain("nivel total");
    expect(mensajeErrorDocumentos({ status: 404 })).toContain("no existe");
    expect(mensajeErrorDocumentos({ status: 0 })).toContain("conexión");
  });
});

describe("filtro Con problema (2026-12-12)", () => {
  it("se envia como problema=1 y cuenta como filtro activo", () => {
    expect(construirParamsProblema()).toBe("1");
    expect(filtrosActivos({ problema: "1" })).toBe(1);
  });
});

import { construirParams as construirParamsOrdenes } from "./ordenes.service";
function construirParamsProblema(): string | null {
  return construirParamsOrdenes({ problema: "1" }).get("problema");
}
