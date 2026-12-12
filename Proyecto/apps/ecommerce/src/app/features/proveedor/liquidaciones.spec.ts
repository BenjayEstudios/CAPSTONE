import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "../../../environments/environment";
import { Liquidacion, VistaPreviaAnticipada } from "../../core/proveedor/panel-proveedor.service";
import { ERRORES_ANTICIPO, LiquidacionesProveedorComponent, textoFechaPago, textoMotivoAnticipo, textoPeriodo } from "./liquidaciones.component";

const API = environment.apiUrl;
const liq = (id: number, desde: string, hasta: string, neto: number, estado: Liquidacion["estado"], pagadaEn: string | null): Liquidacion => ({
  id, proveedorId: 2, periodoDesde: desde, periodoHasta: hasta, montoBruto: neto + 8000, comision: 8000, montoNeto: neto, estado, pagadaEn
});
const LISTA = [
  liq(14, "2026-10-12", "2026-10-18", 97367, "pendiente", null),
  liq(10, "2026-09-28", "2026-10-04", 48506, "pagada", "2026-10-06T14:00:00Z")
];
const ALERTAS = {
  documentos: [], stockBajo: [], enviosPorDespachar: 0, ofertas: { publicadas: 13, borradores: 0 },
  porCobrar: { entregadoSinLiquidar: 30000, liquidacionesPendientes: 97367, total: 127367, proximaLiquidacion: "2026-11-24" }
};

const TRAMOS = ["Menos de $300.000: $3.000 fijo", "$300.000 a $1.999.999: 1,5% con tope de $10.000", "$2.000.000 o más: 1% sin tope"];
const VISTA: VistaPreviaAnticipada = {
  disponible: true, motivo: null, mensaje: null,
  acumulado: { envios: 3, montoBruto: 513020, comision: 33346, montoNeto: 479674, desde: "2026-11-09", hasta: "2026-11-20" },
  comisionAnticipo: 7195, netoARecibir: 472479, tramo: TRAMOS[1]!, tramos: TRAMOS, solicitudAbierta: null
};
const ANTICIPADA: Liquidacion = {
  id: 1050, proveedorId: 2, periodoDesde: "2026-11-09", periodoHasta: "2026-11-20", montoBruto: 513020, comision: 33346, comisionAnticipo: 7195,
  montoNeto: 472479, estado: "pendiente", pagadaEn: null, tipo: "anticipada", corridaId: 7
};

