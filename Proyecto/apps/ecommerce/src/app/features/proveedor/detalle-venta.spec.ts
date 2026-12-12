import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap, provideRouter } from "@angular/router";
import { BehaviorSubject } from "rxjs";
import { environment } from "../../../environments/environment";
import { DetalleVenta, ResultadoAnulacion } from "../../core/proveedor/ventas-proveedor.service";
import { avisoAnulacion, DetalleVentaComponent, montoAnulacion, textoComision } from "./detalle-venta.component";

const API = environment.apiUrl;

const detalle = (extra: Partial<DetalleVenta> = {}): DetalleVenta => ({
  envioId: 17, ordenId: 9, folio: "CM-10009", estado: "en_preparacion", ordenEstado: "en_preparacion", estadoPago: "pagado",
  modalidad: "despacho", plazoHoras: 24, creadaEn: "2026-12-10T12:45:00Z", pagadoEn: "2026-12-10T12:47:00Z", actualizadoEn: "2026-12-11T09:00:00Z",
  requiereFactura: true, siguiente: "despachado", puedeAnular: true,
  cliente: {
    organizacionId: 4, nombre: "El Fogón", razonSocial: "Restaurante El Fogón Ltda.", rut: "76111222-8", email: "compras@elfogon.test", telefono: "+56 2 2274 5566",
    contacto: { nombre: "Camila Rojas", email: "camila@elfogon.test", telefono: null }
  },
  direccionEntrega: { calle: "Av. Irarrázaval", numero: "3450", complemento: "Local 2", referencia: "Entrada por calle lateral", comunaNombre: "Ñuñoa", regionNombre: "Metropolitana de Santiago" },
  puntoRetiro: null,
  courier: null,
  lineas: [
    { id: 1, ofertaId: 1, productoId: 1, nombreProducto: "Aceite vegetal maravilla", formato: "Bidón 5 L", precioUnitario: 49960, cantidad: 2, totalLinea: 99920, anulada: null },
    { id: 2, ofertaId: 3, productoId: 3, nombreProducto: "Arroz grado 1", formato: "Bolsa 1 kg", precioUnitario: 12490, cantidad: 1, totalLinea: 12490, anulada: null }
  ],
  montos: { productos: 112410, anulado: 0, despacho: 4990, despachoDevuelto: 0, comisionPct: "8.00", comision: 8993, recibes: 108407, liquidacion: null },
  documentos: [
    { id: 1, tipoDte: 39, tipoNombre: "BOLETA ELECTRONICA", folio: 10, total: null, emitidoEn: "2026-12-10T12:47:00Z", pdfUrl: null },
    { id: 2, tipoDte: 52, tipoNombre: "GUIA DE DESPACHO ELECTRONICA", folio: 3, total: 117400, emitidoEn: "2026-12-10T12:47:00Z", pdfUrl: "/documentos-tributarios/2/pdf" }
  ],
  historial: [
    { fecha: "2026-12-10T12:45:00Z", tipo: "creada", texto: "Orden creada", usuario: null },
    { fecha: "2026-12-10T12:47:00Z", tipo: "pagada", texto: "Pago aprobado: te llegó la orden", usuario: null },
    { fecha: "2026-12-11T09:00:00Z", tipo: "estado", estado: "en_preparacion", texto: "En preparación", usuario: "Pedro Soto" }
  ],
  calificacion: null,
  ...extra
});

