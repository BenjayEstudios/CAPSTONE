import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { environment } from "../../../environments/environment";
import { FichaProducto, OfertaFicha } from "../../core/models/catalogo.models";
import { CarroState } from "../../core/state/carro.state";
import { SessionState } from "../../core/state/session.state";
import { usuarioDePrueba } from "../../core/testing/usuario-de-prueba";
import { cajasMinimas, precioPorUnidad, textoMinimo, textoPrecioCaja, unidadesDeCaja } from "../../shared/compra";
import { conStock, ProductoComponent } from "./producto.component";

const API = environment.apiUrl;
// precio = el de UNA unidad (caja de 1 L); la oferta publica la caja de 12 (KAN-212).
const oferta = (id: number, precio: number, nombre: string, over: Partial<OfertaFicha> = {}): OfertaFicha => ({
  id, precioUnitario: precio * 12, precioPorUnidad: precio, precioNormalizado: { valor: precio, por: "L" }, unidadesPorCaja: 12, cajasDisponibles: 50, minimoCompra: 1,
  plazoHoras: 24, modalidadEntrega: "ambos", notasCliente: null,
  proveedor: { id: id + 100, nombre, entregasATiempoPct: 95, despachoGratisDesde: 150000, costoDespacho: 4990,
    zona: { comuna: "Quilicura", region: "Metropolitana de Santiago" }, calificacion: { promedio: 4.67, cantidad: 6 } },
  ...over
});
const FICHA: FichaProducto = {
  id: 9, sku: "LEC-0001", nombre: "Leche entera", marca: "Colún", formato: "Caja 1 L", contenido: 1, unidad: "L", categoriaId: 11,
  imagenUrl: null, descripcion: null, precioReferencia: 1190,
  categoria: { id: 11, nombre: "Leches y cremas", padre: { id: 2, nombre: "Lácteos y huevos" } },
  ofertas: [oferta(18, 1090, "Los Andes Food Service"), oferta(19, 1120, "FrigoSur"), oferta(20, 1150, "Valle Central Mayorista"), oferta(21, 1290, "Otro")]
};

