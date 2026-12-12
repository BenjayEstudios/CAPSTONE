import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { convertToParamMap, provideRouter, Router } from "@angular/router";
import { environment } from "../../../environments/environment";
import { StockInventario } from "../../core/proveedor/inventario.service";
import { ClienteProveedor, VentaProveedor } from "../../core/proveedor/ventas-proveedor.service";
import { filtrosActivos, leerFiltros, normalizar } from "../../shared/filtros/filtros-url";
import { CalificacionesProveedorComponent } from "./calificaciones.component";
import { filtrarClientes } from "./clientes.component";
import { categoriaCupo, filtrarStock } from "./inventario.component";
import { cumpleStock } from "./productos.component";
import { filtrosDesdeUrl, VentasProveedorComponent } from "./ventas.component";

const API = environment.apiUrl;

// Filtros del panel del proveedor (2026-12-12): en una fila sobre la tabla y en la URL.
describe("Filtros del panel del proveedor", () => {
  describe("helpers de la URL", () => {
    it("leerFiltros: vacio o ausente es null; filtrosActivos cuenta los con valor; normalizar quita tildes", () => {
      expect(leerFiltros(convertToParamMap({ q: "  ", comuna: "Ñuñoa" }), ["q", "comuna", "folio"] as const)).toEqual({ q: null, comuna: "Ñuñoa", folio: null });
      expect(filtrosActivos({ a: null, b: "", c: "x", d: 3 })).toBe(2);
      expect(normalizar("  Ñuñoa ÁRROZ ")).toBe("nunoa arroz");
    });
  });

  describe("Órdenes de venta", () => {
    let ctrl: HttpTestingController;
    const venta = (envioId: number): VentaProveedor => ({
      envioId, ordenId: envioId + 100, folio: `CM-${envioId}`, clienteId: 4, cliente: "El Fogón", modalidad: "despacho", comuna: "Ñuñoa",
      fecha: "2026-12-11T12:00:00Z", lineas: 1, cajas: 1, monto: 1000, estado: "por_despachar", ordenEstado: "pagada", siguiente: "en_preparacion"
    });

    it("filtrosDesdeUrl valida estado, fechas y cliente", () => {
      expect(filtrosDesdeUrl({ estado: "pagada", desde: "2026-12-01", hasta: "12-12-2026", cliente: "abc", comuna: "Ñuñoa", folio: null, q: "aceite" })).toEqual({
        estado: null, desde: "2026-12-01", hasta: null, cliente: null, comuna: "Ñuñoa", folio: null, q: "aceite"
      });
      expect(filtrosDesdeUrl({ estado: "entregado", desde: null, hasta: null, cliente: "4", comuna: null, folio: "CM-9", q: null })).toEqual(jasmine.objectContaining({ estado: "entregado", cliente: 4, folio: "CM-9" }));
    });

    async function montar(url = "/") {
      TestBed.configureTestingModule({ imports: [VentasProveedorComponent], providers: [provideRouter([{ path: "**", component: VentasProveedorComponent }]), provideHttpClient(), provideHttpClientTesting()] });
      ctrl = TestBed.inject(HttpTestingController);
      await TestBed.inject(Router).navigateByUrl(url);
      const f = TestBed.createComponent(VentasProveedorComponent);
      f.detectChanges();
      await f.whenStable();
      return f;
    }
    const pagina = (items: VentaProveedor[]) => ({
      items, conteo: { por_despachar: items.length }, pagina: 1, tamano: 50, total: items.length, totalPaginas: 1,
      facetas: { clientes: [{ id: 4, nombre: "El Fogón" }, { id: 9, nombre: "Dulce Hogar" }], comunas: ["La Florida", "Ñuñoa"] }
    });

    it("lee los filtros de la URL, los manda a la API y llena cliente y comuna con las facetas", async () => {
      const f = await montar("/?cliente=4&comuna=%C3%91u%C3%B1oa&desde=2026-12-01&q=aceite");
      ctrl.expectOne(`${API}/proveedor/ventas?pagina=1&tamano=50&desde=2026-12-01&cliente=4&comuna=%C3%91u%C3%B1oa&q=aceite`).flush(pagina([venta(1)]));
      await f.whenStable();
      f.detectChanges();
      const el: HTMLElement = f.nativeElement;
      expect(el.querySelector<HTMLSelectElement>("#ventas-cliente")!.value).toBe("4");
      expect(el.querySelector<HTMLSelectElement>("#ventas-comuna")!.value).toBe("Ñuñoa");
      expect(el.querySelector<HTMLInputElement>("#ventas-desde")!.value).toBe("2026-12-01");
      expect(el.querySelector(".acciones-filtro")!.textContent).toContain("Limpiar filtros (4)");
    });

    it("elegir un cliente escribe la URL y recarga; Limpiar quita los filtros", async () => {
      const f = await montar();
      ctrl.expectOne(`${API}/proveedor/ventas?pagina=1&tamano=50`).flush(pagina([venta(1), venta(2)]));
      await f.whenStable();
      f.detectChanges();
      const router = TestBed.inject(Router);
      const select = (f.nativeElement as HTMLElement).querySelector<HTMLSelectElement>("#ventas-cliente")!;
      select.value = "9";
      select.dispatchEvent(new Event("change"));
      await f.whenStable();
      expect(router.url).toBe("/?cliente=9");
      ctrl.expectOne(`${API}/proveedor/ventas?pagina=1&tamano=50&cliente=9`).flush(pagina([]));
      await f.whenStable();
      f.detectChanges();
      expect((f.nativeElement as HTMLElement).querySelector(".vacio")!.textContent).toContain("No hay órdenes con estos filtros");
      f.componentInstance.limpiar();
      await f.whenStable();
      expect(router.url).toBe("/");
      ctrl.expectOne(`${API}/proveedor/ventas?pagina=1&tamano=50`).flush(pagina([venta(1)]));
    });

    it("clic en la fila abre el detalle; el botón de estado no", async () => {
      const f = await montar();
      ctrl.expectOne(`${API}/proveedor/ventas?pagina=1&tamano=50`).flush(pagina([venta(7)]));
      await f.whenStable();
      f.detectChanges();
      const nav = spyOn(TestBed.inject(Router), "navigate").and.resolveTo(true);
      const el: HTMLElement = f.nativeElement;
      (el.querySelector("tbody tr td") as HTMLElement).click();
      expect(nav).toHaveBeenCalledWith(["/proveedor/ventas", 7]);
      nav.calls.reset();
      el.querySelector<HTMLButtonElement>(".accion .btn")!.click();
      expect(nav).not.toHaveBeenCalled();
      expect(el.querySelector<HTMLAnchorElement>(".folio a")!.getAttribute("href")).toBe("/proveedor/ventas/7");
      ctrl.expectOne(`${API}/ordenes/envios/7/estado`);
    });
  });

  describe("Clientes, inventario y productos", () => {
    const cliente = (extra: Partial<ClienteProveedor>): ClienteProveedor => ({
      organizacionId: 1, nombre: "El Fogón", tipo: "Empresa", comuna: "Ñuñoa", ordenes: 2, pendientes: 0, monto: 1000, ultimaCompra: null, recompra: "Mensual",
      contacto: { razonSocial: "Restaurante El Fogón Ltda.", rut: "76.111.222-8", email: "compras@elfogon.test", telefono: "+56 2 2274 5566" }, ...extra
    });
    it("filtrarClientes: busqueda sin tildes en nombre, RUT y correo; tipo, comuna y recompra", () => {
      const lista = [cliente({}), cliente({ organizacionId: 2, nombre: "María Paz", tipo: "Persona", comuna: "Santiago", recompra: "Por pagar", contacto: null })];
      const f = { q: null, tipo: null, comuna: null, recompra: null };
      expect(filtrarClientes(lista, { ...f, q: "fogon" }).map((c) => c.organizacionId)).toEqual([1]);
      expect(filtrarClientes(lista, { ...f, q: "76111222" }).map((c) => c.organizacionId)).toEqual([1]);
      expect(filtrarClientes(lista, { ...f, tipo: "Persona" }).map((c) => c.organizacionId)).toEqual([2]);
      expect(filtrarClientes(lista, { ...f, comuna: "Ñuñoa", recompra: "Mensual" }).map((c) => c.organizacionId)).toEqual([1]);
    });

    const fila = (id: number, oferta: StockInventario["oferta"], diferencia: number | null, ean: string | null = null): StockInventario => ({
      producto: { id, sku: `SKU-${id}`, ean, nombre: `Producto ${id}`, marca: null, formato: null, unidad: "unidad", estado: "publicado" },
      cajas: 10, reservadas: 0, cupoLibre: 10, actualizadoEn: null, oferta, diferencia
    });
    it("categoriaCupo y filtrarStock (por EAN y por comparación)", () => {
      const o = (cajas: number | null) => ({ id: 1, estado: "publicada" as const, cajasDisponibles: cajas, unidadesPorCaja: 1 });
      const lista = [fila(1, null, null), fila(2, o(null), null), fila(3, o(10), 0, "7801"), fila(4, o(12), 2), fila(5, o(8), -2)];
      expect(lista.map(categoriaCupo)).toEqual(["sin_oferta", "sin_cifra", "igualado", "sobre", "bajo"]);
      expect(filtrarStock(lista, { q: "7801", cupo: null }).map((s) => s.producto.id)).toEqual([3]);
      expect(filtrarStock(lista, { q: null, cupo: "sobre" }).map((s) => s.producto.id)).toEqual([4]);
    });

    it("cumpleStock: sin stock, stock bajo y con stock", () => {
      expect(cumpleStock({ cajasDisponibles: 0 }, "sin")).toBeTrue();
      expect(cumpleStock({ cajasDisponibles: 5 }, "bajo")).toBeTrue();
      expect(cumpleStock({ cajasDisponibles: 50 }, "bajo")).toBeFalse();
      expect(cumpleStock({ cajasDisponibles: null }, "con")).toBeTrue();
      expect(cumpleStock({ cajasDisponibles: 0 }, null)).toBeTrue();
    });
  });

  describe("Calificaciones", () => {
    it("filtra por puntaje y por comentario desde la URL, y el folio abre la orden", async () => {
      TestBed.configureTestingModule({
        imports: [CalificacionesProveedorComponent],
        providers: [provideRouter([{ path: "**", component: CalificacionesProveedorComponent }]), provideHttpClient(), provideHttpClientTesting()]
      });
      const ctrl = TestBed.inject(HttpTestingController);
      await TestBed.inject(Router).navigateByUrl("/?puntaje=5&comentario=1");
      const f = TestBed.createComponent(CalificacionesProveedorComponent);
      f.detectChanges();
      const item = (id: number, puntaje: number, comentario: string | null) => ({ id, ordenEnvioId: id * 10, ordenCodigo: `CM-${id}`, cliente: "El Fogón", puntaje, comentario, creadaEn: "2026-12-10T12:00:00Z" });
      ctrl.expectOne(`${API}/calificaciones/recibidas?pagina=1&tamano=20`).flush({
        resumen: { promedio: 4.3, cantidad: 3, distribucion: { "5": 2, "4": 0, "3": 1, "2": 0, "1": 0 } },
        entregasATiempoPct: 90,
        items: [item(1, 5, "Excelente"), item(2, 5, null), item(3, 3, "Llegó tarde")],
        total: 3, pagina: 1, tamano: 20
      });
      await f.whenStable();
      f.detectChanges();
      const el: HTMLElement = f.nativeElement;
      const filas = el.querySelectorAll(".lista li");
      expect(filas.length).toBe(1);
      expect(filas[0]!.textContent).toContain("Excelente");
      expect(filas[0]!.querySelector("a")!.getAttribute("href")).toBe("/proveedor/ventas/10");
      ctrl.verify();
    });
  });
});
