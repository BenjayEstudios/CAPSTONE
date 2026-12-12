import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { environment } from "../../../environments/environment";
import { NavegadorPasarela } from "../../core/checkout/checkout.service";
import { EnvioOrden, OrdenDetalle } from "../../core/models/checkout.models";
import { CarroState, ItemCarro } from "../../core/state/carro.state";
import { SessionState } from "../../core/state/session.state";
import { usuarioDePrueba } from "../../core/testing/usuario-de-prueba";
import { CarroComponent } from "../carro/carro.component";
import { avisoVolverAComprar, lineasDelPedido, PedidoComponent } from "./pedido.component";

const API = environment.apiUrl;

const item = (ofertaId: number, cantidad: number, precioVisto: number, disponible = true): ItemCarro => ({
  ofertaId, cantidad, precioVisto, precioActual: disponible ? precioVisto : null, productoId: disponible ? ofertaId + 100 : null, nombreProducto: disponible ? `Producto ${ofertaId}` : null,
  formato: null, proveedorId: disponible ? 2 : null, disponible, cajasDisponibles: null
});
const linea = (ofertaId: number, cantidad: number, precioUnitario: number) => ({ ofertaId, nombreProducto: `Producto ${ofertaId}`, formato: null, precioUnitario, cantidad, totalLinea: precioUnitario * cantidad });
const envio = (id: number, lineas: ReturnType<typeof linea>[]): EnvioOrden => ({
  id, proveedorId: id, proveedorNombre: `Proveedor ${id}`, modalidad: "despacho", plazoHoras: 24, costoDespacho: 0, subtotal: 1000, estado: "entregado", lineas
});
const orden = (estado: OrdenDetalle["estado"], envios = [envio(1, [linea(3, 1, 4800), linea(7, 2, 9000)]), envio(2, [linea(7, 1, 9000)])]): OrdenDetalle => ({
  id: 9, codigo: "CM-10009", estado, estadoPago: estado === "pendiente_pago" ? "autorizado" : "pagado", medioPago: "tarjeta",
  creadaEn: "2026-10-13T12:45:00.000Z", pagadoEn: estado === "pendiente_pago" ? null : "2026-10-13T12:47:00.000Z", requiereFactura: false,
  subtotal: 31800, costoDespachoTotal: 0, total: 31800, envios
});
const rechazo = (code: string, ofertaIds: number[], status = code === "OFERTA_NO_ENCONTRADA" ? 404 : 409) =>
  [{ error: { code, message: "x", detalle: { ofertaIds } } }, { status, statusText: "x" }] as const;
const esperar = () => new Promise((r) => setTimeout(r));

