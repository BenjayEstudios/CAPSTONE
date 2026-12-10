import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "../../../environments/environment";
import { EntregaWebhook, TokenApi } from "../../core/proveedor/integraciones.service";
import { IntegracionesProveedorComponent, textoEntrega } from "./integraciones.component";
import { PESTANAS_PROVEEDOR } from "./panel-proveedor.component";

const API = environment.apiUrl;
const TOKENS: TokenApi[] = [
  { id: 1, nombre: "ERP bodega", prefijo: "ctz_Ab12Cd34", creadoEn: "2026-12-01T12:00:00Z", creadoPor: "Ventas Los Andes", ultimoUsoEn: "2026-12-09T15:30:00Z", revocadoEn: null, estado: "activo" },
  { id: 2, nombre: "Planilla vieja", prefijo: "ctz_Zz99Yy88", creadoEn: "2026-11-01T12:00:00Z", creadoPor: null, ultimoUsoEn: null, revocadoEn: "2026-11-20T12:00:00Z", estado: "revocado" }
];
const WEBHOOK = { url: "https://erp.example.cl/hook", secreto: "whsec_secreto_de_prueba", activo: true, actualizadoEn: "2026-12-01T12:00:00Z" };
const ENTREGAS: EntregaWebhook[] = [
  { id: 9, evento: "venta.pagada", ordenId: 12, estado: "pendiente", intentos: 2, proximoIntentoEn: "2026-12-10T13:04:00Z", ultimoCodigoHttp: 503, ultimoError: "Respuesta HTTP 503", entregadaEn: null, creadaEn: "2026-12-10T13:00:00Z" },
  { id: 8, evento: "prueba", ordenId: null, estado: "entregada", intentos: 1, proximoIntentoEn: null, ultimoCodigoHttp: 200, ultimoError: null, entregadaEn: "2026-12-10T12:00:00Z", creadaEn: "2026-12-10T12:00:00Z" }
];

