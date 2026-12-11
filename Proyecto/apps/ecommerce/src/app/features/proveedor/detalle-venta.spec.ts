import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { EnvioDetalleProveedor, OrdenDetalleProveedor, VentaProveedor } from "../../core/proveedor/ventas-proveedor.service";
import { envioPropio, textoComision } from "./detalle-venta.component";
import { VentasProveedorComponent } from "./ventas.component";

const API = environment.apiUrl;

const venta = (envioId: number, ordenId: number, extra: Partial<VentaProveedor> = {}): VentaProveedor => ({
  envioId, ordenId, folio: `CM-${10000 + ordenId}`, cliente: "El Fogón", modalidad: "despacho", comuna: "Ñuñoa",
  fecha: "2026-10-13T12:47:00Z", lineas: 2, cajas: 2, monto: 163840, estado: "entregado", ordenEstado: "entregada", siguiente: null, ...extra
});
const VENTAS = [
  venta(17, 9),
  venta(10, 5, { modalidad: "retiro", comuna: "Quilicura", monto: 125860, estado: "listo_retiro", siguiente: "entregado" })
];

const envio = (extra: Partial<EnvioDetalleProveedor> = {}): EnvioDetalleProveedor => ({
  id: 17, proveedorId: 2, proveedorNombre: "Los Andes Food Service", modalidad: "despacho", plazoHoras: 24, costoDespacho: 0,
  subtotal: 163840, estado: "entregado", comisionPct: "8.00", comisionMonto: 13107, montoALiquidar: 150733,
  lineas: [
    { ofertaId: 1, nombreProducto: "Aceite vegetal maravilla", formato: "Bidón 5 L", precioUnitario: 49960, cantidad: 1, totalLinea: 49960 },
    { ofertaId: 3, nombreProducto: "Aceite de oliva extra virgen", formato: "Botella 1 L", precioUnitario: 113880, cantidad: 1, totalLinea: 113880 }
  ],
  puntoRetiro: null, courier: null, ...extra
});
const orden = (envios: EnvioDetalleProveedor[], extra: Partial<OrdenDetalleProveedor> = {}): OrdenDetalleProveedor => ({
  id: 9, codigo: "CM-10009", estado: "entregada", creadaEn: "2026-10-13T12:45:00Z", pagadoEn: "2026-10-13T12:47:00Z",
  cliente: { nombre: "Compras El Fogón", organizacion: "Restaurante El Fogón Ltda." },
  direccionEntrega: { calle: "Av. Irarrázaval", numero: "3450", complemento: "Local 2", referencia: "Entrada de proveedores por calle lateral", comunaNombre: "Ñuñoa", regionNombre: "Metropolitana de Santiago" },
  envios, ...extra
});

