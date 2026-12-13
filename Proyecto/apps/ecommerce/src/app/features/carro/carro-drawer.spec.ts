import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { environment } from "../../../environments/environment";
import { FichaProducto, OfertaFicha } from "../../core/models/catalogo.models";
import { CarroDrawerState } from "../../core/state/carro-drawer.state";
import { ItemCarro } from "../../core/state/carro.state";
import { SessionState } from "../../core/state/session.state";
import { usuarioDePrueba } from "../../core/testing/usuario-de-prueba";
import { CarroDrawerComponent } from "./carro-drawer.component";

const API = environment.apiUrl;
const oferta = (id: number, proveedorId: number, nombre: string, over: Partial<OfertaFicha> = {}): OfertaFicha => ({
  id, precioUnitario: 12000, precioPorUnidad: 1000, precioNormalizado: null, unidadesPorCaja: 12, cajasDisponibles: 5, minimoCompra: 1,
  plazoHoras: 24, modalidadEntrega: "ambos", notasCliente: null,
  proveedor: { id: proveedorId, nombre, entregasATiempoPct: null, despachoGratisDesde: null, costoDespacho: 4990, zona: null, calificacion: { promedio: null, cantidad: 0 } },
  ...over
});
const ficha = (id: number, nombre: string, ofertas: OfertaFicha[]): FichaProducto => ({
  id, sku: `SKU-${id}`, nombre, marca: null, formato: "Caja", contenido: null, unidad: "unidad", categoriaId: 1, imagenUrl: `/img/${id}.jpg`,
  descripcion: null, precioReferencia: null, categoria: { id: 1, nombre: "Abarrotes", padre: null }, ofertas
});
const item = (ofertaId: number, productoId: number, proveedorId: number, cantidad: number, over: Partial<ItemCarro> = {}): ItemCarro => ({
  ofertaId, cantidad, precioVisto: 12000, precioActual: 12000, productoId, nombreProducto: `Producto ${productoId}`, formato: "Caja",
  proveedorId, disponible: true, cajasDisponibles: 5, ...over
});

