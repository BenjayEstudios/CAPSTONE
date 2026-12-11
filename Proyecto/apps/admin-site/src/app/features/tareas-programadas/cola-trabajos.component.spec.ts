import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { environment } from "../../../environments/environment";
import { NivelPermiso } from "../../core/models/auth.models";
import { EstadoColaTrabajos, TrabajoFallido } from "../../core/models/cola-trabajos.models";
import { SessionState } from "../../core/state/session.state";
import { ColaTrabajosComponent, describirTrabajo, megas, mensajeErrorCola } from "./cola-trabajos.component";

const base = environment.apiUrl;
const ESTADO = `${base}/cola-trabajos`;
const esFallidos = (r: { url: string }) => r.url.startsWith(`${base}/cola-trabajos/fallidos?`);

const fallido = (p: Partial<TrabajoFallido> = {}): TrabajoFallido => ({
  id: 9,
  cola: "correos",
  nombre: "enviar",
  datos: { correo: { para: "compras@elfogon.test", asunto: "Confirmacion de compra CM-90012" } },
  error: "connect ECONNREFUSED 127.0.0.1:2",
  intentos: 5,
  reintentosManuales: 0,
  estado: "pendiente",
  creadoEn: "2026-12-11T11:46:33Z",
  ultimoFalloEn: "2026-12-11T11:46:33Z",
  actualizadoEn: "2026-12-11T11:46:33Z",
  usuarioId: null,
  usuarioNombre: null,
  ...p
});

const conRedis: EstadoColaTrabajos = {
  modo: "redis",
  conectada: true,
  colas: [{ cola: "correos", esperando: 0, enProceso: 0, reintentando: 2, completados: 4, fallidos: 3 }],
  memoria: { usadaBytes: 2 * 1024 * 1024, maximaBytes: 64 * 1024 * 1024, politica: "noeviction" },
  error: null,
  fallidos: { pendiente: 1 },
  entregasWebhook: { entregada: 7, fallida: 1 }
};

describe("ColaTrabajosComponent (KAN-237)", () => {
  let http: HttpTestingController;

  function montar(nivel: NivelPermiso, estado: EstadoColaTrabajos, items: TrabajoFallido[]): ComponentFixture<ColaTrabajosComponent> {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionState).iniciar("t", {
      id: "1", nombre: "Admin", email: "admin@cotizapp.test", organizacionId: "1", rol: "admin_general",
      permisos: { gestionar_tareas: nivel }
    });
    const f = TestBed.createComponent(ColaTrabajosComponent);
    http.expectOne(ESTADO).flush(estado);
    const req = http.expectOne(esFallidos);
    expect(req.request.url).toContain("estado=pendiente");
    req.flush({ items, total: items.length, pagina: 1, tamano: 20, totalPaginas: 1 });
    f.detectChanges();
    return f;
  }

  const texto = (f: ComponentFixture<unknown>) => (f.nativeElement as HTMLElement).textContent ?? "";
  const boton = (f: ComponentFixture<unknown>, etiqueta: string) =>
    Array.from((f.nativeElement as HTMLElement).querySelectorAll("button")).find((b) => b.textContent?.trim() === etiqueta);

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it("con Redis muestra los conteos, la memoria y los fallidos pendientes", () => {
    const f = montar("total", conRedis, [fallido()]);
    const t = texto(f);
    expect(t).toContain("Reintentando");
    expect(t).toContain("Memoria de Redis: 2 MB de 64 MB");
    expect(t).toContain("Confirmacion de compra CM-90012 → compras@elfogon.test");
    expect(t).toContain("ECONNREFUSED");
    expect(t).toContain("7 entregados y 1 fallidos");
    expect(t).not.toContain("política de expulsión");
  });

  it("avisa si la politica de expulsion de Redis no es noeviction", () => {
    const f = montar("total", { ...conRedis, memoria: { usadaBytes: 1, maximaBytes: null, politica: "volatile-lru" } }, []);
    expect(texto(f)).toContain("«volatile-lru»");
  });

  it("sin Redis avisa que los correos salen directo; Redis caido se muestra como alerta", () => {
    const f = montar("total", { modo: "memoria", conectada: true, colas: [], fallidos: {} }, []);
    expect(texto(f)).toContain("Sin Redis en este entorno");
    expect(texto(f)).toContain("No hay trabajos fallidos");
    http.verify();
    TestBed.resetTestingModule();
    const g = montar("total", { ...conRedis, conectada: false, colas: [], error: "Redis no responde (estado reconnecting)" }, []);
    expect(texto(g)).toContain("Redis no responde");
  });

  it("Reintentar llama al endpoint, avisa y recarga", () => {
    const f = montar("total", conRedis, [fallido()]);
    boton(f, "Reintentar")!.click();
    http.expectOne(`${base}/cola-trabajos/fallidos/9/reintentar`).flush(fallido({ estado: "reencolado", reintentosManuales: 1 }));
    http.expectOne(ESTADO).flush(conRedis);
    http.expectOne(esFallidos).flush({ items: [], total: 0, pagina: 1, tamano: 20, totalPaginas: 1 });
    f.detectChanges();
    expect(texto(f)).toContain("Trabajo enviado de nuevo a la cola.");
  });

  it("un error del reintento (Redis caido) se muestra", () => {
    const f = montar("total", conRedis, [fallido()]);
    boton(f, "Reintentar")!.click();
    http.expectOne(`${base}/cola-trabajos/fallidos/9/reintentar`).flush({ error: { code: "COLA_NO_DISPONIBLE", message: "No se pudo encolar" } }, { status: 503, statusText: "x" });
    f.detectChanges();
    expect(texto(f)).toContain("No se pudo encolar");
  });

  it("con permiso parcial no hay botones de accion", () => {
    const f = montar("parcial", conRedis, [fallido()]);
    expect(boton(f, "Reintentar")).toBeUndefined();
    expect(boton(f, "Descartar")).toBeUndefined();
  });
});

// Sin TestBed: separado para que el afterEach de arriba (http.verify) no corra
// sin un HttpTestingController (el orden de los tests es aleatorio).
describe("utilidades de la cola de trabajos (KAN-237)", () => {
  it("megas, describirTrabajo y mensajes de error", () => {
    expect(megas(null)).toBe("sin tope");
    expect(describirTrabajo({ cola: "otra", nombre: "x", datos: {} })).toBe("otra:x");
    expect(mensajeErrorCola({ status: 403 })).toBe("No tienes permiso para esta acción.");
    expect(mensajeErrorCola({ status: 503 })).toContain("Redis no responde");
  });
});
