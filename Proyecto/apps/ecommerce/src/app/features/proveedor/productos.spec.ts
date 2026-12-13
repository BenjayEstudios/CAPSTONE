import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { OfertaProveedor } from "../../core/proveedor/ofertas-proveedor.service";
import { estadoVisible, MisProductosComponent, textoAlertaPrecio, textoCambio, textoDiferencia, textoPosicion } from "./productos.component";

const API = environment.apiUrl;
const oferta = (id: number, nombre: string, extra: Partial<OfertaProveedor> = {}): OfertaProveedor => ({
  id, productoId: id, precioUnitario: 49960, unidadesPorCaja: 4, cajasDisponibles: 40, cajasIniciales: 40, minimoCompra: null, plazoHoras: 24,
  modalidadEntrega: "ambos", notasCliente: null, estado: "publicada", actualizadaEn: "2026-11-20T12:00:00Z",
  producto: { id, sku: `SKU-${id}`, nombre, formato: "Bidón 5 L", unidad: "L", contenido: 5, precioReferencia: 12990, topeSobreReferenciaPct: 30 },
  ...extra
});
const OFERTAS = [
  oferta(1, "Aceite vegetal maravilla"),
  oferta(17, "Leche entera", { precioUnitario: 13080, cajasDisponibles: 0, unidadesPorCaja: 12, producto: { id: 9, sku: "LEC-0001", nombre: "Leche entera", formato: "Caja 1 L", unidad: "L", contenido: 1, precioReferencia: 1190, topeSobreReferenciaPct: 30 } }),
  oferta(30, "Tomate larga vida", { estado: "pausada" }),
  oferta(31, "Palta Hass", { estado: "borrador" })
];

// Precios por caja; la posicion y la diferencia se comparan por unidad (KAN-212).
const COMPARACION = [
  { ofertaId: 1, productoId: 1, producto: "Aceite vegetal maravilla", formato: "Bidón 5 L", miPrecio: 49960, posicion: 1, total: 2, precioMasBajo: 49960, diferencia: 0,
    unidadesPorCaja: 4, miPrecioPorUnidad: 12490, precioMasBajoPorUnidad: 12490, diferenciaPorUnidad: 0 },
  { ofertaId: 5, productoId: 3, producto: "Arroz grado 1 grano largo", formato: "Saco 5 kg", miPrecio: 28760, posicion: 2, total: 2, precioMasBajo: 27960, diferencia: 800,
    unidadesPorCaja: 4, miPrecioPorUnidad: 7190, precioMasBajoPorUnidad: 6990, diferenciaPorUnidad: 200 },
  { ofertaId: 34, productoId: 17, producto: "Guantes de nitrilo", formato: "Caja 100 un", miPrecio: 75900, posicion: 1, total: 1, precioMasBajo: 75900, diferencia: 0,
    unidadesPorCaja: 10, miPrecioPorUnidad: 7590, precioMasBajoPorUnidad: 7590, diferenciaPorUnidad: 0 },
  // KAN-213: sobre el umbral, con su alerta.
  { ofertaId: 10, productoId: 5, producto: "Harina sin polvos de hornear", formato: "Saco 25 kg", miPrecio: 22490, posicion: 2, total: 2, precioMasBajo: 20990, diferencia: 1500,
    unidadesPorCaja: 1, miPrecioPorUnidad: 22490, precioMasBajoPorUnidad: 20990, diferenciaPorUnidad: 1500, alerta: { umbral: 1049, diferenciaPct: 7.1 } }
];

