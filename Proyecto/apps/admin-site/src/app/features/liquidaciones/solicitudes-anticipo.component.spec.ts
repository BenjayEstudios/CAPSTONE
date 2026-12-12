import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting, TestRequest } from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { environment } from "../../../environments/environment";
import { Liquidacion, SolicitudAnticipo } from "../../core/models/liquidaciones.models";
import { SessionState } from "../../core/state/session.state";
import { SolicitudesAnticipoComponent } from "./solicitudes-anticipo.component";

const base = environment.apiUrl;
const esLista = (r: { urlWithParams: string }) => r.urlWithParams.startsWith(`${base}/liquidaciones/solicitudes?`);
const esProveedores = (r: { urlWithParams: string }) => r.urlWithParams.startsWith(`${base}/proveedores?`);
const esPendientes = (r: { url: string }) => r.url.endsWith("/admin/pendientes");

const sol = (p: Partial<SolicitudAnticipo> = {}): SolicitudAnticipo => ({
  id: 4, proveedorId: 2, proveedorNombre: "Los Andes Food Service", estado: "pendiente", cantidadEnvios: 2,
  montoBruto: 141800, comision: 10546, comisionAnticipo: 3000, montoNeto: 128254, tramo: "Menos de $300.000: $3.000 fijo",
  envios: [
    { envioId: 11, ordenId: 6, ordenCodigo: "CM-10006", cliente: "Pastelería Dulce Hogar SpA", entregadoEn: "2026-09-17T15:55:00.000Z", montoBruto: 89510, comision: 6762, montoNeto: 82748 },
    { envioId: 15, ordenId: 9, ordenCodigo: "CM-10009", cliente: "Café Central", entregadoEn: "2026-09-18T15:00:00.000Z", montoBruto: 52290, comision: 3784, montoNeto: 48506 }
  ],
  solicitadaEn: "2026-12-12T15:30:00.000Z", solicitadaPor: 7, resueltaEn: null, resueltaPor: null, motivoRechazo: null, liquidacionId: null, ...p
});
const LIQ: Liquidacion = {
  id: 1050, proveedorId: 2, proveedorNombre: "Los Andes Food Service", periodoDesde: "2026-09-17", periodoHasta: "2026-09-18",
  montoBruto: 141800, comision: 10546, montoNeto: 128254, estado: "pendiente", pagadaEn: null, tipo: "anticipada", comisionAnticipo: 3000, corridaId: 31
};
const pagina = (items: SolicitudAnticipo[]) => ({ items, pagina: 1, tamano: 20, total: items.length, totalPaginas: 1 });

