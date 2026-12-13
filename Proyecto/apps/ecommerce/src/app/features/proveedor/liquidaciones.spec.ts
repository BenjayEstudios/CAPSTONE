import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { fakeAsync, flush, flushMicrotasks, TestBed, tick } from "@angular/core/testing";
import { environment } from "../../../environments/environment";
import { EnvioElegibleAnticipo, Liquidacion, SolicitudAnticipo, VistaPreviaAnticipada } from "../../core/proveedor/panel-proveedor.service";
import { ERRORES_CANCELAR, enviosNoElegibles, ERRORES_ANTICIPO, ESPERA_RECALCULO_MS, LiquidacionesProveedorComponent, textoFechaPago, textoMotivoAnticipo, textoPeriodo } from "./liquidaciones.component";
import { HttpErrorResponse } from "@angular/common/http";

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

/** Seleccion de entregas (2026-12-12, tarde). */
const ELEGIBLES: EnvioElegibleAnticipo[] = [
  { envioId: 12, ordenId: 40, ordenCodigo: "CM-90412", cliente: "Almacén Don Pepe", entregadoEn: "2026-12-09T15:00:00.000Z", montoBruto: 100000, comision: 10000, montoNeto: 90000 },
  { envioId: 15, ordenId: 41, ordenCodigo: "CM-90415", cliente: "Restorán La Ola", entregadoEn: "2026-12-10T15:00:00.000Z", montoBruto: 100000, comision: 10000, montoNeto: 90000 },
  { envioId: 18, ordenId: 44, ordenCodigo: "CM-90418", cliente: "Panadería Sol", entregadoEn: "2026-12-12T15:00:00.000Z", montoBruto: 50000, comision: 5000, montoNeto: 45000 }
];
/** Lo que responderia el backend para esa seleccion (la comision la calcula el, aca es un fijo de prueba). */
function vistaSel(ids: number[], elegibles = ELEGIBLES): VistaPreviaAnticipada {
  const els = elegibles.filter((e) => ids.includes(e.envioId));
  const suma = (k: "montoBruto" | "comision" | "montoNeto") => els.reduce((a, e) => a + e[k], 0);
  return {
    disponible: true, motivo: null, mensaje: null,
    acumulado: { envios: els.length, montoBruto: suma("montoBruto"), comision: suma("comision"), montoNeto: suma("montoNeto"), desde: els[0]!.entregadoEn.slice(0, 10), hasta: els.at(-1)!.entregadoEn.slice(0, 10) },
    comisionAnticipo: 3000, netoARecibir: suma("montoNeto") - 3000, tramo: TRAMOS[0]!, tramos: TRAMOS, solicitudAbierta: null,
    elegibles, seleccion: ids
  };
}

/** Contrato v2: solicitudes de anticipo que aprueba el admin. */
const sol = (id: number, estado: SolicitudAnticipo["estado"], extra: Partial<SolicitudAnticipo> = {}): SolicitudAnticipo => ({
  id, proveedorId: 2, estado, cantidadEnvios: 3, montoBruto: 250000, comision: 25000, comisionAnticipo: 3000, montoNeto: 222000,
  tramo: TRAMOS[0]!, envios: ELEGIBLES.map((e) => ({ ...e })), solicitadaEn: "2026-12-12T06:30:00.000Z",
  resueltaEn: null, motivoRechazo: null, liquidacionId: null, ...extra
});
const PENDIENTE = sol(4, "pendiente");
const vistaConPendiente = (solicitudes: SolicitudAnticipo[] = [PENDIENTE]): VistaPreviaAnticipada => ({
  disponible: false, motivo: "SOLICITUD_PENDIENTE", mensaje: "Ya tienes una solicitud esperando aprobación.",
  acumulado: { envios: 0, montoBruto: 0, comision: 0, montoNeto: 0, desde: null, hasta: null },
  comisionAnticipo: 0, netoARecibir: 0, tramo: null, tramos: TRAMOS, solicitudAbierta: null,
  elegibles: [], seleccion: [], solicitudPendiente: PENDIENTE, solicitudes
});