describe("Mis productos publicados (KAN-103)", () => {
  let ctrl: HttpTestingController;

  async function montar() {
    TestBed.configureTestingModule({ imports: [MisProductosComponent], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(MisProductosComponent);
    f.detectChanges();
    ctrl.expectOne(`${API}/ofertas?pagina=1&tamano=100`).flush({ items: OFERTAS, total: OFERTAS.length });
    await f.whenStable();
    ctrl.expectOne(`${API}/ofertas/comparacion`).flush({ items: COMPARACION });
    await new Promise((r) => setTimeout(r));
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  const filas = (el: HTMLElement) => Array.from(el.querySelectorAll("tbody tr:not(.editor)")).map((r) => r.textContent!.replace(/\s+/g, " ").trim());

  it("tabla: producto, formato, precio, unitario, cajas, unidades, despacho, minimo y estado", async () => {
    const f = await montar();
    const el = f.nativeElement as HTMLElement;
    const encabezados = Array.from(el.querySelectorAll("thead th")).map((t) => t.textContent!.trim());
    expect(encabezados.slice(0, 9)).toEqual(["Producto", "Formato", "Precio por caja", "Por unidad", "Cajas", "Unidades", "Despacho", "Mínimo", "Estado"]);
    const aceite = filas(el).find((r) => r.startsWith("Aceite"))!;
    expect(aceite).toContain("Bidón 5 L");
    expect(aceite).toContain("$49.960 (4 un.)");
    expect(aceite).toContain("$12.490 c/u · $2.498/L");
    expect(aceite).toContain("160 un.");
    expect(aceite).toContain("24 h · despacho o retiro");
    expect(aceite).toContain("Publicada");
    expect(filas(el).find((r) => r.startsWith("Leche"))).toContain("Sin stock");
    expect(el.querySelector("h2")!.textContent).toContain("2 publicadas · 1 pausadas · 1 borradores");
  });

  it("filtra por estado y por texto", async () => {
    const f = await montar();
    const c = f.componentInstance;
    c.filtro.set("pausada");
    f.detectChanges();
    expect(filas(f.nativeElement)).toHaveSize(1);
    c.filtro.set(null);
    c.q.set("lec-0001");
    f.detectChanges();
    expect(filas(f.nativeElement)[0]).toContain("Leche entera");
  });

  it("editar precio y stock manda el cambio con motivo y recarga el historial", async () => {
    const f = await montar();
    const c = f.componentInstance;
    void c.editar(OFERTAS[0]!);
    ctrl.expectOne(`${API}/ofertas/1/historial`).flush({ items: [] });
    await f.whenStable();
    c.precio.set(47960);
    c.cajas.set(55);
    c.motivo.set("Llegó un camión");
    const p = c.guardar(OFERTAS[0]!);
    const req = ctrl.expectOne(`${API}/ofertas/1`);
    expect(req.request.method).toBe("PATCH");
    expect(req.request.body).toEqual({ precioUnitario: 47960, cajasDisponibles: 55, motivo: "Llegó un camión" });
    req.flush({ oferta: { ...OFERTAS[0]!, precioUnitario: 47960, cajasDisponibles: 55 }, revisionPrecio: null });
    await Promise.resolve();
    await Promise.resolve();
    ctrl.expectOne(`${API}/ofertas/1/historial`).flush({
      items: [{ id: 9, precioAnterior: 49960, precioNuevo: 47960, cajasAnteriores: 40, cajasNuevas: 55, motivo: "Llegó un camión", cambiadoPor: "Ventas", cambiadoEn: "2026-11-20T23:00:00Z" }]
    });
    await p;
    f.detectChanges();
    const texto = f.nativeElement.textContent.replace(/\s+/g, " ");
    expect(texto).toContain("Guardado. El cambio quedó en el historial de la oferta.");
    expect(texto).toContain("Precio $49.960 → $47.960 · Cajas 40 → 55");
    expect(filas(f.nativeElement).find((r) => r.startsWith("Aceite"))).toContain("$47.960");
  });

  it("KAN-212: el formulario pide precio por caja y unidades por caja, y muestra el precio por unidad", async () => {
    const f = await montar();
    const c = f.componentInstance;
    void c.editar(OFERTAS[0]!);
    ctrl.expectOne(`${API}/ofertas/1/historial`).flush({ items: [] });
    await f.whenStable();
    f.detectChanges();
    const editor = (f.nativeElement.querySelector(".editor") as HTMLElement).textContent!.replace(/\s+/g, " ");
    expect(editor).toContain("Precio por caja (CLP)");
    expect(editor).toContain("Unidades por caja");
    expect(editor).toContain("$12.490 c/u");
    expect(editor).toContain("Tope de publicación: $16.887 por unidad ($67.548 por caja)");
    // Caja de 6 al mismo precio: baja el precio por unidad y se manda el cambio de unidades.
    c.porCaja.set(6);
    f.detectChanges();
    expect(c.precioUnidadEditado()).toBe("$8.327 c/u");
    const p = c.guardar(OFERTAS[0]!);
    const req = ctrl.expectOne(`${API}/ofertas/1`);
    expect(req.request.body).toEqual({ unidadesPorCaja: 6 });
    req.flush({ oferta: { ...OFERTAS[0]!, unidadesPorCaja: 6 }, revisionPrecio: null });
    await p;
    ctrl.match(`${API}/ofertas/comparacion`).forEach((r) => r.flush({ items: COMPARACION }));
    ctrl.match(`${API}/ofertas/1/historial`).forEach((r) => r.flush({ items: [] }));
  });

  it("pausar y reactivar; sobre el tope una publicada no se guarda", async () => {
    const f = await montar();
    const c = f.componentInstance;
    const p1 = c.pausar(OFERTAS[0]!);
    const r1 = ctrl.expectOne(`${API}/ofertas/1`);
    expect(r1.request.body).toEqual({ estado: "pausada" });
    r1.flush({ oferta: { ...OFERTAS[0]!, estado: "pausada" }, revisionPrecio: null });
    await p1;
    f.detectChanges();
    expect(filas(f.nativeElement).find((r) => r.startsWith("Aceite"))).toContain("Pausada");
    expect(f.nativeElement.textContent).toContain("quedó pausada");

    const p2 = c.reactivar(OFERTAS[2]!);
    const r2 = ctrl.expectOne(`${API}/ofertas/30`);
    expect(r2.request.body).toEqual({ estado: "publicada" });
    r2.flush({ error: { code: "PRECIO_SOBRE_TOPE" } }, { status: 409, statusText: "x" });
    await p2;
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain("Ese precio supera el tope de publicación de la ficha.");

    void c.editar(OFERTAS[1]!);
    ctrl.expectOne(`${API}/ofertas/17/historial`).flush({ items: [] });
    // Tope de la leche: $1.547 por unidad. Caja de 12 a $19.999 = $1.667 c/u.
    c.precio.set(19999);
    f.detectChanges();
    expect(c.sobreTope(OFERTAS[1]!)).toBeTrue();
    expect((f.nativeElement.querySelector(".editor button[type=submit]") as HTMLButtonElement).disabled).toBeTrue();
  });

  it("estados y textos del historial", () => {
    expect(estadoVisible({ estado: "publicada", cajasDisponibles: 20 }).texto).toBe("Stock bajo");
    expect(estadoVisible({ estado: "publicada", cajasDisponibles: 21 }).texto).toBe("Publicada");
    expect(estadoVisible({ estado: "borrador", cajasDisponibles: 0 }).texto).toBe("Borrador");
    expect(textoCambio({ id: 1, precioAnterior: null, precioNuevo: 7000, cajasAnteriores: null, cajasNuevas: 30, motivo: null, cambiadoPor: null, cambiadoEn: "" })).toBe("Alta a $7.000, 30 cajas");
  });

  it("como se compara tu precio (KAN-104): posicion, diferencia con el mas bajo y el precio mas bajo", async () => {
    const f = await montar();
    const filasRanking = Array.from((f.nativeElement as HTMLElement).querySelectorAll(".ranking li")).map((li) => li.textContent!.replace(/\s+/g, " ").trim());
    expect(filasRanking).toHaveSize(4);
    expect(filasRanking[0]).toContain("1.º de 2");
    expect(filasRanking[0]).toContain("eres el más bajo");
    expect(filasRanking[1]).toContain("2.º de 2");
    expect(filasRanking[1]).toContain("+$200 por unidad sobre el más bajo");
    expect(filasRanking[1]).toContain("el más bajo publica $6.990 c/u; tu caja a ese precio: $27.960");
    expect(filasRanking[2]).toContain("eres el único que lo publica");
    expect(filasRanking[2]).not.toContain("el más bajo publica");
    expect(filasRanking[1]).not.toContain("Supera al más barato");
    expect(filasRanking[3]).toContain("Supera al más barato por $1.500 por unidad (7,1 %), sobre el umbral de $1.049.");
    expect(filasRanking[3]).toContain("Tu oferta se sigue mostrando");
  });

  it("KAN-213: texto de la alerta de precio; sin alerta no hay texto", () => {
    expect(textoAlertaPrecio({ alerta: null, diferenciaPorUnidad: 200 })).toBeNull();
    expect(textoAlertaPrecio({ diferenciaPorUnidad: 200 })).toBeNull();
    expect(textoAlertaPrecio({ alerta: { umbral: 1000, diferenciaPct: 40.6 }, diferenciaPorUnidad: 1010 })).toContain("$1.010 por unidad (40,6 %), sobre el umbral de $1.000");
  });

  it("textos de posicion", () => {
    expect(textoPosicion({ posicion: 2, total: 5 })).toBe("2.º de 5");
    expect(textoDiferencia({ posicion: 1, total: 3, diferenciaPorUnidad: 0 })).toBe("eres el más bajo");
    expect(textoDiferencia({ posicion: 2, total: 3, diferenciaPorUnidad: 1500 })).toBe("+$1.500 por unidad sobre el más bajo");
    expect(textoDiferencia({ posicion: 3, total: 3, diferenciaPorUnidad: 0 })).toBe("empatas con el más bajo");
  });
});

describe("Mis productos con más de 100 ofertas (KAN-250)", () => {
  let ctrl: HttpTestingController;
  // 150 ofertas: 120 publicadas, 20 pausadas y 10 borradores.
  const MUCHAS = Array.from({ length: 150 }, (_, i) =>
    oferta(1000 + i, `Producto ${String(i + 1).padStart(3, "0")}`, { estado: i < 120 ? "publicada" : i < 140 ? "pausada" : "borrador" })
  );

  async function montar(paginas: (r: HttpTestingController) => Promise<void>) {
    TestBed.configureTestingModule({ imports: [MisProductosComponent], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(MisProductosComponent);
    f.detectChanges();
    await paginas(ctrl);
    await f.whenStable();
    ctrl.expectOne(`${API}/ofertas/comparacion`).flush({ items: [] });
    await new Promise((r) => setTimeout(r));
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  const pagina = async (n: number, items: OfertaProveedor[], total: number) => {
    await new Promise((r) => setTimeout(r));
    ctrl.expectOne(`${API}/ofertas?pagina=${n}&tamano=100`).flush({ items, total });
  };
  const filas = (el: HTMLElement) => el.querySelectorAll("tbody tr:not(.editor)").length;

  afterEach(() => ctrl.verify());

  it("pide la segunda página, muestra las 150 y los contadores cuadran", async () => {
    const f = await montar(async () => {
      await pagina(1, MUCHAS.slice(0, 100), 150);
      await pagina(2, MUCHAS.slice(100), 150);
    });
    const el = f.nativeElement as HTMLElement;
    expect(filas(el)).toBe(150);
    expect(el.querySelector("#titulo-productos small")!.textContent).toContain("120 publicadas · 20 pausadas · 10 borradores");
    expect(el.querySelector(".incompleto")).toBeNull();
    // El filtro por estado recorre las 150, no solo la primera página.
    f.componentInstance.filtro.set("borrador");
    f.detectChanges();
    expect(filas(el)).toBe(10);
  });

  it("si una página llega vacía, se detiene y avisa \"N de M\"", async () => {
    const f = await montar(async () => {
      await pagina(1, MUCHAS.slice(0, 100), 150);
      await pagina(2, [], 150);
    });
    const el = f.nativeElement as HTMLElement;
    expect(filas(el)).toBe(100);
    expect(el.querySelector(".incompleto")!.textContent).toContain("Mostrando 100 de 150 productos");
  });

  it("con 100 o menos no pide más páginas", async () => {
    const f = await montar(async () => pagina(1, MUCHAS.slice(0, 100), 100));
    expect(filas(f.nativeElement)).toBe(100);
  });
});
