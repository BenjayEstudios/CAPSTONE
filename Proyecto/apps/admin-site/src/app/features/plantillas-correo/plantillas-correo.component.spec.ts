import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { environment } from "../../../environments/environment";
import { PlantillaCorreo } from "../../core/models/plantillas-correo.models";
import { MODULOS } from "../../core/navigation/modulos.config";
import { PlantillasCorreoComponent } from "./plantillas-correo.component";
import { PlantillasCorreoService } from "./plantillas-correo.service";
import { SessionState } from "../../core/state/session.state";
import { borradorDe, hayCambios, insertarEnTexto, leerDestinatarios, mensajeErrorPlantillas, paraEnviar } from "./plantillas-correo.util";

const base = environment.apiUrl;

const plantilla = (clave: string, cambios: Partial<PlantillaCorreo> = {}): PlantillaCorreo => ({
  id: null,
  clave,
  nombre: clave === "confirmacion_compra" ? "Confirmación de compra" : "Aviso de venta al proveedor",
  descripcion: "desc",
  asunto: "Confirmacion de compra {{folio}}",
  cuerpoHtml: "<p>Hola {{nombre}}</p>",
  cuerpoTexto: "Hola {{nombre}}",
  activa: true,
  variables: [
    { nombre: "nombre", descripcion: "Nombre", ejemplo: "Camila" },
    { nombre: "folio", descripcion: "Folio", ejemplo: "CM-1" },
    { nombre: "boton_pedido", descripcion: "Bloque: botón", ejemplo: "(botón)", bloque: true }
  ],
  guardada: false,
  modificada: false,
  actualizadoPor: null,
  actualizadoEn: null,
  ...cambios
});

const vista = { asunto: "Confirmacion de compra CM-1", html: "<p>Hola Camila</p>", texto: "Hola Camila", variablesDesconocidas: [] };

describe("plantillas-correo.util", () => {
  it("insertarEnTexto reemplaza la seleccion y deja el cursor despues", () => {
    expect(insertarEnTexto("Hola X!", 5, 6, "{{nombre}}")).toEqual({ texto: "Hola {{nombre}}!", cursor: 15 });
    expect(insertarEnTexto("abc", null, null, "{{x}}")).toEqual({ texto: "abc{{x}}", cursor: 8 });
  });

  it("hayCambios, paraEnviar y mensajes de error", () => {
    const p = plantilla("confirmacion_compra", { cuerpoTexto: null });
    const b = borradorDe(p);
    expect(b.cuerpoTexto).toBe("");
    expect(hayCambios(p, b)).toBeFalse();
    expect(hayCambios(p, { ...b, activa: false })).toBeTrue();
    expect(paraEnviar({ ...b, cuerpoTexto: "  " }).cuerpoTexto).toBeNull();
    expect(mensajeErrorPlantillas({ status: 0 })).toContain("conexión");
    expect(mensajeErrorPlantillas({ status: 502, error: { error: { code: "CORREO_NO_ENVIADO", message: "No se pudo enviar: 535" } } })).toBe("No se pudo enviar: 535");
  });

  it("leerDestinatarios: uno, tres, duplicados, invalido y mas de 5", () => {
    expect(leerDestinatarios(" yo@x.cl ")).toEqual({ correos: ["yo@x.cl"], error: null });
    expect(leerDestinatarios("a@x.cl, b@y.cl,c@z.cl")).toEqual({ correos: ["a@x.cl", "b@y.cl", "c@z.cl"], error: null });
    expect(leerDestinatarios("a@x.cl, A@x.cl; b@y.cl,").correos).toEqual(["a@x.cl", "b@y.cl"]);
    expect(leerDestinatarios("a@x.cl, malo").error).toBe("Correo inválido: malo");
    expect(leerDestinatarios("a@x.cl,b@x.cl,c@x.cl,d@x.cl,e@x.cl,f@x.cl").error).toContain("Máximo 5");
    expect(leerDestinatarios(" , ").error).toContain("al menos un correo");
  });

  it("el modulo esta en el menu con el permiso cambiar_permisos", () => {
    expect(MODULOS.find((m) => m.path === "plantillas-correo")?.permiso).toBe("cambiar_permisos");
  });
});