describe("Carro lateral (2026-12-12)", () => {
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [CarroDrawerComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => localStorage.clear());

  function montar() {
    const f = TestBed.createComponent(CarroDrawerComponent);
    f.detectChanges();
    return { f, estado: TestBed.inject(CarroDrawerState), dialogo: f.nativeElement.querySelector("dialog.drawer") as HTMLDialogElement };
  }

  /** Comprador con dos distribuidores en el carro; devuelve el drawer ya abierto y con las fichas. */
  async function abrirConCarro() {
    TestBed.inject(SessionState).iniciar("t", usuarioDePrueba());
    const m = montar();
    const items = [item(1, 10, 2, 2), item(2, 20, 3, 1, { cajasDisponibles: 1 })];
    ctrl.match(`${API}/carro`).forEach((r) => r.flush({ id: 1, estado: "abierto", items }));
    m.estado.abrir();
    m.f.detectChanges();
    // El contenido recarga el carro al abrirse y pide las fichas que faltan.
    ctrl.match(`${API}/carro`).forEach((r) => r.flush({ id: 1, estado: "abierto", items }));
    await m.f.whenStable();
    ctrl.expectOne(`${API}/catalogo/productos/10`).flush(ficha(10, "Leche entera", [oferta(1, 2, "Los Andes")]));
    ctrl.expectOne(`${API}/catalogo/productos/20`).flush(ficha(20, "Queso gauda", [oferta(2, 3, "FrigoSur", { cajasDisponibles: 1 })]));
    // Promise.allSettled de las fichas resuelve en otra vuelta.
    await new Promise((r) => setTimeout(r, 0));
    await m.f.whenStable();
    m.f.detectChanges();
    return m;
  }

  it("se abre como dialogo modal sin navegar y se cierra con la X devolviendo el foco", async () => {
    const { f, estado, dialogo } = montar();
    const origen = document.createElement("button");
    document.body.appendChild(origen);
    origen.focus();
    expect(dialogo.open).toBeFalse();

    estado.abrir();
    f.detectChanges();
    expect(dialogo.open).toBeTrue();
    expect(dialogo.getAttribute("aria-labelledby")).toBe("titulo-carro-lateral");
    // El foco queda dentro, en "Cerrar".
    expect(document.activeElement).toBe(dialogo.querySelector("button.cerrar"));

    (dialogo.querySelector("button.cerrar") as HTMLButtonElement).click();
    f.detectChanges();
    await new Promise((r) => setTimeout(r, 250));
    expect(dialogo.open).toBeFalse();
    expect(document.activeElement).toBe(origen);
    origen.remove();
  });

  it("Escape y un clic en el fondo lo cierran; navegar tambien", async () => {
    const { f, estado, dialogo } = montar();
    estado.abrir();
    f.detectChanges();
    dialogo.dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(estado.abierto()).toBeFalse();

    estado.abrir();
    f.detectChanges();
    dialogo.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(estado.abierto()).toBeFalse();

    estado.abrir();
    f.detectChanges();
    await TestBed.inject(Router).navigateByUrl("/");
    expect(estado.abierto()).toBeFalse();
  });

  it("sin sesion invita a ingresar volviendo a la misma pagina", () => {
    const { f, estado, dialogo } = montar();
    estado.abrir();
    f.detectChanges();
    expect(dialogo.textContent).toContain("Ingresa para armar tu carro");
    expect(dialogo.querySelector("a[href^='/ingresar']")).not.toBeNull();
  });

  it("agrupa por distribuidor con chips de entrega, subtotales y total", async () => {
    const { dialogo } = await abrirConCarro();
    const grupos = Array.from(dialogo.querySelectorAll(".grupo")).map((g) => g.textContent!.replace(/\s+/g, " "));
    expect(grupos).toHaveSize(2);
    expect(grupos[0]).toContain("Los Andes");
    expect(grupos[0]).toContain("Entrega 24 h");
    expect(grupos[0]).toContain("Despacho $4.990");
    expect(grupos[0]).toContain("2 cajas");
    expect(grupos[0]).toContain("$24.000");
    expect(grupos[1]).toContain("FrigoSur");
    // 3 cajas x $12.000 + 2 despachos de $4.990.
    expect(dialogo.querySelector(".pie .total dd")!.textContent!.trim()).toBe("$45.980");
    expect(dialogo.querySelector("a[href='/carro']")?.textContent).toContain("Ver carro completo");
    expect(dialogo.querySelector(".miniatura img")?.getAttribute("alt")).toBe("Producto 10");
  });

  it("+ y – cambian la cantidad (PUT /carro) y respetan el stock", async () => {
    const { f, dialogo } = await abrirConCarro();
    const botones = dialogo.querySelectorAll<HTMLButtonElement>(".paso");
    // FrigoSur tiene 1 caja en stock y 1 en el carro: no se puede subir ni bajar.
    expect(botones[2]!.disabled).toBeTrue();
    expect(botones[3]!.disabled).toBeTrue();

    botones[1]!.click(); // + en Los Andes
    const put = ctrl.expectOne((r) => r.method === "PUT" && r.url === `${API}/carro`);
    expect(put.request.body.items).toEqual([
      { ofertaId: 1, cantidad: 3, precioVisto: 12000 },
      { ofertaId: 2, cantidad: 1, precioVisto: 12000 }
    ]);
    put.flush({ id: 1, estado: "abierto", items: [item(1, 10, 2, 3), item(2, 20, 3, 1, { cajasDisponibles: 1 })] });
    await f.whenStable();
    f.detectChanges();
    expect(dialogo.querySelector(".grupo")!.textContent).toContain("3 cajas");
  });

  it("Ir a pagar cierra el panel y lleva al checkout", async () => {
    const { f, estado, dialogo } = await abrirConCarro();
    const nav = spyOn(TestBed.inject(Router), "navigate").and.resolveTo(true);
    (dialogo.querySelector(".ir-a-pagar") as HTMLButtonElement).click();
    f.detectChanges();
    expect(estado.abierto()).toBeFalse();
    expect(nav).toHaveBeenCalledWith(["/checkout"]);
  });
});