describe("Integraciones del proveedor (KAN-228)", () => {
  let ctrl: HttpTestingController;

  async function montar(webhook: typeof WEBHOOK | null = WEBHOOK) {
    TestBed.configureTestingModule({
      imports: [IntegracionesProveedorComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(IntegracionesProveedorComponent);
    f.detectChanges();
    ctrl.expectOne(`${API}/proveedor/integracion/tokens`).flush({ items: TOKENS });
    ctrl.expectOne(`${API}/proveedor/integracion/webhook`).flush({ webhook });
    ctrl.expectOne(`${API}/proveedor/integracion/webhook/entregas`).flush({ items: ENTREGAS });
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  const texto = (el: Element | null) => el!.textContent!.replace(/\s+/g, " ").trim();
  const flushTodo = async () => {
    for (let i = 0; i < 4; i++) await Promise.resolve();
  };

  it("la pestaña Integraciones esta en el panel", () => {
    expect(PESTANAS_PROVEEDOR.map((p) => p.ruta)).toContain("/proveedor/integraciones");
  });

  it("lista los tokens sin el secreto, con su prefijo, uso y estado; el webhook y las entregas", async () => {
    const el = (await montar()).nativeElement as HTMLElement;
    const filas = Array.from(el.querySelectorAll(".tokens tbody tr"));
    expect(filas.length).toBe(2);
    expect(texto(filas[0]!)).toContain("ERP bodega");
    expect(texto(filas[0]!)).toContain("ctz_Ab12Cd34…");
    expect(texto(filas[0]!)).toContain("Activo");
    expect(texto(filas[0]!)).toContain("por Ventas Los Andes");
    expect(texto(filas[1]!)).toContain("Nunca");
    expect(texto(filas[1]!)).toContain("Revocado");
    expect(filas[1]!.querySelector("button")).toBeNull(); // un revocado no se revoca de nuevo
    // El secreto parte oculto.
    expect(texto(el.querySelector("[data-test=secreto]"))).not.toContain("whsec_secreto_de_prueba");
    const entregas = Array.from(el.querySelectorAll(".entregas tbody tr"));
    expect(texto(entregas[0]!)).toContain("Reintentando");
    expect(texto(entregas[0]!)).toContain("HTTP 503");
    expect(texto(entregas[0]!)).toContain("Próximo intento");
    expect(texto(entregas[1]!)).toContain("Entregada");
  });

  it("crear muestra el token completo una sola vez, con copiar y advertencia", async () => {
    const f = await montar();
    const c = f.componentInstance;
    const portapapeles = spyOn(navigator.clipboard, "writeText").and.resolveTo();
    c.nombreToken = "ERP nuevo";
    const p = c.crearToken();
    const req = ctrl.expectOne(`${API}/proveedor/integracion/tokens`);
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({ nombre: "ERP nuevo" });
    const token = "ctz_" + "x".repeat(43);
    req.flush({ ...TOKENS[0], id: 3, nombre: "ERP nuevo", prefijo: token.slice(0, 12), token });
    await flushTodo();
    ctrl.expectOne(`${API}/proveedor/integracion/tokens`).flush({ items: TOKENS });
    await p;
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(texto(el.querySelector("[data-test=token-completo]"))).toBe(token);
    expect(texto(el.querySelector(".token-nuevo"))).toContain("no lo volveremos a mostrar");
    await c.copiar(token, "token");
    expect(portapapeles).toHaveBeenCalledWith(token);
    c.cerrarTokenNuevo();
    f.detectChanges();
    expect(el.querySelector("[data-test=token-completo]")).toBeNull();
    expect(el.textContent).not.toContain(token);
  });

  it("sin nombre no crea; el limite de tokens se explica", async () => {
    const f = await montar();
    const c = f.componentInstance;
    await c.crearToken();
    expect(c.errorTokens()).toContain("Ponle un nombre");
    c.nombreToken = "otro";
    const p = c.crearToken();
    ctrl.expectOne(`${API}/proveedor/integracion/tokens`).flush({ error: { code: "LIMITE_TOKENS" } }, { status: 409, statusText: "x" });
    await p;
    expect(c.errorTokens()).toContain("máximo de 10 tokens");
  });

  it("revocar pide confirmacion y recarga", async () => {
    const f = await montar();
    const c = f.componentInstance;
    await c.revocar(TOKENS[0]!);
    ctrl.expectNone(`${API}/proveedor/integracion/tokens/1`);
    expect(c.porRevocar()).toBe(1);
    const p = c.revocar(TOKENS[0]!);
    const req = ctrl.expectOne(`${API}/proveedor/integracion/tokens/1`);
    expect(req.request.method).toBe("DELETE");
    req.flush(null, { status: 204, statusText: "No Content" });
    await flushTodo();
    ctrl.expectOne(`${API}/proveedor/integracion/tokens`).flush({ items: [{ ...TOKENS[0]!, estado: "revocado" }] });
    await p;
    expect(c.avisoTokens()).toContain('Revocamos "ERP bodega"');
    expect(c.porRevocar()).toBeNull();
  });

  it("configura el webhook y muestra el error de https del backend", async () => {
    const f = await montar(null);
    const c = f.componentInstance;
    c.urlWebhook = "no es url";
    await c.guardarWebhook();
    expect(c.errorWebhook()).toContain("https://");
    c.urlWebhook = "http://erp.example.cl/hook";
    let p = c.guardarWebhook();
    ctrl.expectOne(`${API}/proveedor/integracion/webhook`).flush({ error: { code: "WEBHOOK_SOLO_HTTPS" } }, { status: 400, statusText: "x" });
    await p;
    expect(c.errorWebhook()).toContain("debe empezar con https://");
    c.urlWebhook = WEBHOOK.url;
    p = c.guardarWebhook();
    const req = ctrl.expectOne(`${API}/proveedor/integracion/webhook`);
    expect(req.request.method).toBe("PUT");
    expect(req.request.body).toEqual({ url: WEBHOOK.url, activo: true });
    req.flush({ webhook: WEBHOOK });
    await p;
    expect(c.webhook()).toEqual(WEBHOOK);
    expect(c.avisoWebhook()).toContain("Copia el secreto");
  });

  it("regenerar el secreto pide confirmacion; el evento de prueba muestra el resultado y recarga las entregas", async () => {
    const f = await montar();
    const c = f.componentInstance;
    await c.regenerar();
    ctrl.expectNone(`${API}/proveedor/integracion/webhook/secreto`);
    const r = c.regenerar();
    ctrl.expectOne(`${API}/proveedor/integracion/webhook/secreto`).flush({ webhook: { ...WEBHOOK, secreto: "whsec_nuevo" } });
    await r;
    f.detectChanges();
    expect(texto(f.nativeElement.querySelector("[data-test=secreto]"))).toBe("whsec_nuevo");

    const p = c.enviarPrueba();
    ctrl.expectOne(`${API}/proveedor/integracion/webhook/prueba`).flush({ entrega: { ...ENTREGAS[1]!, id: 10 } });
    await flushTodo();
    ctrl.expectOne(`${API}/proveedor/integracion/webhook/entregas`).flush({ items: ENTREGAS });
    await p;
    expect(c.avisoWebhook()).toContain("recibió el evento de prueba (HTTP 200)");

    const q = c.enviarPrueba();
    ctrl.expectOne(`${API}/proveedor/integracion/webhook/prueba`).flush({ entrega: { ...ENTREGAS[1]!, estado: "fallida", ultimoCodigoHttp: null, ultimoError: "Sin respuesta en 10000 ms" } });
    await flushTodo();
    ctrl.expectOne(`${API}/proveedor/integracion/webhook/entregas`).flush({ items: ENTREGAS });
    await q;
    expect(c.errorWebhook()).toContain("Sin respuesta en 10000 ms");
  });

  it("textos de las entregas", () => {
    expect(textoEntrega({ estado: "pendiente", intentos: 0 }).texto).toBe("En cola");
    expect(textoEntrega({ estado: "fallida", intentos: 10 })).toEqual({ texto: "Falló", tono: "alerta" });
  });
});