describe("SolicitudesAnticipoComponent (2026-12-12, contrato v2)", () => {
  let http: HttpTestingController;
  let f: ComponentFixture<SolicitudesAnticipoComponent>;
  const el = () => f.nativeElement as HTMLElement;
  const q = <T extends HTMLElement = HTMLElement>(id: string) => el().querySelector<T>(`[data-testid='${id}']`);
  const texto = (e: Element | null) => (e?.textContent ?? "").replace(/\s+/g, " ").trim();
  /** Texto de cada hijo (celdas de una fila, o dt/dd de un dl) separado por " | ". */
  const partes = (e: Element | null) => Array.from(e?.querySelectorAll(":scope > th, :scope > td, :scope > div > dt, :scope > div > dd") ?? []).map(texto).join(" | ");
  const tick = () => new Promise((r) => setTimeout(r));
  const params = (req: TestRequest) => new URL(req.request.urlWithParams, "http://x").searchParams;
  const pinchar = async (e: HTMLElement | null) => {
    e!.click();
    f.detectChanges(); // como en la app: la vista se actualiza antes de que corra el foco diferido
    await f.whenStable();
    f.detectChanges();
  };
  /** Lo que se pide tras resolver: la lista y el contador del menu. */
  const trasResolver = (items: SolicitudAnticipo[]) => {
    http.expectOne(esLista).flush(pagina(items));
    for (const r of http.match(esPendientes)) r.flush({ liquidaciones: 1, anticipos: 0 });
  };

  async function montar(url = "/", nivel: "total" | "parcial" = "total", items = [sol()]) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionState).iniciar("t", {
      id: "1", nombre: "Admin", email: "admin@cotizapp.test", organizacionId: "1", rol: "admin_general", permisos: { liquidar_proveedor: nivel }
    });
    await TestBed.inject(Router).navigateByUrl(url);
    f = TestBed.createComponent(SolicitudesAnticipoComponent);
    f.detectChanges();
    await f.whenStable();
    const lista = http.expectOne(esLista);
    lista.flush(pagina(items));
    http.expectOne(esProveedores).flush({ items: [{ id: 2, razonSocial: "Los Andes Food Service" }], pagina: 1, tamano: 100, total: 1, totalPaginas: 1 });
    f.detectChanges();
    return lista;
  }

  async function abrirDetalle(nivel: "total" | "parcial" = "total", s = sol()) {
    await montar("/?solicitud=4", nivel, [s]);
    http.expectOne(`${base}/liquidaciones/solicitudes/4`).flush(s);
    f.detectChanges();
  }

  afterEach(() => http.verify());

  it("por defecto lista las pendientes; los filtros van a la URL y a la consulta", async () => {
    const lista = await montar();
    expect(params(lista).get("estado")).toBe("pendiente");
    expect(params(lista).get("pagina")).toBe("1");
    const fila = texto(q("fila-solicitud-4"));
    expect(fila).toContain("#4");
    expect(fila).toContain("Los Andes Food Service");
    expect(fila).toContain("$128.254");
    expect(fila).toContain("Pendiente");

    f.componentInstance.onEstado("");
    await f.whenStable();
    expect(TestBed.inject(Router).url).toContain("estado=todas");
    const todas = http.expectOne(esLista);
    expect(params(todas).has("estado")).toBeFalse();
    todas.flush(pagina([]));

    f.componentInstance.onProveedor("2");
    await f.whenStable();
    http.expectOne(esLista).flush(pagina([]));
    f.componentInstance.onDesde("2026-12-01");
    await f.whenStable();
    const ultima = http.expectOne(esLista);
    expect(params(ultima).get("proveedorId")).toBe("2");
    expect(params(ultima).get("desde")).toBe("2026-12-01");
    expect(params(ultima).has("estado")).toBeFalse();
    ultima.flush(pagina([]));
    f.detectChanges();
    expect(texto(q("sin-solicitudes"))).toBe("No hay solicitudes que coincidan con los filtros.");
  });

  it("el detalle muestra los envios (folio, cliente, fecha, montos) y los totales con el tramo", async () => {
    await abrirDetalle();
    const filas = Array.from(el().querySelectorAll("[data-testid='envios-solicitud'] tbody tr")).map(partes);
    expect(filas[0]).toBe("CM-10006 #11 | Pastelería Dulce Hogar SpA | 17-09-2026 | $89.510 | $6.762 | $82.748");
    const tot = partes(q("totales-solicitud"));
    expect(tot).toContain("Bruto | $141.800");
    expect(tot).toContain("Comisión Cotizapp | −$10.546");
    expect(tot).toContain("Tramo: Menos de $300.000: $3.000 fijo");
    expect(texto(q("neto-solicitud"))).toBe("$128.254");
  });

  it("aprobar en dos pasos envia netoConfirmado = neto de la solicitud y actualiza lista y contador", async () => {
    await abrirDetalle();
    await pinchar(q("aprobar"));
    expect(texto(q("confirmar-aprobacion"))).toContain("¿Aprobar y liquidar $128.254 a Los Andes Food Service?");
    await tick();
    expect(document.activeElement).toBe(q("confirmar-aprobar"));
    await pinchar(q("confirmar-aprobar"));
    const req = http.expectOne(`${base}/liquidaciones/solicitudes/4/aprobar`);
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({ netoConfirmado: 128254 });
    req.flush({ solicitud: sol({ estado: "aprobada", liquidacionId: 1050, resueltaEn: "2026-12-12T16:00:00.000Z" }), liquidacion: LIQ, corridaId: 31 });
    trasResolver([]);
    f.detectChanges();
    expect(texto(q("aviso-solicitud"))).toContain("se creó la liquidación anticipada #1050 por $128.254 (nómina N° 31)");
    expect(texto(q("estado-solicitud"))).toBe("Aprobada");
    expect(q("aprobar")).toBeNull();
    expect(q("ver-liquidacion")!.getAttribute("href")).toBe("/liquidaciones?liquidacion=1050");
  });

  it("409 ACUMULADO_CAMBIO: muestra el monto de antes y de ahora y aprueba con el nuevo", async () => {
    await abrirDetalle();
    await pinchar(q("aprobar"));
    await pinchar(q("confirmar-aprobar"));
    http.expectOne(`${base}/liquidaciones/solicitudes/4/aprobar`).flush(
      { error: { code: "ACUMULADO_CAMBIO", message: "x", detalle: { montoBruto: 89510, comision: 6762, comisionAnticipo: 3000, montoNeto: 79748, tramo: "Menos de $300.000: $3.000 fijo" } } },
      { status: 409, statusText: "Conflict" }
    );
    f.detectChanges();
    const cambio = q("monto-cambio")!;
    expect(texto(cambio)).toContain("El monto cambió de $128.254 a $79.748.");
    expect(partes(cambio.querySelector("tbody tr"))).toBe("Bruto | $141.800 | $89.510");
    expect(cambio.getAttribute("role")).toBe("alert");
    expect(q("rechazar-tras-cambio")).not.toBeNull();
    expect(texto(q("confirmar-aprobar"))).toBe("Aprobar con $79.748");
    await pinchar(q("confirmar-aprobar"));
    const req = http.expectOne(`${base}/liquidaciones/solicitudes/4/aprobar`);
    expect(req.request.body).toEqual({ netoConfirmado: 79748 });
    req.flush({ solicitud: sol({ estado: "aprobada", liquidacionId: 1051 }), liquidacion: { ...LIQ, id: 1051, montoNeto: 79748 }, corridaId: null });
    trasResolver([]);
    f.detectChanges();
    expect(texto(q("aviso-solicitud"))).toContain("#1051 por $79.748");
  });

  it("LIQUIDACION_EN_CURSO ofrece reintentar; SOLICITUD_NO_PENDIENTE avisa y recarga", async () => {
    await abrirDetalle();
    await pinchar(q("aprobar"));
    await pinchar(q("confirmar-aprobar"));
    http.expectOne(`${base}/liquidaciones/solicitudes/4/aprobar`).flush({ error: { code: "LIQUIDACION_EN_CURSO", message: "x" } }, { status: 409, statusText: "Conflict" });
    f.detectChanges();
    expect(texto(q("error-accion"))).toContain("Reintenta en unos minutos");
    await pinchar(q("reintentar-aprobar"));
    http.expectOne(`${base}/liquidaciones/solicitudes/4/aprobar`).flush({ error: { code: "SOLICITUD_NO_PENDIENTE", message: "x" } }, { status: 409, statusText: "Conflict" });
    http.expectOne(esLista).flush(pagina([]));
    http.expectOne(`${base}/liquidaciones/solicitudes/4`).flush(sol({ estado: "cancelada", resueltaEn: "2026-12-12T16:00:00.000Z" }));
    for (const r of http.match(esPendientes)) r.flush({});
    f.detectChanges();
    expect(texto(q("error-accion"))).toContain("La solicitud ya se resolvió");
    expect(texto(q("estado-solicitud"))).toBe("Cancelada");
    expect(q("aprobar")).toBeNull();
  });

  it("rechazar exige un motivo de 5 a 300 caracteres y lo envia", async () => {
    await abrirDetalle();
    await pinchar(q("rechazar"));
    const campo = q<HTMLTextAreaElement>("campo-motivo")!;
    await tick();
    expect(document.activeElement).toBe(campo);
    expect(campo.getAttribute("maxlength")).toBe("300");
    await pinchar(q("confirmar-rechazo"));
    expect(texto(q("error-motivo"))).toContain("Escribe el motivo");
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    const escribir = (v: string) => {
      campo.value = v;
      campo.dispatchEvent(new Event("input"));
      f.detectChanges();
    };
    escribir("  no ");
    await pinchar(q("confirmar-rechazo"));
    expect(texto(q("error-motivo"))).toBe("El motivo debe tener al menos 5 caracteres.");
    http.expectNone(`${base}/liquidaciones/solicitudes/4/rechazar`);

    escribir("  Faltan las guías firmadas de CM-10006. ");
    await pinchar(q("confirmar-rechazo"));
    const req = http.expectOne(`${base}/liquidaciones/solicitudes/4/rechazar`);
    expect(req.request.body).toEqual({ motivo: "Faltan las guías firmadas de CM-10006." });
    req.flush({ solicitud: sol({ estado: "rechazada", motivoRechazo: "Faltan las guías firmadas de CM-10006.", resueltaEn: "2026-12-12T16:00:00.000Z" }) });
    trasResolver([]);
    f.detectChanges();
    expect(texto(q("aviso-solicitud"))).toContain("Solicitud rechazada");
    expect(texto(q("motivo-rechazo"))).toBe("Faltan las guías firmadas de CM-10006.");
  });

  it("con liquidar_proveedor parcial ve el detalle pero no puede aprobar ni rechazar", async () => {
    await abrirDetalle("parcial");
    expect(q("detalle-solicitud")).not.toBeNull();
    expect(q("aprobar")).toBeNull();
    expect(q("rechazar")).toBeNull();
  });
});