describe("Liquidaciones del proveedor (KAN-111)", () => {
  let ctrl: HttpTestingController;

  /** Al entrar tambien se pide el estado del anticipo (contrato v2); `resumen` es su respuesta (null = falla). */
  async function montar(total = LISTA.length, resumen: object | null = VISTA) {
    TestBed.configureTestingModule({ imports: [LiquidacionesProveedorComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(LiquidacionesProveedorComponent);
    f.detectChanges();
    ctrl.expectOne(`${API}/alertas/proveedor`).flush(ALERTAS);
    ctrl.expectOne(`${API}/liquidaciones/mias?pagina=1&tamano=20`).flush({ items: LISTA, total, pagina: 1, totalPaginas: Math.ceil(total / 20) });
    await new Promise((r) => setTimeout(r));
    const inicial = ctrl.expectOne((r) => r.method === "GET" && r.urlWithParams === `${API}/liquidaciones/anticipada`);
    if (resumen) inicial.flush(resumen);
    else inicial.flush({ error: { code: "INTERNO", message: "x" } }, { status: 500, statusText: "Error" });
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
    await new Promise((r) => setTimeout(r));
    ctrl.expectOne(`${API}/liquidaciones/anticipada`).flush(VISTA);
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

  describe("deposito anticipado con seleccion de entregas", () => {
    const URL = `${API}/liquidaciones/anticipada`;
    let f: ReturnType<typeof TestBed.createComponent<LiquidacionesProveedorComponent>>;
    const el = () => f.nativeElement as HTMLElement;
    const q = <T extends HTMLElement = HTMLElement>(id: string) => el().querySelector<T>(`[data-testid='${id}']`);
    const casilla = (id: number | "todas") => q<HTMLInputElement>(id === "todas" ? "casilla-todas" : `casilla-envio-${id}`)!;
    const continuar = () => q<HTMLButtonElement>("continuar-anticipo")!;
    const pinchar = (e: HTMLElement) => {
      e.click();
      f.detectChanges();
    };
    const responder = (url: string, cuerpo: object) => {
      ctrl.expectOne((r) => r.method === "GET" && r.urlWithParams === url).flush(cuerpo);
      flushMicrotasks();
      f.detectChanges();
    };

    /** Entra a la pestana (el GET inicial responde `vista`) y, si no hay solicitud pendiente, abre el panel. */
    function abrir(vista: VistaPreviaAnticipada = vistaSel([12, 15, 18])) {
      TestBed.configureTestingModule({ imports: [LiquidacionesProveedorComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
      ctrl = TestBed.inject(HttpTestingController);
      f = TestBed.createComponent(LiquidacionesProveedorComponent);
      f.detectChanges();
      ctrl.expectOne(`${API}/alertas/proveedor`).flush(ALERTAS);
      ctrl.expectOne(`${API}/liquidaciones/mias?pagina=1&tamano=20`).flush({ items: LISTA, total: 2, pagina: 1, totalPaginas: 1 });
      flushMicrotasks();
      responder(URL, vista);
      if (vista.solicitudPendiente) return;
      pinchar(q("boton-anticipo")!);
      responder(URL, vista);
      tick();
    }

    it("abre con todas las entregas marcadas, la tabla y los totales que manda el backend", fakeAsync(() => {
      abrir();
      expect(texto(q("panel-anticipo")!)).toContain("Elige qué entregas adelantar: lo que no marques se paga el martes, sin comisión.");
      const filas = Array.from(el().querySelectorAll("[data-testid='tabla-elegibles'] tbody tr"));
      expect(filas.length).toBe(3);
      expect(celdas(filas[0]!).slice(1)).toEqual(["CM-90412Envío #12", "Almacén Don Pepe", "9 dic", "$100.000", "−$10.000", "$90.000"]);
      expect(ELEGIBLES.every((e) => casilla(e.envioId).checked)).toBeTrue();
      expect(casilla(12).labels![0]!.textContent).toContain("Adelantar la orden CM-90412");
      expect(casilla("todas").checked).toBeTrue();
      expect(casilla("todas").indeterminate).toBeFalse();
      expect(texto(q("cuenta-marcadas")!)).toBe("3 de 3 marcadas");
      expect(texto(q("monto-elegido")!)).toBe("$225.000");
      expect(texto(q("comision-anticipo")!)).toBe("−$3.000");
      expect(texto(q("neto-a-recibir")!)).toBe("$222.000");
      expect(texto(q("anuncio-totales")!)).toContain("recibes $222.000");
      expect(continuar().disabled).toBeFalse();
      flush();
    }));

    it("desmarcar pide la vista previa con ?envios= de la seleccion, tras la espera, y descarta respuestas viejas", fakeAsync(() => {
      abrir();
      pinchar(casilla(15));
      expect(q("recalculando")).not.toBeNull();
      expect(continuar().disabled).toBeTrue();
      tick(ESPERA_RECALCULO_MS - 50);
      pinchar(casilla(18)); // reinicia la espera: un solo pedido con lo ultimo
      tick(ESPERA_RECALCULO_MS - 50);
      ctrl.expectNone((r) => r.url.startsWith(URL));
      tick(50);
      const viejo = ctrl.expectOne(`${URL}?envios=12`);

      pinchar(casilla(18)); // cambia otra vez antes de que llegue la respuesta
      tick(ESPERA_RECALCULO_MS);
      responder(`${URL}?envios=12,18`, vistaSel([12, 18]));
      viejo.flush(vistaSel([12])); // llega tarde: no pisa la vista
      flushMicrotasks();
      f.detectChanges();
      expect(f.componentInstance.vistaPrevia()!.seleccion).toEqual([12, 18]);
      expect(texto(q("monto-elegido")!)).toBe("$135.000");
      expect(texto(q("neto-a-recibir")!)).toBe("$132.000");
      expect(q("recalculando")).toBeNull();
      expect(continuar().disabled).toBeFalse();
      expect(texto(continuar())).toBe("Continuar con 2 entregas");
      flush();
    }));

    it("marcar/desmarcar todo, con estado indeterminado; sin seleccion no se pide nada y no se puede continuar", fakeAsync(() => {
      abrir();
      pinchar(casilla(12));
      expect(casilla("todas").indeterminate).toBeTrue();
      expect(casilla("todas").checked).toBeFalse();
      pinchar(casilla("todas")); // marca todas
      expect(ELEGIBLES.every((e) => casilla(e.envioId).checked)).toBeTrue();
      expect(casilla("todas").indeterminate).toBeFalse();
      pinchar(casilla("todas")); // desmarca todas
      expect(ELEGIBLES.some((e) => casilla(e.envioId).checked)).toBeFalse();
      tick(ESPERA_RECALCULO_MS * 2);
      ctrl.expectNone((r) => r.url.startsWith(URL));
      f.detectChanges();
      expect(continuar().disabled).toBeTrue();
      expect(texto(q("motivo-sin-continuar")!)).toBe("Marca al menos una entrega para continuar.");
      expect(q("totales-anticipo")).toBeNull();
      expect(texto(q("anuncio-totales")!)).toBe("No marcaste entregas.");
      f.componentInstance.revisarAnticipo();
      expect(f.componentInstance.paso()).toBe("elegir");
      flush();
    }));

    it("continuar muestra el resumen con el foco y confirma con POST { envios, netoConfirmado }", fakeAsync(() => {
      abrir();
      pinchar(casilla(18));
      tick(ESPERA_RECALCULO_MS);
      responder(`${URL}?envios=12,15`, vistaSel([12, 15]));
      pinchar(continuar());
      tick();
      const conf = q("confirmacion-anticipo")!;
      expect(document.activeElement?.id).toBe("titulo-confirmar");
      expect(q("tabla-elegibles")).toBeNull();
      expect(texto(conf)).toContain("Vas a adelantar 2 entregas (del 9 al 10 dic).");
      expect(texto(q("confirmar-monto-elegido")!)).toBe("$180.000");
      expect(texto(q("confirmar-comision")!)).toBe("−$3.000");
      expect(texto(q("confirmar-neto")!)).toBe("$177.000");
      expect(texto(q("nota-martes")!)).toBe("La entrega que no marcaste se paga el martes, sin comisión.");

      pinchar(q("confirmar-anticipo")!);
      const req = ctrl.expectOne((r) => r.method === "POST" && r.url === URL);
      expect(req.request.body).toEqual({ envios: [12, 15], netoConfirmado: 177000 });
      req.flush({ liquidacion: { ...ANTICIPADA, montoNeto: 177000 }, corridaId: 31, envios: [12, 15] }, { status: 201, statusText: "Created" });
      flushMicrotasks();
      ctrl.expectOne(`${API}/alertas/proveedor`).flush(ALERTAS);
      ctrl.expectOne(`${API}/liquidaciones/mias?pagina=1&tamano=20`).flush({ items: [ANTICIPADA, ...LISTA], total: 3, pagina: 1, totalPaginas: 1 });
      flushMicrotasks();
      f.detectChanges();
      expect(f.componentInstance.anticipoAbierto()).toBeFalse();
      expect(texto(el().querySelector(".mensaje.ok")!)).toContain("Pedimos tu depósito anticipado por $177.000 (2 entregas)");
      flush();
    }));

    it("volver a elegir devuelve el foco al boton continuar", fakeAsync(() => {
      abrir();
      pinchar(continuar());
      tick();
      pinchar(q("volver-anticipo")!);
      tick();
      expect(document.activeElement).toBe(continuar());
      flush();
    }));

    it("409 ENVIO_NO_ELEGIBLE al confirmar: quita esas entregas, recalcula y avisa", fakeAsync(() => {
      abrir();
      pinchar(continuar());
      tick();
      pinchar(q("confirmar-anticipo")!);
      const req = ctrl.expectOne((r) => r.method === "POST" && r.url === URL);
      expect(req.request.body).toEqual({ envios: [12, 15, 18], netoConfirmado: 222000 });
      req.flush(
        { error: { code: "ENVIO_NO_ELEGIBLE", message: "Algunas entregas ya no se pueden adelantar: #15.", detalle: { envios: [{ envioId: 15, motivo: "YA_LIQUIDADO" }] } } },
        { status: 409, statusText: "Conflict" }
      );
      flushMicrotasks();
      const sin15 = ELEGIBLES.filter((e) => e.envioId !== 15);
      responder(`${URL}?envios=12,18`, vistaSel([12, 18], sin15));
      expect(f.componentInstance.paso()).toBe("elegir");
      expect(texto(q("aviso-anticipo")!)).toBe(ERRORES_ANTICIPO["ENVIO_NO_ELEGIBLE"]!);
      expect(q("casilla-envio-15")).toBeNull();
      expect(casilla(12).checked && casilla(18).checked).toBeTrue();
      expect(texto(q("neto-a-recibir")!)).toBe("$132.000");
      expect(continuar().disabled).toBeFalse();
      flush();
    }));

    it("409 ENVIO_NO_ELEGIBLE en la vista previa: quita el id y vuelve a pedir", fakeAsync(() => {
      abrir();
      pinchar(casilla(18));
      tick(ESPERA_RECALCULO_MS);
      ctrl.expectOne(`${URL}?envios=12,15`).flush(
        { error: { code: "ENVIO_NO_ELEGIBLE", message: "x", detalle: { envios: [{ envioId: 15, motivo: "NO_ENCONTRADO" }] } } },
        { status: 409, statusText: "Conflict" }
      );
      flushMicrotasks();
      responder(`${URL}?envios=12`, vistaSel([12], ELEGIBLES.filter((e) => e.envioId !== 15)));
      expect([...f.componentInstance.seleccion()]).toEqual([12]);
      expect(texto(q("aviso-anticipo")!)).toContain("ya no se pueden adelantar");
      flush();
    }));

    it("409 ACUMULADO_CAMBIO al confirmar: recalcula con la misma seleccion", fakeAsync(() => {
      abrir();
      pinchar(continuar());
      tick();
      pinchar(q("confirmar-anticipo")!);
      ctrl.expectOne((r) => r.method === "POST" && r.url === URL).flush({ error: { code: "ACUMULADO_CAMBIO", message: "x" } }, { status: 409, statusText: "Conflict" });
      flushMicrotasks();
      responder(`${URL}?envios=12,15,18`, { ...vistaSel([12, 15, 18]), netoARecibir: 230000 });
      expect(texto(q("aviso-anticipo")!)).toBe(ERRORES_ANTICIPO["ACUMULADO_CAMBIO"]!);
      expect(texto(q("neto-a-recibir")!)).toBe("$230.000");
      expect(f.componentInstance.paso()).toBe("elegir");
      flush();
    }));

    it("monto insuficiente para la seleccion: muestra el motivo y no deja continuar", fakeAsync(() => {
      abrir();
      pinchar(casilla(12));
      pinchar(casilla(15));
      tick(ESPERA_RECALCULO_MS);
      responder(`${URL}?envios=18`, { ...vistaSel([18]), disponible: false, motivo: "MONTO_INSUFICIENTE", mensaje: "Lo que elegiste no alcanza a cubrir la comisión." });
      expect(continuar().disabled).toBeTrue();
      expect(texto(q("motivo-sin-continuar")!)).toBe("Lo que elegiste no alcanza a cubrir la comisión.");
      expect(q("tabla-elegibles")).not.toBeNull();
      flush();
    }));

    it("compatibilidad: sin elegibles (backend anterior) no hay tabla y el POST va sin envios", fakeAsync(() => {
      abrir(VISTA);
      expect(q("tabla-elegibles")).toBeNull();
      expect(q("continuar-anticipo")).toBeNull();
      expect(texto(q("panel-anticipo")!)).toContain("Adelantamos todo lo que entregaste y aún no se liquida.");
      pinchar(q("confirmar-anticipo")!);
      const req = ctrl.expectOne((r) => r.method === "POST" && r.url === URL);
      expect(req.request.body).toEqual({ netoConfirmado: 472479 });
      req.flush({ error: { code: "LIQUIDACION_EN_CURSO", message: "x" } }, { status: 409, statusText: "Conflict" });
      flush();
    }));

    it("con un anticipo abierto no muestra la tabla aunque haya elegibles", fakeAsync(() => {
      abrir({ ...vistaSel([12, 15, 18]), disponible: false, motivo: "ANTICIPO_ABIERTO", mensaje: "Ya tienes un depósito anticipado pendiente de pago.", solicitudAbierta: ANTICIPADA });
      expect(q("tabla-elegibles")).toBeNull();
      expect(texto(q("motivo-anticipo")!)).toBe("Ya tienes un depósito anticipado pendiente de pago.");
      flush();
    }));

    it("contrato v2: el POST deja una solicitud pendiente; el panel la muestra con su estado e historial", fakeAsync(() => {
      abrir({ ...vistaSel([12, 15, 18]), solicitudPendiente: null, solicitudes: [] });
      expect(texto(q("panel-anticipo")!)).toContain("Cotizapp revisa cada solicitud antes de depositar.");
      pinchar(continuar());
      tick();
      expect(texto(q("nota-aprobacion")!)).toContain("estas entregas quedan reservadas");
      expect(texto(q("confirmar-anticipo")!)).toBe("Solicitar depósito de $222.000");
      pinchar(q("confirmar-anticipo")!);
      const req = ctrl.expectOne((r) => r.method === "POST" && r.url === URL);
      expect(req.request.body).toEqual({ envios: [12, 15, 18], netoConfirmado: 222000 });
      req.flush({ solicitud: PENDIENTE }, { status: 201, statusText: "Created" });
      flushMicrotasks();
      const rechazada = sol(3, "rechazada", { motivoRechazo: "Faltan las guías firmadas de CM-90412.", montoNeto: 87000, cantidadEnvios: 1 });
      responder(URL, vistaConPendiente([PENDIENTE, rechazada, sol(2, "cancelada"), sol(1, "aprobada", { liquidacionId: 1050 })]));
      tick();
      // El panel se cierra: la solicitud y el historial quedan en la pestana, y no se ofrece pedir otro.
      expect(f.componentInstance.anticipoAbierto()).toBeFalse();
      expect(q("panel-anticipo")).toBeNull();
      expect(q("boton-anticipo")).toBeNull();
      expect(texto(el().querySelector(".mensaje.ok")!)).toBe("Enviamos tu solicitud de depósito anticipado por $222.000 (3 entregas). Cotizapp la revisa y te avisamos por correo.");
      const pend = texto(q("solicitud-pendiente")!);
      expect(pend).toContain("$222.000 · 3 entregas · Pendiente de aprobación");
      expect(pend).toContain("CM-90412, CM-90415, CM-90418");
      const hist = Array.from(el().querySelectorAll("[data-testid='historial-solicitudes'] li")).map(texto);
      expect(hist.length).toBe(4);
      expect(hist[1]).toBe("12 dic $87.000 · 1 entrega Rechazada Motivo: Faltan las guías firmadas de CM-90412.");
      expect(hist[2]).toContain("Cancelada");
      expect(hist[3]).toContain("Aprobada");
      flush();
    }));

    it("al entrar muestra la solicitud pendiente fuera del panel; cancelarla pide confirmacion y vuelve a ofrecer el anticipo", fakeAsync(() => {
      abrir(vistaConPendiente());
      expect(q("panel-anticipo")).toBeNull();
      expect(q("boton-anticipo")).toBeNull();
      expect(texto(q("solicitud-pendiente")!)).toContain("$222.000 · 3 entregas · Pendiente de aprobación");
      expect(q("historial-solicitudes")).not.toBeNull();
      pinchar(q("cancelar-solicitud")!);
      tick();
      expect(texto(q("confirmar-cancelar")!)).toContain("¿Cancelar la solicitud por $222.000?");
      expect(document.activeElement).toBe(q("si-cancelar-solicitud"));
      pinchar(q("no-cancelar-solicitud")!); // se arrepiente: no se envia nada
      tick();
      expect(document.activeElement).toBe(q("cancelar-solicitud"));
      ctrl.expectNone((r) => r.method === "POST");

      pinchar(q("cancelar-solicitud")!);
      tick();
      pinchar(q("si-cancelar-solicitud")!);
      const req = ctrl.expectOne((r) => r.method === "POST" && r.url === `${URL}/solicitudes/4/cancelar`);
      req.flush({ solicitud: sol(4, "cancelada") });
      flushMicrotasks();
      responder(URL, { ...vistaSel([12, 15, 18]), solicitudPendiente: null, solicitudes: [sol(4, "cancelada")] });
      tick();
      expect(texto(q("aviso-solicitud")!)).toContain("Cancelaste tu solicitud.");
      expect(q("solicitud-pendiente")).toBeNull();
      expect(document.activeElement).toBe(q("boton-anticipo"));
      expect(texto(q("solicitud-4")!)).toContain("Cancelada");
      flush();
    }));

    it("cancelar una solicitud ya resuelta (409 SOLICITUD_NO_PENDIENTE): avisa y actualiza", fakeAsync(() => {
      abrir(vistaConPendiente());
      pinchar(q("cancelar-solicitud")!);
      tick();
      pinchar(q("si-cancelar-solicitud")!);
      ctrl.expectOne((r) => r.method === "POST").flush({ error: { code: "SOLICITUD_NO_PENDIENTE", message: "x" } }, { status: 409, statusText: "Conflict" });
      flushMicrotasks();
      responder(URL, { ...vistaSel([12, 15, 18]), disponible: false, motivo: "ANTICIPO_ABIERTO", solicitudAbierta: ANTICIPADA, solicitudPendiente: null, solicitudes: [sol(4, "aprobada")] });
      tick();
      expect(texto(q("aviso-solicitud")!)).toBe(ERRORES_CANCELAR["SOLICITUD_NO_PENDIENTE"]!);
      expect(q("solicitud-pendiente")).toBeNull();
      expect(texto(q("solicitud-4")!)).toContain("Aprobada");
      flush();
    }));

    it("409 SOLICITUD_PENDIENTE al confirmar recarga la vista completa; ENVIO_NO_ELEGIBLE por RESERVADO lo explica", fakeAsync(() => {
      abrir({ ...vistaSel([12, 15, 18]), solicitudPendiente: null, solicitudes: [] });
      pinchar(continuar());
      tick();
      pinchar(q("confirmar-anticipo")!);
      ctrl.expectOne((r) => r.method === "POST").flush(
        { error: { code: "ENVIO_NO_ELEGIBLE", message: "x", detalle: { envios: [{ envioId: 18, motivo: "RESERVADO" }] } } },
        { status: 409, statusText: "Conflict" }
      );
      flushMicrotasks();
      responder(`${URL}?envios=12,15`, { ...vistaSel([12, 15], ELEGIBLES.slice(0, 2)), solicitudPendiente: null, solicitudes: [] });
      expect(texto(q("aviso-anticipo")!)).toBe(ERRORES_ANTICIPO["ENVIO_RESERVADO"]!);

      pinchar(continuar());
      tick();
      pinchar(q("confirmar-anticipo")!);
      ctrl.expectOne((r) => r.method === "POST").flush({ error: { code: "SOLICITUD_PENDIENTE", message: "x" } }, { status: 409, statusText: "Conflict" });
      flushMicrotasks();
      responder(URL, vistaConPendiente());
      tick();
      expect(texto(q("aviso-anticipo")!)).toBe(ERRORES_ANTICIPO["SOLICITUD_PENDIENTE"]!);
      expect(q("solicitud-pendiente")).not.toBeNull();
      flush();
    }));
  });

  it("si falla el estado del anticipo al entrar, la lista se ve igual y se puede pedir el deposito", async () => {
    const f = await montar(LISTA.length, null);
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll(".tabla > tbody > tr").length).toBe(2);
    expect(el.querySelector("[data-testid='solicitud-pendiente']")).toBeNull();
    expect(el.querySelector("[data-testid='historial-solicitudes']")).toBeNull();
    expect(el.querySelector(".mensaje.error")).toBeNull();
    expect(texto(el.querySelector("[data-testid='boton-anticipo']")!)).toBe("Pedir depósito anticipado");
  });

  it("enviosNoElegibles lee los ids del detalle del 409", () => {
    const e409 = (error: object) => new HttpErrorResponse({ status: 409, error: { error } });
    expect(enviosNoElegibles(e409({ code: "ENVIO_NO_ELEGIBLE", detalle: { envios: [{ envioId: 99, motivo: "NO_ENCONTRADO" }, { envioId: 15, motivo: "YA_LIQUIDADO" }] } }))).toEqual([99, 15]);
    expect(enviosNoElegibles(e409({ code: "ENVIO_NO_ELEGIBLE" }))).toEqual([]);
    expect(enviosNoElegibles(e409({ code: "ACUMULADO_CAMBIO" }))).toBeNull();
    expect(enviosNoElegibles(new Error("x"))).toBeNull();
  });

  it("textos de periodo y fecha", () => {
    expect(textoPeriodo("2026-10-12", "2026-10-18")).toBe("12 al 18 oct");
    expect(textoPeriodo("2026-09-28", "2026-10-04")).toBe("28 sept al 4 oct");
    expect(textoFechaPago(null)).toBe("—");
  });
});