describe("PlantillasCorreoService", () => {
  let svc: PlantillasCorreoService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(PlantillasCorreoService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it("usa las rutas y metodos del backend", () => {
    const b = { asunto: "a", cuerpoHtml: "<p>b</p>", cuerpoTexto: null, activa: true };
    svc.listar().subscribe();
    expect(http.expectOne(`${base}/plantillas-correo`).request.method).toBe("GET");
    svc.guardar("confirmacion_compra", b).subscribe();
    const put = http.expectOne(`${base}/plantillas-correo/confirmacion_compra`);
    expect(put.request.method).toBe("PUT");
    expect(put.request.body).toEqual(b);
    svc.restaurar("confirmacion_compra").subscribe();
    expect(http.expectOne(`${base}/plantillas-correo/confirmacion_compra/restaurar`).request.method).toBe("POST");
    svc.vistaPrevia("confirmacion_compra", { asunto: "a", cuerpoHtml: "b", cuerpoTexto: null }).subscribe();
    expect(http.expectOne(`${base}/plantillas-correo/confirmacion_compra/vista-previa`).request.body).toEqual({ asunto: "a", cuerpoHtml: "b", cuerpoTexto: null });
    svc.enviarPrueba("confirmacion_compra", ["yo@x.cl", "otro@x.cl"], { asunto: "a", cuerpoHtml: "b", cuerpoTexto: null }).subscribe();
    expect(http.expectOne(`${base}/plantillas-correo/confirmacion_compra/prueba`).request.body).toEqual({
      asunto: "a", cuerpoHtml: "b", cuerpoTexto: null, para: ["yo@x.cl", "otro@x.cl"]
    });
  });
});

describe("PlantillasCorreoComponent", () => {
  let http: HttpTestingController;
  let f: ComponentFixture<PlantillasCorreoComponent>;
  let cmp: PlantillasCorreoComponent;

  function montar(antes?: () => void) {
    TestBed.configureTestingModule({ imports: [PlantillasCorreoComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    antes?.();
    http = TestBed.inject(HttpTestingController);
    f = TestBed.createComponent(PlantillasCorreoComponent);
    cmp = f.componentInstance;
    f.detectChanges();
    http.expectOne(`${base}/plantillas-correo`).flush({
      plantillas: [plantilla("confirmacion_compra"), plantilla("nueva_orden_proveedor", { activa: false, modificada: true, guardada: true, id: 2 })]
    });
    http.expectOne(`${base}/plantillas-correo/confirmacion_compra/vista-previa`).flush(vista);
    f.detectChanges();
  }
  const texto = () => (f.nativeElement as HTMLElement).textContent ?? "";
  afterEach(() => http.verify());

  it("lista los correos con su estado y abre el primero con su vista previa", () => {
    montar();
    const items = f.nativeElement.querySelectorAll(".item");
    expect(items.length).toBe(2);
    expect(items[1].textContent).toContain("Inactiva");
    expect(items[1].textContent).toContain("Editada");
    expect(cmp.seleccion()).toBe("confirmacion_compra");
    expect(texto()).toContain("Confirmacion de compra CM-1");
    expect(f.nativeElement.querySelector("iframe.html-vista").getAttribute("sandbox")).toBe("");
  });

  it("muestra el correo completo en el iframe a ancho de escritorio y cambia a movil", () => {
    montar();
    const iframe = () => f.nativeElement.querySelector("iframe.html-vista") as HTMLIFrameElement;
    expect(iframe().getAttribute("sandbox")).toBe("");
    expect(iframe().style.width).toBe("680px");
    const botones = [...f.nativeElement.querySelectorAll(".anchos button")] as HTMLButtonElement[];
    expect(botones.map((b) => b.textContent?.trim())).toEqual(["Escritorio · 680 px", "Móvil · 375 px"]);
    expect(botones[0]!.getAttribute("aria-checked")).toBe("true");
    botones[1]!.click();
    f.detectChanges();
    expect(cmp.anchoVista()).toBe("movil");
    expect(iframe().style.width).toBe("375px");
    expect(botones[1]!.getAttribute("aria-checked")).toBe("true");
  });

  it("marca las variables de bloque y explica que el diseno se agrega solo", () => {
    montar();
    const chips = [...f.nativeElement.querySelectorAll(".variables li")] as HTMLElement[];
    const bloque = chips.find((li) => li.textContent?.includes("{{boton_pedido}}"))!;
    expect(bloque.querySelector(".badge.bloque")?.textContent).toContain("Bloque");
    expect(bloque.querySelector(".chip")!.classList).toContain("chip-bloque");
    expect(chips.find((li) => li.textContent?.includes("{{nombre}}"))!.querySelector(".badge.bloque")).toBeNull();
    expect(texto()).toContain("los estilos, el encabezado y el pie se agregan solos");
  });

  it("inserta una variable en el campo enfocado, guarda y refresca la vista previa", () => {
    montar();
    const asunto = f.nativeElement.querySelector("#asunto") as HTMLInputElement;
    asunto.dispatchEvent(new Event("focus"));
    asunto.setSelectionRange(0, 0);
    cmp.insertarVariable("nombre");
    expect(cmp.borrador()!.asunto).toBe("{{nombre}}Confirmacion de compra {{folio}}");
    expect(cmp.sucio()).toBeTrue();

    cmp.actualizarVistaPrevia();
    http.expectOne(`${base}/plantillas-correo/confirmacion_compra/vista-previa`).flush({ ...vista, asunto: "CamilaConfirmacion de compra CM-1" });

    cmp.guardar();
    const put = http.expectOne(`${base}/plantillas-correo/confirmacion_compra`);
    expect(put.request.body.asunto).toBe("{{nombre}}Confirmacion de compra {{folio}}");
    put.flush({ cambiado: true, plantilla: plantilla("confirmacion_compra", { asunto: "{{nombre}}Confirmacion de compra {{folio}}", guardada: true, modificada: true, id: 1 }) });
    http.expectOne(`${base}/plantillas-correo/confirmacion_compra/vista-previa`).flush(vista);
    f.detectChanges();
    expect(cmp.sucio()).toBeFalse();
    expect(texto()).toContain("Plantilla guardada");
  });

  it("con cambios sin guardar pide confirmar antes de cambiar de correo", () => {
    montar();
    cmp.cambiarActiva(false);
    cmp.elegir("nueva_orden_proveedor");
    f.detectChanges();
    expect(cmp.seleccion()).toBe("confirmacion_compra");
    expect(texto()).toContain("cambios sin guardar");
    cmp.confirmarCambio();
    http.expectOne(`${base}/plantillas-correo/nueva_orden_proveedor/vista-previa`).flush(vista);
    expect(cmp.seleccion()).toBe("nueva_orden_proveedor");
    expect(cmp.borrador()!.activa).toBeFalse();
  });

  it("envia el correo de prueba con el borrador y muestra el error del SMTP", () => {
    montar();
    cmp.paraPrueba.set("yo@gmail.com");
    cmp.enviarPrueba();
    const req = http.expectOne(`${base}/plantillas-correo/confirmacion_compra/prueba`);
    expect(req.request.body).toEqual({ asunto: "Confirmacion de compra {{folio}}", cuerpoHtml: "<p>Hola {{nombre}}</p>", cuerpoTexto: "Hola {{nombre}}", para: ["yo@gmail.com"] });
    req.flush({ enviado: true, para: "yo@gmail.com", destinatarios: ["yo@gmail.com"], asunto: "[Prueba] Confirmacion de compra CM-1" });
    f.detectChanges();
    expect(texto()).toContain("Correo de prueba enviado a yo@gmail.com");

    cmp.enviarPrueba();
    http
      .expectOne(`${base}/plantillas-correo/confirmacion_compra/prueba`)
      .flush({ error: { code: "CORREO_NO_ENVIADO", message: "No se pudo enviar el correo de prueba: 535 auth" } }, { status: 502, statusText: "Bad Gateway" });
    f.detectChanges();
    expect(texto()).toContain("535 auth");
  });

  it("prueba a varios destinatarios: los manda como lista sin repetidos; un invalido o mas de 5 no llama al backend", () => {
    montar();
    cmp.paraPrueba.set("ana@x.cl, beto@y.cl, ANA@x.cl, caro@z.cl");
    f.detectChanges();
    expect(texto()).toContain("Se enviará a 3 destinatarios");
    cmp.enviarPrueba();
    const req = http.expectOne(`${base}/plantillas-correo/confirmacion_compra/prueba`);
    expect(req.request.body.para).toEqual(["ana@x.cl", "beto@y.cl", "caro@z.cl"]);
    req.flush({
      enviado: true,
      para: "ana@x.cl, beto@y.cl, caro@z.cl",
      destinatarios: ["ana@x.cl", "beto@y.cl", "caro@z.cl"],
      asunto: "[Prueba] Confirmacion de compra CM-1"
    });
    f.detectChanges();
    expect(texto()).toContain("Correo de prueba enviado a ana@x.cl, beto@y.cl, caro@z.cl");

    cmp.paraPrueba.set("ana@x.cl, beto");
    cmp.enviarPrueba();
    f.detectChanges();
    expect(texto()).toContain("Correo inválido: beto");
    cmp.paraPrueba.set("a@x.cl,b@x.cl,c@x.cl,d@x.cl,e@x.cl,f@x.cl");
    cmp.enviarPrueba();
    f.detectChanges();
    expect(texto()).toContain("Máximo 5 correos");
    http.expectNone(`${base}/plantillas-correo/confirmacion_compra/prueba`);
  });

  it("el destinatario de la prueba parte con el correo del admin conectado", () => {
    montar(() =>
      TestBed.inject(SessionState).usuario.set({ id: "1", nombre: "A", email: "admin@cotizapp.test", organizacionId: "o", rol: "admin_general", permisos: {} })
    );
    expect(cmp.paraPrueba()).toBe("admin@cotizapp.test");
  });

  it("restaurar pide confirmacion y recarga el contenido original", () => {
    montar();
    cmp.elegir("nueva_orden_proveedor");
    http.expectOne(`${base}/plantillas-correo/nueva_orden_proveedor/vista-previa`).flush(vista);
    cmp.pedirRestaurar();
    f.detectChanges();
    expect(texto()).toContain("contenido original del sistema");
    cmp.restaurar();
    http.expectOne(`${base}/plantillas-correo/nueva_orden_proveedor/restaurar`).flush({
      cambiado: true,
      plantilla: plantilla("nueva_orden_proveedor", { id: 2, guardada: true, modificada: false, activa: false })
    });
    http.expectOne(`${base}/plantillas-correo/nueva_orden_proveedor/vista-previa`).flush(vista);
    f.detectChanges();
    expect(cmp.actual()!.modificada).toBeFalse();
    expect(texto()).toContain("Se restauró el contenido original");
  });
});
