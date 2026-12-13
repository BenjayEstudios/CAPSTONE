import { HttpErrorResponse, provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { FilaListaExtraida, ResultadoImportacionIA } from "../../core/proveedor/ofertas-proveedor.service";
import {
  CargarListaIAComponent,
  datosExtraidos,
  detalleFilaIA,
  MENSAJE_IA_NO_CONFIGURADA,
  mensajeErrorIA,
  textoExtraido
} from "./cargar-lista-ia.component";
import { MisProductosComponent } from "./productos.component";

const API = environment.apiUrl;

const ext = (f: Partial<FilaListaExtraida> & Pick<FilaListaExtraida, "nombre" | "precioCaja">): FilaListaExtraida => ({
  marca: null, formato: null, unidadesPorCaja: null, cajasDisponibles: null, sku: null, ean: null, confianza: "alta", nota: null, ...f
});
const prod = (id: number, nombre: string, sku: string) => ({ id, nombre, sku, ean: null, marca: null, formato: null });

const SIMULACION: ResultadoImportacionIA = {
  simulacion: true,
  totalFilas: 4,
  modelo: "claude-opus-5-5",
  resumen: { creadas: 2, actualizadas: 1, sinCambios: 0, errores: 0, noEncontradas: 1 },
  filas: [
    {
      fila: 1, sku: "ACE-0001", ean: null, producto: "Aceite vegetal maravilla", accion: "actualizar", ofertaId: 5, estado: "publicada",
      cambios: ["precio $49.960 -> $48.960"], extraida: ext({ nombre: "Aceite vegetal maravilla", marca: "Belmont", formato: "Bidón 5 L", precioCaja: 48960, unidadesPorCaja: 4, cajasDisponibles: 35 }),
      productoAsociado: prod(1, "Aceite vegetal maravilla", "ACE-0001"), asociacion: { via: "nombre", confianza: "alta" }, confianza: "alta"
    },
    {
      fila: 2, sku: "ABA-1001", ean: null, producto: "Spaghetti N°5", accion: "crear", estado: "publicada", cambios: ["precio $33.960"],
      extraida: ext({ nombre: "Spaghetti N 5", precioCaja: 33960, ean: "7800041000082", confianza: "media", nota: "precio por unidad convertido a caja" }),
      productoAsociado: prod(1008, "Spaghetti N°5", "ABA-1001"), asociacion: { via: "ean", confianza: "alta" }, confianza: "media"
    },
    {
      fila: 3, sku: "ABA-1004", ean: null, producto: "Mayonesa", accion: "crear", estado: "publicada", cambios: ["precio $57.960"],
      extraida: ext({ nombre: "Mayo", precioCaja: 57960 }), productoAsociado: prod(1011, "Mayonesa", "ABA-1004"), asociacion: { via: "nombre", confianza: "baja" }, confianza: "baja"
    },
    {
      fila: 4, sku: null, ean: null, accion: "no_encontrado", error: { codigo: "PRODUCTO_NO_ENCONTRADO", mensaje: "No se encontro un producto parecido en el catalogo de Cotizapp" },
      extraida: ext({ nombre: "Salsa de soya", marca: "Kikkoman", precioCaja: 39900 }), productoAsociado: null, asociacion: null, confianza: null
    }
  ]
};

const texto = (el: Element | null) => el?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const entrada = (archivo: File) => ({ files: [archivo], value: "" }) as unknown as HTMLInputElement;

describe("Cargar lista de precios con IA (KAN-236)", () => {
  let ctrl: HttpTestingController;

  function montar() {
    TestBed.configureTestingModule({ imports: [CargarListaIAComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(CargarListaIAComponent);
    f.detectChanges();
    return f;
  }
  const boton = (el: HTMLElement, rotulo: string) =>
    Array.from(el.querySelectorAll("button")).find((b) => texto(b).startsWith(rotulo)) as HTMLButtonElement | undefined;

  afterEach(() => ctrl.verify());

  async function simular(f: ReturnType<typeof montar>) {
    const el = f.nativeElement as HTMLElement;
    f.componentInstance.onArchivo(entrada(new File(["\x89PNG"], "lista.png")));
    f.detectChanges();
    boton(el, "Leer y simular")!.click();
    const req = ctrl.expectOne(`${API}/ofertas/importar-ia?simular=true`);
    expect(req.request.method).toBe("POST");
    expect((req.request.body as FormData).get("archivo")).toBeInstanceOf(File);
    req.flush(SIMULACION);
    await f.whenStable();
    f.detectChanges();
    return el;
  }

  it("sube una foto, simula y muestra fila a fila lo extraido, el producto, la confianza con color y la accion", async () => {
    const f = montar();
    expect(boton(f.nativeElement, "Leer y simular")!.disabled).toBeTrue();
    const el = await simular(f);

    expect(texto(el.querySelector(".resultado > .nota"))).toBe("Simulación: todavía no se guardó nada.");
    expect(Array.from(el.querySelectorAll(".resumen li")).map(texto)).toEqual(["2 por crear", "1 por actualizar", "0 sin cambios", "0 con error", "1 no encontradas"]);
    const filas = Array.from(el.querySelectorAll("tbody tr"));
    expect(filas.length).toBe(4);
    // Cada parte de la celda en su propio elemento (texto en lineas separadas por <br>).
    const celdas = (i: number) =>
      Array.from(filas[i]!.querySelectorAll("td")).map((td) => (td.children.length ? Array.from(td.children).map(texto).filter(Boolean).join(" / ") : texto(td)));
    expect(celdas(0).slice(1)).toEqual([
      "1",
      "Aceite vegetal maravilla · Belmont · Bidón 5 L / $48.960 la caja · 4 un. · 35 cajas",
      "Aceite vegetal maravilla / SKU ACE-0001 / Confianza alta",
      "Se actualiza",
      "precio $49.960 → $48.960"
    ]);
    expect(filas[1]!.querySelector(".confianza")!.getAttribute("data-confianza")).toBe("media");
    expect(filas[2]!.querySelector(".confianza")!.getAttribute("data-confianza")).toBe("baja");
    expect(celdas(3).slice(2)).toEqual(["Salsa de soya · Kikkoman / $39.900 la caja", "Sin producto parecido", "No encontrado", "No se encontro un producto parecido en el catalogo de Cotizapp"]);
    // Casillas: solo en filas aplicables; la de confianza baja empieza desmarcada; la no encontrada no tiene.
    const casillas = filas.map((tr) => tr.querySelector<HTMLInputElement>("input[type=checkbox]"));
    expect(casillas.map((c) => c?.checked ?? null)).toEqual([true, true, false, null]);
    expect(texto(boton(el, "Aplicar")!)).toBe("Aplicar 2 filas");
  });

  it("desmarcar filas y aplicar: reenvia solo las marcadas, sin volver a leer el archivo", async () => {
    const f = montar();
    const el = await simular(f);
    const aplicado = jasmine.createSpy("aplicado");
    f.componentInstance.aplicado.subscribe(aplicado);
    // Desmarca el spaghetti y marca la mayonesa (confianza baja, revisada).
    el.querySelectorAll<HTMLInputElement>("tbody input[type=checkbox]")[1]!.click();
    el.querySelectorAll<HTMLInputElement>("tbody input[type=checkbox]")[2]!.click();
    f.detectChanges();
    expect(texto(boton(el, "Aplicar")!)).toBe("Aplicar 2 filas");
    boton(el, "Aplicar")!.click();

    const req = ctrl.expectOne(`${API}/ofertas/importar-ia?simular=false`);
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({
      filas: [
        { fila: 1, productoId: 1, extraida: SIMULACION.filas[0]!.extraida, confianza: "alta" },
        { fila: 3, productoId: 1011, extraida: SIMULACION.filas[2]!.extraida, confianza: "baja" }
      ]
    });
    const aplicada: ResultadoImportacionIA = {
      simulacion: false, totalFilas: 2, modelo: null, resumen: { creadas: 1, actualizadas: 1, sinCambios: 0, errores: 0, noEncontradas: 0 },
      filas: [SIMULACION.filas[0]!, { ...SIMULACION.filas[2]!, ofertaId: 90 }]
    };
    req.flush(aplicada);
    await f.whenStable();
    f.detectChanges();
    expect(aplicado).toHaveBeenCalledWith(aplicada);
    expect(texto(el.querySelector(".mensaje.ok"))).toBe("Lista aplicada: 1 ofertas creadas y 1 actualizadas.");
    expect(el.querySelector("tbody input[type=checkbox]")).toBeNull();
  });

  it("pegar texto envia JSON { texto }", async () => {
    const f = montar();
    const el = f.nativeElement as HTMLElement;
    boton(el, "Pegar texto")!.click();
    f.detectChanges();
    const area = el.querySelector("textarea")!;
    area.value = "Leche entera | Colun | Caja 1 L | $12.960";
    area.dispatchEvent(new Event("input"));
    f.detectChanges();
    boton(el, "Leer y simular")!.click();
    const req = ctrl.expectOne(`${API}/ofertas/importar-ia?simular=true`);
    expect(req.request.body).toEqual({ texto: "Leche entera | Colun | Caja 1 L | $12.960" });
    req.flush(SIMULACION);
    await f.whenStable();
  });

  it("si el backend responde IA_NO_CONFIGURADA lo dice tal cual", async () => {
    const f = montar();
    const el = f.nativeElement as HTMLElement;
    f.componentInstance.onArchivo(entrada(new File(["%PDF"], "lista.pdf")));
    f.detectChanges();
    boton(el, "Leer y simular")!.click();
    ctrl.expectOne(`${API}/ofertas/importar-ia?simular=true`).flush(
      { error: { code: "IA_NO_CONFIGURADA", message: "La carga con IA no esta configurada en este entorno" } },
      { status: 503, statusText: "Service Unavailable" }
    );
    await f.whenStable();
    f.detectChanges();
    expect(texto(el.querySelector(".mensaje.error"))).toBe("La carga con IA no está configurada en este entorno");
  });

  it("valida el archivo antes de subirlo", () => {
    const f = montar();
    f.componentInstance.onArchivo(entrada(new File(["x"], "lista.docx")));
    expect(f.componentInstance.archivo()).toBeNull();
    expect(f.componentInstance.error()).toContain("JPG o PNG");
    f.componentInstance.onArchivo(entrada(new File([new Uint8Array(5 * 1024 * 1024 + 1)], "grande.jpg")));
    expect(f.componentInstance.error()).toContain("5 MB");
  });
});

// Funciones puras: no montan el componente, por eso van fuera del describe cuyo afterEach verifica el HttpTestingController.
describe("Cargar lista de precios con IA: textos (KAN-236)", () => {
  it("textos y mensajes", () => {
    const fila = SIMULACION.filas[1]!;
    expect(textoExtraido(fila)).toBe("Spaghetti N 5");
    expect(datosExtraidos(fila)).toBe("$33.960 la caja");
    expect(detalleFilaIA(fila)).toBe("precio $33.960 · IA: precio por unidad convertido a caja");
    expect(mensajeErrorIA(new HttpErrorResponse({ status: 503, error: { error: { code: "IA_NO_CONFIGURADA" } } }))).toBe(MENSAJE_IA_NO_CONFIGURADA);
    expect(mensajeErrorIA(new HttpErrorResponse({ status: 429, error: { error: { code: "RATE_LIMIT" } } }))).toContain("límite");
    expect(mensajeErrorIA(new HttpErrorResponse({ status: 502, error: { error: { code: "IA_NO_DISPONIBLE", message: "El servicio de IA tardo demasiado." } } }))).toBe(
      "El servicio de IA tardo demasiado."
    );
  });
});

describe("Mis productos: Cargar lista con IA (KAN-236)", () => {
  it("el boton esta junto a Importar desde Excel, abre el panel y al aplicar recarga la lista", async () => {
    TestBed.configureTestingModule({ imports: [MisProductosComponent], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(MisProductosComponent);
    f.detectChanges();
    ctrl.expectOne(`${API}/ofertas?pagina=1&tamano=100`).flush({ items: [], total: 0 });
    await f.whenStable();
    ctrl.expectOne(`${API}/ofertas/comparacion`).flush({ items: [] });
    await new Promise((r) => setTimeout(r));
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const botones = Array.from(el.querySelectorAll(".derecha button")).map(texto);
    expect(botones).toEqual(["Importar desde Excel", "Cargar lista con IA"]);

    const abrir = Array.from(el.querySelectorAll("button")).find((b) => texto(b) === "Cargar lista con IA")!;
    abrir.click();
    f.detectChanges();
    expect(abrir.getAttribute("aria-expanded")).toBe("true");
    expect(el.querySelector("app-cargar-lista-ia")).not.toBeNull();
    expect(el.querySelector("app-importar-ofertas")).toBeNull();

    const hijo = f.debugElement.query((d) => d.componentInstance instanceof CargarListaIAComponent).componentInstance as CargarListaIAComponent;
    hijo.aplicado.emit({ ...SIMULACION, simulacion: false });
    ctrl.expectOne(`${API}/ofertas?pagina=1&tamano=100`).flush({ items: [], total: 0 });
    await f.whenStable();
    ctrl.expectOne(`${API}/ofertas/comparacion`).flush({ items: [] });
    ctrl.verify();
  });
});