describe("Liquidaciones del proveedor (KAN-111)", () => {
  let ctrl: HttpTestingController;

  async function montar(total = LISTA.length) {
    TestBed.configureTestingModule({ imports: [LiquidacionesProveedorComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(LiquidacionesProveedorComponent);
    f.detectChanges();
    ctrl.expectOne(`${API}/alertas/proveedor`).flush(ALERTAS);
    ctrl.expectOne(`${API}/liquidaciones/mias?pagina=1&tamano=20`).flush({ items: LISTA, total, pagina: 1, totalPaginas: Math.ceil(total / 20) });
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  const texto = (el: Element) => el.textContent!.replace(/\s+/g, " ").trim();
  const celdas = (tr: Element) => Array.from(tr.querySelectorAll(":scope > th, :scope > td")).map(texto);

  it("por cobrar: lo entregado sin liquidar mas las liquidaciones sin pagar, y la proxima liquidacion", async () => {
    const el = (await montar()).nativeElement as HTMLElement;
    expect(texto(el.querySelector(".por-cobrar .monto")!)).toBe("$127.367");
    const pc = texto(el.querySelector(".por-cobrar")!);
    expect(pc).toContain("$30.000");
    expect(pc).toContain("$97.367");
    expect(pc).toContain("martes, 24 de noviembre");
  });

  it("lista: periodo, bruto, comision, neto, estado y fecha de pago", async () => {
    const el = (await montar()).nativeElement as HTMLElement;
    expect(Array.from(el.querySelectorAll(".tabla > thead th")).map(texto).slice(0, 6)).toEqual(["Período", "Bruto", "Comisión", "Neto", "Estado", "Fecha de pago"]);
    const [pendiente, pagada] = Array.from(el.querySelectorAll(".tabla > tbody > tr"));
    expect(celdas(pendiente!).slice(0, 6)).toEqual(["12 al 18 oct", "$105.367", "−$8.000", "$97.367", "Por pagar", "—"]);
    expect(celdas(pagada!).slice(0, 6)).toEqual(["28 sept al 4 oct", "$56.506", "−$8.000", "$48.506", "Pagada", "6 oct"]);
  });

  it("ver envios abre el detalle de la liquidacion con sus envios y el total", async () => {
    const f = await montar();
    const c = f.componentInstance;
    const p = c.alternar(LISTA[0]!);
    ctrl.expectOne(`${API}/liquidaciones/mias/14`).flush({
      ...LISTA[0],
      envios: [
        { envioId: 17, ordenId: 9, ordenCodigo: "CM-10009", entregadoEn: "2026-10-14T12:45:00Z", montoBruto: 105400, comision: 8033, montoNeto: 97367 }
      ]
    });
    await p;
    f.detectChanges();
    const detalle = f.nativeElement.querySelector("tr.detalle") as HTMLElement;
    expect(celdas(detalle.querySelector(".envios tbody tr")!)).toEqual(["CM-10009", "14 oct", "$105.400", "−$8.033", "$97.367"]);
    expect(texto(detalle.querySelector("tfoot")!)).toContain("1 envío");
    c.alternar(LISTA[0]!);
    f.detectChanges();
    expect(f.nativeElement.querySelector("tr.detalle")).toBeNull();
  });

  it("ver mas trae la pagina siguiente", async () => {
    const f = await montar(25);
    const c = f.componentInstance;
    expect(texto(f.nativeElement.querySelector(".mas"))).toContain("2 de 25");
    const p = c.verMas();
    ctrl.expectOne(`${API}/liquidaciones/mias?pagina=2&tamano=20`).flush({ items: [liq(1, "2026-08-31", "2026-09-06", 105270, "pagada", "2026-09-08T14:00:00Z")], total: 25, pagina: 2, totalPaginas: 2 });
    await p;
    expect(c.liquidaciones()).toHaveSize(3);
  });

  it("una anticipada lleva su insignia y la comision de anticipo; el detalle descuenta el anticipo", async () => {
    TestBed.configureTestingModule({ imports: [LiquidacionesProveedorComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(LiquidacionesProveedorComponent);
    f.detectChanges();
    ctrl.expectOne(`${API}/alertas/proveedor`).flush(ALERTAS);
    ctrl.expectOne(`${API}/liquidaciones/mias?pagina=1&tamano=20`).flush({ items: [ANTICIPADA, ...LISTA], total: 3, pagina: 1, totalPaginas: 1 });
    await f.whenStable();
    f.detectChanges();
    const [anticipada, semanal] = Array.from((f.nativeElement as HTMLElement).querySelectorAll(".tabla > tbody > tr"));
    expect(celdas(anticipada!).slice(0, 4)).toEqual(["9 al 20 nov Anticipada", "$513.020", "−$33.346 −$7.195 anticipo", "$472.479"]);
    expect(semanal!.querySelector(".tag.tipo")).toBeNull();

    const p = f.componentInstance.alternar(ANTICIPADA);
    ctrl.expectOne(`${API}/liquidaciones/mias/1050`).flush({ ...ANTICIPADA, envios: [{ envioId: 1, ordenId: 2, ordenCodigo: "CM-1", entregadoEn: "2026-11-10T12:00:00Z", montoBruto: 513020, comision: 33346, montoNeto: 479674 }] });
    await p;
    f.detectChanges();
    const pie = Array.from(f.nativeElement.querySelectorAll("tr.detalle tfoot tr")).map((tr) => celdas(tr as Element));
    expect(pie).toEqual([
      ["1 envío", "$513.020", "−$33.346", "$479.674"],
      ["Comisión por depósito anticipado", "−$7.195"],
      ["Neto depositado", "$472.479"]
    ]);
  });

  it("deposito anticipado: muestra acumulado, comision, tramo y neto, y confirma con el neto que vio", async () => {
    const f = await montar();
    const c = f.componentInstance;
    const abrir = c.abrirAnticipo();
    ctrl.expectOne(`${API}/liquidaciones/anticipada`).flush(VISTA);
    await abrir;
    f.detectChanges();
    const panel = f.nativeElement.querySelector("[data-testid='panel-anticipo']") as HTMLElement;
    const t = texto(panel);
    expect(t).toContain("El depósito normal es el martes; si lo pides antes, Cotizapp cobra esta comisión.");
    expect(t).toContain("Acumulado pendiente (neto)");
    expect(t).toContain("$479.674");
    expect(t).toContain("3 envíos entregados · 9 al 20 nov");
    expect(t).toContain("−$7.195");
    expect(texto(panel.querySelector("[data-testid='neto-a-recibir']")!)).toBe("$472.479");
    const filas = Array.from(panel.querySelectorAll(".tramos tr"));
    expect(filas.length).toBe(3);
    expect(filas[1]!.classList).toContain("aplicado");
    expect(texto(filas[1]!)).toContain("Tu tramo");

    const p = c.confirmarAnticipo();
    const req = ctrl.expectOne(`${API}/liquidaciones/anticipada`);
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({ netoConfirmado: 472479 });
    req.flush({ liquidacion: ANTICIPADA, corridaId: 7 }, { status: 201, statusText: "Created" });
    await Promise.resolve();
    await Promise.resolve();
    ctrl.expectOne(`${API}/alertas/proveedor`).flush(ALERTAS);
    ctrl.expectOne(`${API}/liquidaciones/mias?pagina=1&tamano=20`).flush({ items: [ANTICIPADA, ...LISTA], total: 3, pagina: 1, totalPaginas: 1 });
    await p;
    f.detectChanges();
    expect(c.anticipoAbierto()).toBeFalse();
    expect(texto(f.nativeElement.querySelector(".mensaje.ok"))).toContain("Pedimos tu depósito anticipado por $472.479");
  });

  it("deposito anticipado: 409 ACUMULADO_CAMBIO recalcula y avisa; LIQUIDACION_EN_CURSO solo avisa", async () => {
    const f = await montar();
    const c = f.componentInstance;
    const abrir = c.abrirAnticipo();
    ctrl.expectOne(`${API}/liquidaciones/anticipada`).flush(VISTA);
    await abrir;

    let p = c.confirmarAnticipo();
    ctrl.expectOne((r) => r.method === "POST" && r.url === `${API}/liquidaciones/anticipada`).flush({ error: { code: "ACUMULADO_CAMBIO", message: "x" } }, { status: 409, statusText: "Conflict" });
    await Promise.resolve();
    await Promise.resolve();
    ctrl.expectOne((r) => r.method === "GET" && r.url === `${API}/liquidaciones/anticipada`).flush({ ...VISTA, netoARecibir: 500000, comisionAnticipo: 7500 });
    await p;
    f.detectChanges();
    expect(texto(f.nativeElement.querySelector("[data-testid='aviso-anticipo']"))).toBe(ERRORES_ANTICIPO["ACUMULADO_CAMBIO"]!);
    expect(texto(f.nativeElement.querySelector("[data-testid='neto-a-recibir']"))).toBe("$500.000");

    p = c.confirmarAnticipo();
    const req = ctrl.expectOne((r) => r.method === "POST" && r.url === `${API}/liquidaciones/anticipada`);
    expect(req.request.body).toEqual({ netoConfirmado: 500000 });
    req.flush({ error: { code: "LIQUIDACION_EN_CURSO", message: "x" } }, { status: 409, statusText: "Conflict" });
    await p;
    f.detectChanges();
    ctrl.expectNone((r) => r.method === "GET" && r.url === `${API}/liquidaciones/anticipada`);
    expect(texto(f.nativeElement.querySelector("[data-testid='aviso-anticipo']"))).toContain("Inténtalo de nuevo en unos minutos");
    expect(c.anticipoAbierto()).toBeTrue();
  });

  it("deposito anticipado no disponible: explica el motivo y muestra la solicitud abierta", async () => {
    const f = await montar();
    const abrir = f.componentInstance.abrirAnticipo();
    ctrl.expectOne(`${API}/liquidaciones/anticipada`).flush({
      ...VISTA, disponible: false, motivo: "ANTICIPO_ABIERTO", mensaje: "Ya tienes un depósito anticipado pendiente de pago.", solicitudAbierta: ANTICIPADA
    });
    await abrir;
    f.detectChanges();
    const panel = f.nativeElement.querySelector("[data-testid='panel-anticipo']") as HTMLElement;
    expect(texto(panel.querySelector("[data-testid='motivo-anticipo']")!)).toBe("Ya tienes un depósito anticipado pendiente de pago.");
    expect(texto(panel.querySelector(".abierta")!)).toContain("$472.479");
    expect(panel.querySelector(".btn-primary")).toBeNull();
    expect(textoMotivoAnticipo({ mensaje: null, motivo: "SIN_PENDIENTES" })).toBe("No tienes entregas pendientes de liquidar.");
  });

  it("textos de periodo y fecha", () => {
    expect(textoPeriodo("2026-10-12", "2026-10-18")).toBe("12 al 18 oct");
    expect(textoPeriodo("2026-09-28", "2026-10-04")).toBe("28 sept al 4 oct");
    expect(textoFechaPago(null)).toBe("—");
  });
});