describe("Detalle de una orden de venta (/proveedor/ventas/:envioId, 2026-12-12)", () => {
  let ctrl: HttpTestingController;
  const texto = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
  const esperar = () => new Promise((r) => setTimeout(r));

  async function montar(d: DetalleVenta | null = detalle(), envioId = "17") {
    const params = new BehaviorSubject(convertToParamMap({ envioId }));
    TestBed.configureTestingModule({
      imports: [DetalleVentaComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: ActivatedRoute, useValue: { paramMap: params } }]
    });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(DetalleVentaComponent);
    f.detectChanges();
    const req = ctrl.expectOne(`${API}/proveedor/ventas/${envioId}`);
    if (d) req.flush(d);
    else req.flush({ error: { code: "ENVIO_NO_ENCONTRADO", message: "x" } }, { status: 404, statusText: "Not Found" });
    await f.whenStable();
    f.detectChanges();
    return f;
  }

  afterEach(() => {
    // El badge del panel puede pedir el resumen al mover un envio: no es parte de estas pruebas.
    ctrl.match(`${API}/proveedor/ventas/resumen`);
    ctrl.verify();
  });

  it("muestra qué preparar, cliente con contacto, entrega, montos, documentos e historial", async () => {
    const el: HTMLElement = (await montar()).nativeElement;
    expect(texto(el.querySelector("h2"))).toContain("CM-10009");
    expect(texto(el.querySelector("h2 .tag"))).toBe("En preparación");
    const filas = Array.from(el.querySelectorAll(".lineas tbody tr")).map((tr) => texto(tr));
    expect(filas[0]).toContain("Aceite vegetal maravilla");
    expect(filas[0]).toContain("$99.920");
    expect(texto(el.querySelector('[aria-labelledby="t-cliente"]'))).toContain("Camila Rojas");
    expect(el.querySelector<HTMLAnchorElement>('[aria-labelledby="t-cliente"] a[href^="mailto:"]')!.getAttribute("href")).toBe("mailto:camila@elfogon.test");
    expect(texto(el.querySelector('[aria-labelledby="t-entrega"]'))).toContain("Av. Irarrázaval 3450");
    const montos = texto(el.querySelector(".montos"));
    expect(montos).toContain("Comisión Cotizapp (8 %)");
    expect(texto(el.querySelector(".montos .fuerte dd"))).toBe("$108.407");
    // La boleta es de toda la orden (sin PDF); la guía se abre.
    const docs = Array.from(el.querySelectorAll(".docs li")).map((li) => texto(li));
    expect(docs[0]).toContain("de toda la orden");
    expect(el.querySelectorAll(".docs .pdf").length).toBe(1);
    expect(Array.from(el.querySelectorAll(".linea-tiempo li")).map((li) => texto(li.querySelector("strong")))).toEqual([
      "Orden creada",
      "Pago aprobado: te llegó la orden",
      "En preparación"
    ]);
    expect(texto(el.querySelector('[aria-labelledby="t-calif"]'))).toContain("cuando marques la orden como entregada");
  });

  it("el botón de estado avanza el envío y recarga el detalle", async () => {
    const f = await montar();
    const el: HTMLElement = f.nativeElement;
    const boton = Array.from(el.querySelectorAll<HTMLButtonElement>(".cabeza .btn")).find((b) => texto(b) === "Marcar despachado")!;
    boton.click();
    const patch = ctrl.expectOne(`${API}/ordenes/envios/17/estado`);
    expect(patch.request.body).toEqual({ estado: "despachado" });
    patch.flush({ id: 17, ordenId: 9, estado: "despachado", ordenEstado: "despachada", envioCourier: null });
    await esperar();
    ctrl.expectOne(`${API}/proveedor/ventas/17`).flush(detalle({ estado: "despachado", siguiente: "entregado", puedeAnular: false }));
    await f.whenStable();
    await esperar();
    f.detectChanges();
    expect(texto(el.querySelector(".mensaje.ok"))).toContain("CM-10009 · El Fogón: despachado.");
    expect(texto(el.querySelector("h2 .tag"))).toBe("Despachado");
    expect(Array.from(el.querySelectorAll(".cabeza .btn")).map((b) => texto(b))).toEqual(["Marcar entregado"]);
  });

  it("anular productos: elige líneas y motivo, muestra cuánto se devuelve y envía el POST", async () => {
    const f = await montar();
    const el: HTMLElement = f.nativeElement;
    Array.from(el.querySelectorAll<HTMLButtonElement>(".cabeza .btn")).find((b) => texto(b) === "Anular productos")!.click();
    f.detectChanges();
    const confirmar = () => el.querySelector<HTMLButtonElement>(".anular button[type=submit]")!;
    expect(confirmar().disabled).toBeTrue();
    el.querySelector<HTMLInputElement>("#anular-2")!.click();
    f.detectChanges();
    el.querySelector<HTMLInputElement>('input[name="motivo"][value="sin_stock"]')!.click();
    f.detectChanges();
    expect(texto(el.querySelector(".resumen-anular"))).toContain("se devuelven $12.490");
    expect(confirmar().disabled).toBeFalse();
    expect(texto(confirmar())).toBe("Anular y reembolsar $12.490");
    confirmar().click();
    const post = ctrl.expectOne(`${API}/proveedor/ventas/17/anular`);
    expect(post.request.body).toEqual({ lineas: [2], motivo: "sin_stock" });
    post.flush({
      envioId: 17, ordenId: 9, folio: "CM-10009", estado: "en_preparacion", ordenEstado: "en_preparacion", lineasAnuladas: [2], monto: 12490,
      despachoDevuelto: 0, subtotal: 99920, comision: 7994, correo: "ok",
      reembolso: { resultado: "ok", notaCredito: { id: 5, folio: 1, total: 12490 }, devolucionPasarela: "ok" }
    } satisfies ResultadoAnulacion);
    await esperar();
    const anulada = detalle();
    anulada.lineas[1]!.anulada = { en: "2026-12-12T10:00:00Z", motivo: "sin_stock", motivoTexto: "Sin stock", detalle: null };
    ctrl.expectOne(`${API}/proveedor/ventas/17`).flush({ ...anulada, montos: { ...anulada.montos, productos: 99920, anulado: 12490 } });
    await f.whenStable();
    f.detectChanges();
    expect(texto(el.querySelector(".mensaje.ok"))).toContain("Devolvemos $12.490 al comprador (nota de crédito N° 1)");
    expect(el.querySelector(".anular")).toBeNull();
    expect(texto(el.querySelector(".lineas tr.anulada .motivo"))).toBe("Anulado: Sin stock");
    expect(texto(el.querySelector(".montos .anulado"))).toContain("$12.490");
  });

  it("motivo «otro» exige el detalle; anular todo avisa que se cancela y suma el despacho", async () => {
    const f = await montar();
    const el: HTMLElement = f.nativeElement;
    f.componentInstance.abrirAnulacion();
    f.componentInstance.alternarLinea(detalle().lineas[0]!);
    f.componentInstance.alternarLinea(detalle().lineas[1]!);
    f.componentInstance.motivo.set("otro");
    f.detectChanges();
    expect(f.componentInstance.puedeConfirmar()).toBeFalse();
    expect(texto(el.querySelector(".resumen-anular"))).toContain("se devuelven $117.400");
    expect(texto(el.querySelector(".resumen-anular"))).toContain("Tu parte de la orden queda cancelada");
    f.componentInstance.detalleMotivo.set("Se venció el lote");
    expect(f.componentInstance.puedeConfirmar()).toBeTrue();
  });

  it("un error de la API se muestra en el formulario de anulación", async () => {
    const f = await montar();
    const el: HTMLElement = f.nativeElement;
    f.componentInstance.abrirAnulacion();
    f.componentInstance.alternarLinea(detalle().lineas[0]!);
    f.componentInstance.motivo.set("producto_danado");
    void f.componentInstance.confirmarAnulacion();
    ctrl.expectOne(`${API}/proveedor/ventas/17/anular`).flush({ error: { code: "ENVIO_NO_ANULABLE", message: "x" } }, { status: 409, statusText: "Conflict" });
    await esperar();
    ctrl.expectOne(`${API}/proveedor/ventas/17`).flush(detalle({ estado: "despachado", puedeAnular: false }));
    await f.whenStable();
    f.detectChanges();
    expect(texto(el.querySelector(".anular .mensaje.error"))).toContain("Esta orden ya salió");
  });

  it("una orden ajena o inexistente muestra el aviso con la vuelta a Órdenes", async () => {
    const el: HTMLElement = (await montar(null)).nativeElement;
    expect(texto(el.querySelector(".mensaje.error"))).toContain("No encontramos esa orden");
  });

  it("muestra la calificación del comprador cuando ya calificó", async () => {
    const el: HTMLElement = (await montar(detalle({ estado: "entregado", siguiente: null, puedeAnular: false, calificacion: { puntaje: 4, comentario: "Llegó todo bien", creadaEn: "2026-12-12T10:00:00Z" } }))).nativeElement;
    expect(texto(el.querySelector('[aria-labelledby="t-calif"]'))).toContain("4/5");
    expect(texto(el.querySelector("blockquote"))).toBe("«Llegó todo bien»");
    expect(el.querySelector(".cabeza .btn")).toBeNull();
  });
});