describe("Ficha de producto (KAN-92, KAN-93)", () => {
  let ctrl: HttpTestingController;

  async function abrir(url = "/producto/9?origen=catalogo", ficha: FichaProducto | null = FICHA) {
    TestBed.configureTestingModule({
      imports: [ProductoComponent],
      providers: [provideRouter([{ path: "producto/:id", component: ProductoComponent }]), provideHttpClient(), provideHttpClientTesting()]
    });
    ctrl = TestBed.inject(HttpTestingController);
    // El harness monta el componente dentro del router-outlet, asi recibe el :id de la ruta.
    const h = await RouterTestingHarness.create();
    const componentInstance = await h.navigateByUrl(url, ProductoComponent);
    const req = ctrl.expectOne(`${API}/catalogo/productos/9`);
    if (ficha) req.flush(ficha);
    else req.flush({ error: { code: "PRODUCTO_NO_ENCONTRADO" } }, { status: 404, statusText: "x" });
    await h.fixture.whenStable();
    h.detectChanges();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { componentInstance, nativeElement: h.routeNativeElement as any };
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("muestra formato, SKU, precio mas bajo hoy y la diferencia; registra vista_producto con su origen", async () => {
    const f = await abrir();
    const texto = f.nativeElement.textContent.replace(/\s+/g, " ");
    expect(texto).toContain("Caja 1 L · Colún · SKU LEC-0001");
    expect(f.nativeElement.querySelector(".tinta-desfasada").textContent.trim()).toBe("$13.080");
    expect(texto).toContain("por caja (12 unidades) · $1.090 c/u");
    expect(texto).toContain("4 distribuidores publican este producto");
    expect(texto).toContain("$200 por unidad entre el más barato y el más caro");
    const ev = ctrl.expectOne(`${API}/eventos/lote`);
    expect(ev.request.body.eventos[0]).toEqual(jasmine.objectContaining({ tipo_evento: "vista_producto", producto_id: 9, origen: "catalogo" }));
    ev.flush(null, { status: 202, statusText: "x" });
  });

  it("tabla: todos los distribuidores con precio, por L, plazo, minimo, zona y 'Mas bajo' en el primero", async () => {
    const f = await abrir();
    const filas = [...f.nativeElement.querySelectorAll("tbody tr")] as HTMLElement[];
    expect(filas).toHaveSize(4);
    const primera = filas[0]!.textContent!.replace(/\s+/g, " ");
    expect(primera).toContain("Los Andes Food Service");
    expect(primera).toContain("Quilicura · Metropolitana de Santiago");
    expect(primera).toContain("$13.080 (12 unidades)");
    expect(primera).toContain("$1.090 c/u");
    expect(primera).toContain("$1.090/L");
    expect(primera).toContain("Sin mínimo");
    expect(primera).toContain("Más bajo");
    expect(filas[1]!.textContent).not.toContain("Más bajo");
  });

  it("lado a lado: los 3 mas baratos con su diferencia, 'Comprar a <distribuidor>' y 'Ver los N en tabla'", async () => {
    const f = await abrir("/producto/9?vista=lado");
    const texto = f.nativeElement.querySelector(".lado-a-lado").textContent.replace(/\s+/g, " ");
    expect(texto).toContain("Los Andes Food Service");
    expect(texto).toContain("Valle Central Mayorista");
    expect(texto).not.toContain("Otro");
    expect(texto).toContain("$13.080");
    expect(texto).toContain("+$30");
    expect(texto).toContain("+$60");
    const botones = [...f.nativeElement.querySelectorAll(".lado-a-lado .btn-comprar")].map((b: HTMLElement) => b.textContent?.trim());
    expect(botones).toEqual(["Comprar a Los Andes Food Service", "Comprar a FrigoSur", "Comprar a Valle Central Mayorista"]);
    expect(f.nativeElement.textContent).toContain("Ver los 4 en tabla");
  });

  it("Comprar sin sesion registra click_oferta y lleva a ingresar volviendo a la ficha", async () => {
    const f = await abrir("/producto/9");
    ctrl.match(`${API}/eventos/lote`).forEach((r) => r.flush(null, { status: 202, statusText: "x" }));
    const nav = spyOn(TestBed.inject(Router), "navigate").and.resolveTo(true);
    await f.componentInstance.comprar(FICHA.ofertas[1]!);
    const ev = ctrl.expectOne(`${API}/eventos/lote`);
    expect(ev.request.body.eventos[0]).toEqual(jasmine.objectContaining({ tipo_evento: "click_oferta", producto_id: 9, oferta_id: 19, convirtio: false }));
    ev.flush(null, { status: 202, statusText: "x" });
    expect(nav).toHaveBeenCalledWith(["/ingresar"], { queryParams: { returnUrl: jasmine.any(String) } });
  });

  it("Comprar como comprador suma la oferta al carro actual (PUT /carro) y lo confirma", async () => {
    TestBed.resetTestingModule();
    const f = await abrir("/producto/9");
    TestBed.inject(SessionState).iniciar("t", usuarioDePrueba());
    ctrl.match(`${API}/carro`).forEach((r) => r.flush({ id: 1, estado: "abierto", items: [] }));
    TestBed.inject(CarroState).items.set([
      { ofertaId: 5, cantidad: 2, precioVisto: 3000, precioActual: 3000, productoId: 3, nombreProducto: "Arroz", formato: null, proveedorId: 2, disponible: true, cajasDisponibles: 9 }
    ]);
    ctrl.match(`${API}/eventos/lote`).forEach((r) => r.flush(null, { status: 202, statusText: "x" }));

    const p = f.componentInstance.comprar(FICHA.ofertas[0]!);
    ctrl.match(`${API}/eventos/lote`).forEach((r) => r.flush(null, { status: 202, statusText: "x" }));
    const put = ctrl.expectOne((r) => r.method === "PUT" && r.url === `${API}/carro`);
    expect(put.request.body).toEqual({ items: [{ ofertaId: 5, cantidad: 2, precioVisto: 3000 }, { ofertaId: 18, cantidad: 1, precioVisto: 13080 }] });
    put.flush({ id: 1, estado: "abierto", items: [] });
    await p;
    expect(f.componentInstance.aviso()?.texto).toContain("Agregaste 1 caja de Leche entera de Los Andes Food Service");
  });

  it("un proveedor no puede comprar; un producto que no esta da 404 amable", async () => {
    TestBed.resetTestingModule();
    const f = await abrir("/producto/9");
    TestBed.inject(SessionState).iniciar("t", usuarioDePrueba({ organizacion: { id: 2, nombre: "Los Andes", tipo: "proveedor", estado: "activa" } }));
    await f.componentInstance.comprar(FICHA.ofertas[0]!);
    expect(f.componentInstance.aviso()?.texto).toContain("cuenta de comprador");

    TestBed.resetTestingModule();
    const g = await abrir("/producto/9", null);
    expect(g.nativeElement.textContent).toContain("Este producto no está en el catálogo");
  });

  it("KAN-212: el minimo de compra va en cajas; al menos 1", () => {
    expect(cajasMinimas({ minimoCompra: null })).toBe(1);
    expect(cajasMinimas({ minimoCompra: 1 })).toBe(1);
    expect(cajasMinimas({ minimoCompra: 3 })).toBe(3);
    expect(textoMinimo(null)).toBe("Sin mínimo");
    expect(textoMinimo(2)).toBe("Mínimo 2 cajas");
  });

  it("KAN-212: precio por unidad de la caja y su texto", () => {
    expect(unidadesDeCaja(null)).toBe(1);
    expect(unidadesDeCaja(0)).toBe(1);
    expect(precioPorUnidad(49960, 4)).toBe(12490);
    expect(precioPorUnidad(20990, null)).toBe(20990);
    expect(textoPrecioCaja(49960, 4)).toBe("$49.960 por caja (4 unidades) · $12.490 c/u");
    expect(textoPrecioCaja(20990, 1)).toBe("$20.990 por caja (1 unidad)");
  });

  it("KAN-212: la caja mas barata no gana si la unidad sale mas cara (el backend ordena por unidad)", async () => {
    // Los Andes: caja de 4 a $49.960 ($12.490 c/u). Valle Central: caja de 3 a $38.670 ($12.890 c/u).
    const aceite: FichaProducto = {
      ...FICHA, id: 1, nombre: "Aceite vegetal maravilla", formato: "Bidón 5 L", contenido: 5,
      ofertas: [
        oferta(1, 12490, "Los Andes Food Service", { precioUnitario: 49960, unidadesPorCaja: 4, precioNormalizado: { valor: 2498, por: "L" } }),
        oferta(2, 12890, "Valle Central Mayorista", { precioUnitario: 38670, unidadesPorCaja: 3, precioNormalizado: { valor: 2578, por: "L" } })
      ]
    };
    const f = await abrir("/producto/9", { ...aceite, id: 9 });
    const filas = ([...f.nativeElement.querySelectorAll("tbody tr")] as HTMLElement[]).map((r) => r.textContent!.replace(/\s+/g, " "));
    expect(filas[0]).toContain("$49.960 (4 unidades)");
    expect(filas[0]).toContain("$12.490 c/u");
    expect(filas[0]).toContain("Más bajo");
    expect(filas[1]).toContain("$38.670 (3 unidades)");
    expect(filas[1]).toContain("$12.890 c/u");
    expect(f.nativeElement.textContent.replace(/\s+/g, " ")).toContain("$400 por unidad entre el más barato y el más caro");
  });

  it("con foto: la foto abre la vista ampliada; sin la linea 'La imagen es de referencia'", async () => {
    const f = await abrir("/producto/9", {
      ...FICHA, imagenUrl: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
      imagenAtribucion: { fuente: "Unsplash", autor: "John Vid", licencia: "Licencia Unsplash", urlFuente: "https://unsplash.com/photos/x" }
    });
    const figura = f.nativeElement.querySelector("figure.imagen") as HTMLElement;
    const foto = figura.querySelector("app-foto-producto button.foto") as HTMLButtonElement;
    expect(foto.getAttribute("aria-label")).toBe("Ver la foto ampliada de Leche entera");
    expect(foto.querySelector("img")!.getAttribute("alt")).toBe("Leche entera");
    expect((figura.querySelector("dialog") as HTMLDialogElement).open).toBeFalse();
    // Foto referencial (sin licenciaUrl): bajo la foto solo queda la pista de la lupa.
    expect(figura.querySelector(".atribucion")).toBeNull();
    expect(figura.querySelector(":scope > figcaption")).toBeNull();
    expect(figura.textContent).not.toContain("La imagen es de referencia");
    expect(figura.querySelector("app-foto-producto .pista")).not.toBeNull();
  });

  it("con foto CC BY-SA (trae licenciaUrl): la atribucion se ve en la ficha, fuera de la vista ampliada", async () => {
    const f = await abrir("/producto/9", {
      ...FICHA, imagenUrl: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
      imagenAtribucion: { fuente: "Open Food Facts", autor: "contribuidor-off", licencia: "CC BY-SA 3.0",
        licenciaUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.es" }
    });
    const figura = f.nativeElement.querySelector("figure.imagen") as HTMLElement;
    const atribucion = figura.querySelector(":scope > app-atribucion-imagen .atribucion") as HTMLElement;
    expect(atribucion.textContent!.replace(/\s+/g, " ")).toContain("Foto: Open Food Facts (contribuidor-off) · CC BY-SA 3.0");
  });

  it("entrega en chips: despacho con costo y plazo (y gratis sobre), retiro gratis o 'No despacha a tu zona'", async () => {
    const f = await abrir("/producto/9", {
      ...FICHA,
      ofertas: [
        oferta(18, 1090, "Los Andes Food Service"),
        oferta(19, 1120, "Solo despacho", { modalidadEntrega: "despacho", plazoHoras: 48 }),
        oferta(20, 1150, "Solo retiro", { modalidadEntrega: "retiro" }),
        oferta(21, 1290, "Lejos", { modalidadEntrega: "despacho", proveedor: { ...oferta(21, 1, "Lejos").proveedor, costoDespacho: null } })
      ]
    });
    const chips = ([...f.nativeElement.querySelectorAll("tbody tr")] as HTMLElement[]).map((tr) =>
      Array.from(tr.querySelectorAll(".chip")).map((c) => Array.from(c.querySelectorAll("span, small")).map((t) => t.childNodes[0]!.textContent!.trim()).join(" | "))
    );
    expect(chips[0]).toEqual(["Despacho $4.990 · 24 h | Gratis sobre $150.000", "Retiro en tienda · gratis"]);
    expect(chips[1]).toEqual(["Despacho $4.990 · 48 h | Gratis sobre $150.000"]);
    expect(chips[2]).toEqual(["Retiro en tienda · gratis | Listo en 24 h"]);
    expect(chips[3]).toEqual(["No despacha a tu zona"]);
    expect(f.nativeElement.querySelector("tbody .chip-retiro app-icono")).not.toBeNull();
  });

  it("sin stock: la oferta va al final, marcada y sin Comprar; no cuenta para el precio mas bajo", async () => {
    const f = await abrir("/producto/9", {
      ...FICHA,
      ofertas: [oferta(18, 1090, "Agotado", { cajasDisponibles: 0 }), oferta(19, 1120, "FrigoSur"), oferta(20, 1150, "Poco", { cajasDisponibles: 1, minimoCompra: 2 })]
    });
    const filas = ([...f.nativeElement.querySelectorAll("tbody tr")] as HTMLElement[]).map((r) => r.textContent!.replace(/\s+/g, " "));
    expect(filas[0]).toContain("FrigoSur");
    expect(filas[0]).toContain("Comprar");
    expect(filas[1]).toContain("Agotado");
    expect(filas[1]).toContain("Sin stock");
    expect(filas[1]).not.toContain("Comprar");
    // 1 caja con minimo de 2: tampoco se puede comprar.
    expect(filas[2]).toContain("Sin stock");
    expect(f.nativeElement.querySelector(".tinta-desfasada").textContent.trim()).toBe("$13.440");
    expect(f.nativeElement.textContent.replace(/\s+/g, " ")).toContain("1 distribuidor publica este producto");
    // comprar() tampoco deja agregar una agotada.
    const nav = spyOn(TestBed.inject(Router), "navigate").and.resolveTo(true);
    await f.componentInstance.comprar(f.componentInstance.ficha()!.ofertas[0]!);
    expect(nav).not.toHaveBeenCalled();
    expect(f.componentInstance.aviso()).toBeNull();
    expect(conStock({ cajasDisponibles: null, minimoCompra: 5 })).toBeTrue();
    expect(conStock({ cajasDisponibles: 0, minimoCompra: null })).toBeFalse();
  });
});