describe("Detalle de cada orden en Órdenes del proveedor (KAN-245)", () => {
  let ctrl: HttpTestingController;

  async function montar() {
    TestBed.configureTestingModule({ imports: [VentasProveedorComponent], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(VentasProveedorComponent);
    f.detectChanges();
    ctrl.expectOne(`${API}/proveedor/ventas?pagina=1&tamano=50`).flush({
      items: VENTAS, conteo: { entregado: 1, listo_retiro: 1 }, pagina: 1, tamano: 50, total: 2, totalPaginas: 1
    });
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  const esperar = () => new Promise((r) => setTimeout(r));
  const texto = (el: Element) => el.textContent!.replace(/\s+/g, " ").trim();
  /** Cada fila de "Qué preparar" como sus celdas: [producto + formato, cajas, precio, total]. */
  const lineas = (el: Element) => Array.from(el.querySelectorAll(".lineas tbody tr")).map((tr) => Array.from(tr.children).map(texto));
  /** Cada fila de Montos como "concepto monto". */
  const montos = (el: Element) => Array.from(el.querySelectorAll(".montos div")).map((d) => `${texto(d.querySelector("dt")!)} ${texto(d.querySelector("dd")!)}`);
  const botones = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>(".ver-detalle"));

  async function abrir(f: Awaited<ReturnType<typeof montar>>, i: number, respuesta: OrdenDetalleProveedor | null, ordenId: number) {
    botones(f.nativeElement)[i]!.click();
    f.detectChanges();
    const req = ctrl.expectOne(`${API}/ordenes/${ordenId}`);
    expect(req.request.method).toBe("GET");
    if (respuesta) req.flush(respuesta);
    else req.flush({ error: { code: "ERROR_INTERNO" } }, { status: 500, statusText: "x" });
    await esperar();
    f.detectChanges();
  }

  it("con despacho: qué preparar, la dirección del comprador y lo que recibe", async () => {
    const f = await montar();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector(".fila-detalle")).toBeNull();
    expect(botones(el)[0]!.getAttribute("aria-expanded")).toBe("false");

    await abrir(f, 0, orden([envio()]), 9);

    const detalle = el.querySelector("#detalle-17")!;
    const t = texto(detalle);
    expect(lineas(detalle)).toEqual([
      ["Aceite vegetal maravillaBidón 5 L", "1", "$49.960", "$49.960"],
      ["Aceite de oliva extra virgenBotella 1 L", "1", "$113.880", "$113.880"]
    ]);
    expect(t).toContain("Despacho a domicilio");
    expect(t).toContain("Av. Irarrázaval 3450, Local 2, Ñuñoa");
    expect(t).toContain("Entrada de proveedores por calle lateral");
    expect(t).toContain("Plazo comprometido: 24 h");
    expect(t).toContain("Restaurante El Fogón Ltda. · Compras El Fogón");
    expect(montos(detalle)).toEqual(["Productos $163.840", "Despacho Sin costo", "Comisión Cotizapp (8 %) −$13.107", "Recibes $150.733"]);
    expect(botones(el)[0]!.getAttribute("aria-expanded")).toBe("true");
    expect(texto(botones(el)[0]!)).toContain("Ocultar detalle");

    // Sin courier (courier: null) no se consulta el seguimiento.
    ctrl.expectNone(`${API}/ordenes/envios/17/seguimiento`);

    botones(el)[0]!.click();
    f.detectChanges();
    expect(el.querySelector(".fila-detalle")).toBeNull();
  });

  it("con retiro: el punto de retiro, no la dirección del comprador", async () => {
    const f = await montar();
    const retiro = envio({
      id: 10, modalidad: "retiro", subtotal: 125860, comisionMonto: 10069, montoALiquidar: 115791, estado: "listo_retiro",
      puntoRetiro: { id: 1, nombre: "Bodega Quilicura", horario: "Lun a Vie 08:00-17:00", direccion: "Av. Presidente Eduardo Frei Montalva 9650, Bodega 12, Quilicura" }
    });
    await abrir(f, 1, orden([retiro], { id: 5, codigo: "CM-10005" }), 5);

    const detalle = (f.nativeElement as HTMLElement).querySelector("#detalle-10")!;
    const t = texto(detalle);
    expect(t).toContain("Retiro en tu bodega");
    expect(t).toContain("Bodega Quilicura");
    expect(t).toContain("Av. Presidente Eduardo Frei Montalva 9650, Bodega 12, Quilicura");
    expect(t).toContain("Lun a Vie 08:00-17:00");
    expect(montos(detalle)).toEqual(["Productos $125.860", "Retiro Sin costo", "Comisión Cotizapp (8 %) −$10.069", "Recibes $115.791"]);
    expect(t).not.toContain("Irarrázaval");
  });

  it("muestra solo el envío del proveedor y el código del courier si lo hay", async () => {
    const f = await montar();
    const propio = envio({ estado: "despachado", courier: { courier: "SIMULADO", codigoSeguimiento: "SIM-ABC-1" } });
    const ajeno = envio({ id: 99, proveedorNombre: "FrigoSur", lineas: [{ ofertaId: 50, nombreProducto: "Queso gauda laminado", formato: null, precioUnitario: 62940, cantidad: 1, totalLinea: 62940 }] });
    await abrir(f, 0, orden([ajeno, propio]), 9);

    ctrl.expectOne(`${API}/ordenes/envios/17/seguimiento`).flush({
      envioId: 17, ordenId: 9, courier: "SIMULADO", codigoSeguimiento: "SIM-ABC-1", etiquetaUrl: null, creadoEn: "2026-10-13T13:00:00Z",
      estado: "en_transito", detalle: null, actualizadoEn: null
    });
    await esperar();
    f.detectChanges();

    const t = texto((f.nativeElement as HTMLElement).querySelector("#detalle-17")!);
    expect(t).toContain("Aceite vegetal maravilla");
    expect(t).not.toContain("Queso gauda");
    expect(t).toContain("SIM-ABC-1");
  });

  it("si falla la carga, avisa y Reintentar vuelve a pedirla", async () => {
    const f = await montar();
    await abrir(f, 0, null, 9);
    const el = f.nativeElement as HTMLElement;
    expect(texto(el.querySelector("#detalle-17 .mensaje.error")!)).toContain("No pudimos cargar el detalle de CM-10009.");

    el.querySelector<HTMLButtonElement>("#detalle-17 .mensaje.error button")!.click();
    ctrl.expectOne(`${API}/ordenes/9`).flush(orden([envio()]));
    await esperar();
    f.detectChanges();
    expect(el.querySelector("#detalle-17 .mensaje.error")).toBeNull();
    expect(montos(el.querySelector("#detalle-17")!)).toContain("Recibes $150.733");
  });

  it("si la orden no trae el envío del proveedor, lo trata como error", async () => {
    const f = await montar();
    await abrir(f, 0, orden([envio({ id: 99 })]), 9);
    expect((f.nativeElement as HTMLElement).querySelector("#detalle-17 .mensaje.error")).not.toBeNull();
  });

  it("textoComision y envioPropio", () => {
    expect(textoComision("8.00")).toBe("8 %");
    expect(textoComision("7.5")).toBe("7,5 %");
    expect(textoComision(9)).toBe("9 %");
    expect(textoComision(null)).toBeNull();
    expect(textoComision("x")).toBeNull();
    expect(envioPropio(orden([envio({ id: 1 }), envio({ id: 17 })]), 17)?.id).toBe(17);
    expect(envioPropio(orden([envio({ id: 1 })]), 17)).toBeNull();
  });
});