describe("Volver a comprar (KAN-248)", () => {
  let ctrl: HttpTestingController;

  describe("CarroState.volverAComprar", () => {
    let carro: CarroState;
    afterEach(() => localStorage.clear());

    beforeEach(() => {
      // Sin sesion: si otra spec dejo un comprador en localStorage, CarroState pediria GET /carro
      // y ctrl.verify() fallaria segun el orden aleatorio de Jasmine.
      localStorage.clear();
      TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
      ctrl = TestBed.inject(HttpTestingController);
      carro = TestBed.inject(CarroState);
      TestBed.flushEffects();
    });
    const put = () => ctrl.expectOne((r) => r.method === "PUT" && r.url === `${API}/carro`);

    it("suma las cajas de lo que ya estaba (con su precio visto) y agrega lo nuevo con el precio pagado, en un solo PUT", async () => {
      carro.items.set([item(3, 2, 5000), item(5, 1, 7000)]);
      const p = carro.volverAComprar(lineasDelPedido(orden("entregada")));
      const req = put();
      expect(req.request.body).toEqual({ items: [
        { ofertaId: 3, cantidad: 3, precioVisto: 5000 },
        { ofertaId: 5, cantidad: 1, precioVisto: 7000 },
        { ofertaId: 7, cantidad: 3, precioVisto: 9000 }
      ] });
      req.flush({ id: 1, estado: "abierto", items: [item(3, 3, 5000), item(5, 1, 7000), item(7, 3, 9000)] });
      expect(await p).toEqual({ agregadas: 2, omitidas: 0, quitadasDelCarro: 0 });
      expect(carro.items().map((i) => i.ofertaId)).toEqual([3, 5, 7]);
    });

    it("una oferta pausada (409) o inexistente (404) se omite y se reintenta sin ella", async () => {
      const p = carro.volverAComprar([...lineasDelPedido(orden("entregada")), { ofertaId: 11, cantidad: 1, precioUnitario: 100 }]);
      put().flush(...rechazo("OFERTA_NO_DISPONIBLE", [7]));
      await esperar();
      put().flush(...rechazo("OFERTA_NO_ENCONTRADA", [11]));
      await esperar();
      const req = put();
      expect(req.request.body).toEqual({ items: [{ ofertaId: 3, cantidad: 1, precioVisto: 4800 }] });
      req.flush({ id: 1, estado: "abierto", items: [item(3, 1, 4800)] });
      expect(await p).toEqual({ agregadas: 1, omitidas: 2, quitadasDelCarro: 0 });
    });

    it("si no queda ninguna del pedido, no toca el carro", async () => {
      carro.items.set([item(5, 1, 7000)]);
      const p = carro.volverAComprar(lineasDelPedido(orden("entregada")));
      put().flush(...rechazo("OFERTA_NO_DISPONIBLE", [3, 7]));
      expect(await p).toEqual({ agregadas: 0, omitidas: 2, quitadasDelCarro: 0 });
      ctrl.verify();
      expect(carro.items().map((i) => i.ofertaId)).toEqual([5]);
    });

    it("una línea del carro que ya no estaba disponible se quita para poder guardar, y se cuenta aparte", async () => {
      carro.items.set([item(99, 1, 1000, false)]);
      const p = carro.volverAComprar([{ ofertaId: 3, cantidad: 1, precioUnitario: 4800 }]);
      put().flush(...rechazo("OFERTA_NO_DISPONIBLE", [99]));
      await esperar();
      put().flush({ id: 1, estado: "abierto", items: [item(3, 1, 4800)] });
      expect(await p).toEqual({ agregadas: 1, omitidas: 0, quitadasDelCarro: 1 });
    });

    it("otro error se propaga sin reintentar", async () => {
      const p = carro.volverAComprar([{ ofertaId: 3, cantidad: 1, precioUnitario: 4800 }]);
      put().flush({ error: { code: "ERROR_INTERNO" } }, { status: 500, statusText: "x" });
      await expectAsync(p).toBeRejected();
      ctrl.verify();
    });
  });

  it("textos del aviso", () => {
    expect(avisoVolverAComprar("CM-10009", { agregadas: 2, omitidas: 0, quitadasDelCarro: 0 })).toEqual({
      texto: "Agregamos los 2 productos de tu pedido CM-10009. Si ya estaban en el carro, sumamos las cajas.", tono: "ok"
    });
    expect(avisoVolverAComprar("CM-10009", { agregadas: 1, omitidas: 0, quitadasDelCarro: 0 }).texto).toContain("Agregamos el producto de tu pedido CM-10009.");
    expect(avisoVolverAComprar("CM-10009", { agregadas: 1, omitidas: 1, quitadasDelCarro: 0 })).toEqual({
      texto: "Agregamos 1 producto de tu pedido CM-10009. Uno ya no está disponible y no se agregó.", tono: "aviso"
    });
    expect(avisoVolverAComprar("CM-10009", { agregadas: 3, omitidas: 2, quitadasDelCarro: 2 }).texto).toBe(
      "Agregamos 3 productos de tu pedido CM-10009. 2 ya no están disponibles y no se agregaron. También quitamos del carro 2 productos que ya no estaban disponibles."
    );
  });

  describe("en el detalle del pedido", () => {
    @Component({ standalone: true, template: "carro" })
    class CarroFalsoComponent {}

    async function abrir(o: OrdenDetalle) {
      TestBed.configureTestingModule({
        providers: [
          provideRouter([{ path: "pedidos/:id", component: PedidoComponent }, { path: "carro", component: CarroFalsoComponent }]),
          provideHttpClient(), provideHttpClientTesting(),
          { provide: NavegadorPasarela, useValue: { ir: jasmine.createSpy("ir") } }
        ]
      });
      ctrl = TestBed.inject(HttpTestingController);
      TestBed.inject(SessionState).iniciar("t", usuarioDePrueba());
      const h = await RouterTestingHarness.create();
      await h.navigateByUrl("/pedidos/9");
      ctrl.match(`${API}/carro`).forEach((r) => r.flush({ id: null, estado: "abierto", items: [] }));
      ctrl.expectOne(`${API}/ordenes/9`).flush(o);
      await h.fixture.whenStable();
      ctrl.match(`${API}/ordenes/9/documentos`).forEach((r) => r.flush([]));
      await h.fixture.whenStable();
      h.detectChanges();
      return h;
    }
    const boton = (h: RouterTestingHarness) => h.routeNativeElement!.querySelector<HTMLButtonElement>(".volver-a-comprar");

    beforeEach(() => localStorage.clear());
    afterEach(() => localStorage.clear());

    it("no se ofrece en un pedido pendiente de pago", async () => {
      const h = await abrir(orden("pendiente_pago"));
      expect(boton(h)).toBeNull();
    });

    it("suma al carro y termina en /carro con el aviso", async () => {
      const h = await abrir(orden("entregada"));
      expect(boton(h)!.textContent!.trim()).toBe("Volver a comprar");
      boton(h)!.click();
      const req = ctrl.expectOne((r) => r.method === "PUT" && r.url === `${API}/carro`);
      expect(req.request.body.items).toEqual([{ ofertaId: 3, cantidad: 1, precioVisto: 4800 }, { ofertaId: 7, cantidad: 3, precioVisto: 9000 }]);
      req.flush({ id: 1, estado: "abierto", items: [item(3, 1, 4800), item(7, 3, 9000)] });
      await h.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe("/carro");
      expect(TestBed.inject(CarroState).avisoPendiente()?.texto).toContain("Agregamos los 2 productos de tu pedido CM-10009.");
    });

    it("si nada está disponible, se queda en el pedido y lo explica", async () => {
      const h = await abrir(orden("entregada"));
      boton(h)!.click();
      ctrl.expectOne((r) => r.method === "PUT").flush(...rechazo("OFERTA_NO_DISPONIBLE", [3, 7]));
      await h.fixture.whenStable();
      h.detectChanges();
      expect(TestBed.inject(Router).url).toBe("/pedidos/9");
      expect(h.routeNativeElement!.querySelector("[role=alert]")!.textContent).toContain("Ninguno de los productos de este pedido está disponible hoy.");
    });
  });

  it("el carro muestra el aviso una sola vez", async () => {
    TestBed.configureTestingModule({ imports: [CarroComponent], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionState).iniciar("t", usuarioDePrueba());
    const carro = TestBed.inject(CarroState);
    carro.avisoPendiente.set(avisoVolverAComprar("CM-10009", { agregadas: 1, omitidas: 1, quitadasDelCarro: 0 }));
    const f = TestBed.createComponent(CarroComponent);
    f.detectChanges();
    ctrl.match(`${API}/carro`).forEach((r) => r.flush({ id: 1, estado: "abierto", items: [item(3, 1, 4800)] }));
    await f.whenStable();
    ctrl.match((r) => r.url.startsWith(`${API}/catalogo/productos/`)).forEach((r) => r.flush(null));
    await f.whenStable();
    f.detectChanges();
    const aviso = (f.nativeElement as HTMLElement).querySelector(".aviso-compra")!;
    expect(aviso.textContent).toContain("Uno ya no está disponible y no se agregó.");
    expect(aviso.getAttribute("role")).toBe("status");
    expect(carro.avisoPendiente()).toBeNull();
  });
});
