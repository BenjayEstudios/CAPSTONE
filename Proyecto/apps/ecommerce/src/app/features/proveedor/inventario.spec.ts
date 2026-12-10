import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { MovimientoInventario, StockInventario } from "../../core/proveedor/inventario.service";
import { cantidadConSigno, estadoCupo, InventarioProveedorComponent } from "./inventario.component";

const API = environment.apiUrl;
const ACEITE: StockInventario = {
  producto: { id: 1, sku: "ACE-1", ean: "7801234000017", nombre: "Aceite vegetal maravilla", marca: null, formato: "Bidón 5 L", unidad: "L", estado: "publicado" },
  cajas: 12, reservadas: 2, cupoLibre: 10, actualizadoEn: "2026-12-10T12:00:00Z",
  oferta: { id: 1, estado: "publicada", cajasDisponibles: 40, unidadesPorCaja: 4 }, diferencia: 30
};
const MOV: MovimientoInventario = {
  id: 5, productoId: 1, producto: "Aceite vegetal maravilla", tipo: "venta_cotizapp", cantidad: -1, cajasResultantes: 12, nota: "1 caja vendida por Cotizapp",
  ordenId: 11, usuario: null, creadoEn: "2026-12-10T12:00:00Z"
};

describe("Inventario del proveedor (KAN-230)", () => {
  let ctrl: HttpTestingController;
  let f: ComponentFixture<InventarioProveedorComponent>;
  let el: HTMLElement;
  const texto = (e: Element) => e.textContent!.replace(/\s+/g, " ").trim();
  const estable = async () => {
    await f.whenStable();
    f.detectChanges();
  };

  async function montar(stock: StockInventario[] = [ACEITE], movimientos: MovimientoInventario[] = [MOV]) {
    TestBed.configureTestingModule({ imports: [InventarioProveedorComponent], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    f = TestBed.createComponent(InventarioProveedorComponent);
    el = f.nativeElement as HTMLElement;
    document.body.appendChild(el);
    f.detectChanges();
    ctrl.expectOne(`${API}/inventario`).flush({ items: stock });
    ctrl.expectOne(`${API}/inventario/movimientos?limite=30`).flush({ items: movimientos });
    await estable();
  }

  async function escanear(codigo: string) {
    const campo = el.querySelector("#campo-codigo") as HTMLInputElement;
    campo.value = codigo;
    campo.dispatchEvent(new Event("input"));
    (el.querySelector("form.lector") as HTMLFormElement).dispatchEvent(new Event("submit"));
    f.detectChanges();
  }

  afterEach(() => {
    el?.remove();
    ctrl.verify();
  });

  it("marca el plan, deja el campo de escaneo enfocado y muestra stock, cupo e historial", async () => {
    await montar();
    expect(texto(el.querySelector("h2")!)).toContain("Plan Empresa · vista previa");
    expect(document.activeElement?.id).toBe("campo-codigo");
    const fila = texto(el.querySelector(".tabla.stock tbody tr")!);
    expect(fila).toContain("Aceite vegetal maravilla");
    expect(fila).toContain("EAN 7801234000017");
    expect(fila).toContain("Cupo 30 sobre el stock");
    const mov = texto(el.querySelector(".tabla.historial tbody tr")!);
    expect(mov).toContain("Venta Cotizapp");
    expect(mov).toContain("−1");
    expect(mov).toContain("Cotizapp · 1 caja vendida por Cotizapp");
  });

  it("al leer un codigo muestra el producto, registra con la cantidad elegida y vuelve a enfocar el lector", async () => {
    await montar();
    await escanear("7801234000017");
    ctrl.expectOne(`${API}/inventario/codigo/7801234000017`).flush(ACEITE);
    await estable();
    expect(texto(el.querySelector("#producto-leido")!)).toBe("Aceite vegetal maravilla");
    // Escanear el mismo producto otra vez suma una caja; el atajo fija la cantidad.
    await escanear("7801234000017");
    expect(f.componentInstance.cantidad()).toBe(2);
    (Array.from(el.querySelectorAll(".fila-cantidad .chip")).find((b) => texto(b) === "5") as HTMLButtonElement).click();
    (Array.from(el.querySelectorAll(".tipos .chip")).find((b) => texto(b) === "Venta en local") as HTMLButtonElement).click();
    f.detectChanges();
    expect(texto(el.querySelector(".resultado")!)).toContain("Quedarán 7 cajas");
    (el.querySelector("form.movimiento") as HTMLFormElement).dispatchEvent(new Event("submit"));
    const req = ctrl.expectOne(`${API}/inventario/movimientos`);
    expect(req.request.body).toEqual({ productoId: 1, tipo: "venta_local", cantidad: 5 });
    req.flush({
      movimiento: { ...MOV, id: 6, tipo: "venta_local", cantidad: -5, cajasResultantes: 7, nota: null, ordenId: null, usuario: "Ventas" },
      stock: { ...ACEITE, cajas: 7, cupoLibre: 5, diferencia: 35 }
    });
    await estable();
    expect(texto(el.querySelector(".mensaje.ok")!)).toContain("quedan 7");
    expect(el.querySelector("form.movimiento")).toBeNull();
    expect(texto(el.querySelector(".tabla.stock tbody tr")!)).toContain("Cupo 35 sobre el stock");
    expect(el.querySelectorAll(".tabla.historial tbody tr").length).toBe(2);
    expect(document.activeElement?.id).toBe("campo-codigo");
  });

  it("no deja registrar una venta mayor al stock", async () => {
    await montar();
    f.componentInstance.seleccionar(ACEITE);
    f.componentInstance.elegirTipo("venta_local");
    f.componentInstance.fijarCantidad(13);
    f.detectChanges();
    expect(f.componentInstance.puedeRegistrar()).toBeFalse();
    expect(texto(el.querySelector(".resultado")!)).toContain("No tienes tantas cajas");
  });

  it("codigo que no esta en el catalogo: mensaje util", async () => {
    await montar();
    await escanear("7800000000000");
    ctrl.expectOne(`${API}/inventario/codigo/7800000000000`).flush(
      { error: { code: "CODIGO_NO_ENCONTRADO", message: "x" } },
      { status: 404, statusText: "Not Found" }
    );
    await estable();
    const msg = texto(el.querySelector(".no-encontrado")!);
    expect(msg).toContain("El código 7800000000000 no está en el catálogo maestro de Cotizapp");
    expect(msg).toContain("pide al equipo de Cotizapp");
  });

  it("igualar cupo propone el stock libre y actualiza la fila", async () => {
    await montar();
    (Array.from(el.querySelectorAll(".tabla.stock button")).find((b) => texto(b) === "Igualar cupo") as HTMLButtonElement).click();
    f.detectChanges();
    expect((el.querySelector("#cupo-1") as HTMLInputElement).value).toBe("10");
    (el.querySelector(".editor-cupo") as HTMLFormElement).dispatchEvent(new Event("submit"));
    const req = ctrl.expectOne(`${API}/inventario/productos/1/igualar-cupo`);
    expect(req.request.body).toEqual({});
    req.flush({ oferta: {}, stock: { ...ACEITE, oferta: { ...ACEITE.oferta!, cajasDisponibles: 10 }, diferencia: 0 } });
    await estable();
    expect(texto(el.querySelector(".tabla.stock tbody tr")!)).toContain("Igualado");
    expect(texto(el.querySelector(".mensaje.ok")!)).toContain("10 cajas");
  });

});

describe("Inventario: textos (KAN-230)", () => {
  it("textos de cantidad y de comparacion del cupo", () => {
    expect(cantidadConSigno(5)).toBe("+5");
    expect(cantidadConSigno(-3)).toBe("−3");
    expect(cantidadConSigno(0)).toBe("0");
    expect(estadoCupo({ ...ACEITE, oferta: null, diferencia: null }).texto).toBe("Sin oferta");
    expect(estadoCupo({ ...ACEITE, oferta: { ...ACEITE.oferta!, cajasDisponibles: null }, diferencia: null }).tono).toBe("aviso");
    expect(estadoCupo({ ...ACEITE, diferencia: -4 })).toEqual({ texto: "Cupo 4 bajo el stock", tono: "neutro" });
  });
});
