import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { environment } from "../../../environments/environment";
import { OrdenAdminFila, OrdenDetalle, OrdenesAdminRespuesta } from "../../core/models/ordenes.models";
import { SessionState } from "../../core/state/session.state";
import { OrdenesListComponent } from "./ordenes-list.component";

// Rediseno 2026-12-12: filtros en la URL y detalle por secciones.
const base = environment.apiUrl;
/** Query de la peticion (el servicio arma la URL con HttpParams.toString()). */
const qp = (req: { request: { urlWithParams: string } }) => new URL(req.request.urlWithParams, "http://x").searchParams;
const esLista = (r: { url: string }) => r.url.startsWith(`${base}/admin/ordenes`);

const fila: OrdenAdminFila = {
  id: 7, codigo: "CM-7", estado: "en_preparacion", estadoPago: "pagado", medioPago: "tarjeta", creadaEn: "2026-12-11T23:27:00Z", pagadoEn: "2026-12-11T23:28:00Z",
  comuna: "Ñuñoa", cliente: { nombre: "Compras El Fogón", email: "fogon@x.cl", organizacion: "Restaurante El Fogón Ltda.", rut: "76111222-8" },
  subtotal: 18980, costoDespachoTotal: 8980, comisionTotal: 1459, total: 27960, envios: 2
};
const respuesta = (items: OrdenAdminFila[]): OrdenesAdminRespuesta => ({
  items, pagina: 1, tamano: 20, total: items.length, totalPaginas: 1, comunas: [{ id: 13120, nombre: "Ñuñoa", ordenes: 3 }]
});
const detalle: OrdenDetalle = {
  ...fila, comisionTotal: 1459, montoALiquidarTotal: 26501, pasarela: "webpay", requiereFactura: false, cliente: { nombre: "Compras El Fogón", organizacion: "Restaurante El Fogón Ltda." },
  direccionEntrega: { calle: "Av. Irarrázaval", numero: "3450", comunaNombre: "Ñuñoa", regionNombre: "Metropolitana de Santiago" },
  envios: [{
    id: 1, proveedorId: 2, proveedorNombre: "Huerta del Maipo", modalidad: "despacho", plazoHoras: 24, costoDespacho: 3990, subtotal: 5900,
    comisionPct: "8.00", comisionMonto: 472, montoEnvio: 9890, montoALiquidar: 9418, estado: "por_despachar",
    lineas: [{ id: 1, nombreProducto: "Cilantro", formato: "Atado", precioUnitario: 5900, cantidad: 1, totalLinea: 5900 }]
  }]
};

describe("OrdenesListComponent", () => {
  let http: HttpTestingController;
  let h: RouterTestingHarness;

  async function abrir(url: string) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: "ordenes", component: OrdenesListComponent }, { path: "reembolsos", children: [] }])]
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionState).iniciar("t", {
      id: "1", nombre: "Admin", email: "a@x.cl", organizacionId: "1", rol: "admin_general", permisos: { ver_todas_ordenes: "total", emitir_reembolso: "total" }
    });
    h = await RouterTestingHarness.create();
    await h.navigateByUrl(url);
  }
  const texto = () => (h.routeNativeElement as HTMLElement).textContent ?? "";

  afterEach(() => http.verify());

  it("lee los filtros de la URL, los manda al backend y ofrece limpiarlos", async () => {
    await abrir("/ordenes?estado=pagada&medioPago=tarjeta&comuna=13120&desde=2026-12-01&q=fog");
    const req = http.expectOne(esLista);
    expect(qp(req).get("estado")).toBe("pagada");
    expect(qp(req).get("medioPago")).toBe("tarjeta");
    expect(qp(req).get("comunaId")).toBe("13120");
    expect(qp(req).get("desde")).toBe("2026-12-01");
    expect(qp(req).get("q")).toBe("fog");
    req.flush(respuesta([fila]));
    h.detectChanges();
    expect(texto()).toContain("Ñuñoa (3)");
    expect(texto()).toContain("Limpiar filtros (5)");

    const limpiar = Array.from(h.routeNativeElement!.querySelectorAll("button")).find((b) => b.textContent?.includes("Limpiar filtros"))!;
    limpiar.click();
    await h.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe("/ordenes");
    const sinFiltros = http.expectOne(esLista);
    expect(qp(sinFiltros).toString()).toBe("pagina=1&tamano=20");
    sinFiltros.flush(respuesta([fila]));
  });

  it("abre el detalle con resumen, pago, montos, documentos y envíos", async () => {
    await abrir("/ordenes?orden=7");
    http.expectOne(esLista).flush(respuesta([fila]));
    http.expectOne(`${base}/documentos-tributarios?ordenId=7&tamano=100`).flush({ items: [], pagina: 1, tamano: 100, total: 0, totalPaginas: 1 });
    http.expectOne(`${base}/ordenes/7`).flush(detalle);
    h.detectChanges();
    const t = texto();
    expect(t).toContain("Cliente");
    expect(t).toContain("RUT 76111222-8");
    expect(t).toContain("Av. Irarrázaval 3450");
    expect(t).toContain("Tarjeta (Webpay)");
    expect(t).toContain("Total pagado");
    expect(t).toContain("A liquidar a proveedores");
    expect(t).toContain("Huerta del Maipo");
    expect(t).toContain("Por despachar");
    expect(t).toContain("Emitir documentos");
    expect(h.routeNativeElement!.querySelector('a[href="/reembolsos?folio=CM-7"]')).not.toBeNull();
  });

  it("sin resultados con filtros propone limpiarlos", async () => {
    await abrir("/ordenes?estado=reembolsada");
    http.expectOne(esLista).flush(respuesta([]));
    h.detectChanges();
    expect(texto()).toContain("No hay órdenes que coincidan");
    expect(texto()).toContain("quita algún filtro");
  });
});