describe("cuentas del detalle", () => {
  it("textoComision: porcentaje como lo guarda la base", () => {
    expect(textoComision("8.00")).toBe("8 %");
    expect(textoComision(7.5)).toBe("7,5 %");
    expect(textoComision(null)).toBeNull();
  });
  it("montoAnulacion: lineas elegidas y el despacho solo si se anula todo", () => {
    const d = detalle();
    expect(montoAnulacion(d, new Set([2]))).toEqual({ lineas: 12490, despacho: 0, total: 12490, todo: false });
    expect(montoAnulacion(d, new Set([1, 2]))).toEqual({ lineas: 112410, despacho: 4990, total: 117400, todo: true });
    expect(montoAnulacion(d, new Set())).toEqual({ lineas: 0, despacho: 0, total: 0, todo: false });
  });
  it("avisoAnulacion: reembolso fallido en rojo, correo y cancelacion en el texto", () => {
    const base: ResultadoAnulacion = {
      envioId: 1, ordenId: 1, folio: "CM-1", estado: "cancelado", ordenEstado: "pagada", lineasAnuladas: [1, 2], monto: 5000, despachoDevuelto: 990,
      subtotal: 0, comision: 0, correo: "ok", reembolso: { resultado: "ok", notaCredito: { id: 1, folio: 7, total: 5000 }, devolucionPasarela: "ok" }
    };
    expect(avisoAnulacion(base)).toEqual({ tono: "ok", texto: "Anulaste 2 productos de CM-1. Devolvemos $5.000 al comprador (nota de crédito N° 7). Le avisamos por correo. Tu parte de la orden quedó cancelada." });
    expect(avisoAnulacion({ ...base, reembolso: { resultado: "error", notaCredito: null, devolucionPasarela: null, error: "x" } }).tono).toBe("error");
  });
});
