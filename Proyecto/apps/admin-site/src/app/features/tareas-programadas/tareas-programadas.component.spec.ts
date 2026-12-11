import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { ComponentFixture, TestBed, fakeAsync, tick } from "@angular/core/testing";
import { environment } from "../../../environments/environment";
import { NivelPermiso } from "../../core/models/auth.models";
import { TareaProgramada } from "../../core/models/tareas-programadas.models";
import { SessionState } from "../../core/state/session.state";
import { TareasProgramadasComponent } from "./tareas-programadas.component";

const base = environment.apiUrl;
const LISTA = `${base}/tareas-programadas`;
const esHistorial = (r: { url: string }) => r.url.startsWith(`${base}/tareas-programadas/ejecuciones`);
const esPrevia = (r: { url: string }) => r.url.startsWith(`${base}/tareas-programadas/previsualizar`);

const tarea = (p: Partial<TareaProgramada> = {}): TareaProgramada => ({
  clave: "liquidaciones",
  nombre: "Liquidaciones semanales",
  descripcion: "Genera los cortes de la semana anterior.",
  expresionCron: "0 3 * * 1",
  zonaHoraria: "America/Santiago",
  activa: true,
  enEjecucion: false,
  bloqueadaDesde: null,
  ultimaEjecucion: "2026-12-07T06:00:00Z",
  ultimoResultado: "ok",
  ultimaDuracionMs: 1200,
  ultimoResumen: "2 liquidaciones",
  proximaEjecucion: "2026-12-14T06:00:00Z",
  descripcionHorario: "Cada lunes a las 03:00",
  proximas: ["2026-12-14T06:00:00Z"],
  actualizadoEn: "2026-12-01T00:00:00Z",
  ...p
});

const historialVacio = { items: [], pagina: 1, tamano: 20, total: 0, totalPaginas: 0 };

describe("TareasProgramadasComponent (KAN-235)", () => {
  let http: HttpTestingController;

  function montar(nivel: NivelPermiso, planificadorActivo = true): ComponentFixture<TareasProgramadasComponent> {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionState).iniciar("t", {
      id: "1", nombre: "Admin", email: "admin@cotizapp.test", organizacionId: "1", rol: "admin_general",
      permisos: { gestionar_tareas: nivel }
    });
    const f = TestBed.createComponent(TareasProgramadasComponent);
    http.expectOne(LISTA).flush({ planificadorActivo, items: [tarea(), tarea({ clave: "webhooks", nombre: "Reintento de webhooks", activa: false, proximaEjecucion: null, proximas: [] })] });
    f.detectChanges();
    http.expectOne(esHistorial).flush(historialVacio);
    // Cola de trabajos (KAN-237), debajo del historial.
    http.expectOne(`${base}/cola-trabajos`).flush({ modo: "memoria", conectada: true, colas: [], fallidos: {} });
    http.expectOne((r) => r.url.startsWith(`${base}/cola-trabajos/fallidos`)).flush(historialVacio);
    f.detectChanges();
    return f;
  }

  const texto = (f: ComponentFixture<unknown>) => (f.nativeElement as HTMLElement).textContent ?? "";
  const botones = (f: ComponentFixture<unknown>, etiqueta: string) =>
    Array.from((f.nativeElement as HTMLElement).querySelectorAll("button")).filter((b) => b.textContent?.trim() === etiqueta);

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it("muestra horario, estados y el aviso del planificador apagado", () => {
    const f = montar("total", false);
    const t = texto(f);
    expect(t).toContain("El planificador está apagado en este servidor (SCHEDULER_ENABLED=false)");
    expect(t).toContain("Cada lunes a las 03:00");
    expect(t).toContain("0 3 * * 1");
    expect(t).toContain("Activa");
    expect(t).toContain("Pausada");
    expect(t).toContain("1,2 s");
  });

  it("con permiso parcial es solo lectura", () => {
    const f = montar("parcial");
    expect(texto(f)).toContain("solo lectura");
    expect(botones(f, "Editar horario").length).toBe(0);
    expect(botones(f, "Ejecutar ahora").length).toBe(0);
    expect((f.nativeElement as HTMLElement).querySelector("[role=switch]")).toBeNull();
    expect(texto(f)).not.toContain("SCHEDULER_ENABLED");
  });

  it("el interruptor pausa la tarea con PATCH { activa }", () => {
    const f = montar("total");
    const sw = (f.nativeElement as HTMLElement).querySelector("[role=switch]") as HTMLButtonElement;
    expect(sw.getAttribute("aria-checked")).toBe("true");
    sw.click();
    const req = http.expectOne(`${LISTA}/liquidaciones`);
    expect(req.request.method).toBe("PATCH");
    expect(req.request.body).toEqual({ activa: false });
    req.flush(tarea({ activa: false, proximaEjecucion: null, proximas: [] }));
    f.detectChanges();
    expect(sw.getAttribute("aria-checked")).toBe("false");
  });

  it("ejecutar ahora pide confirmacion, informa el resultado y recarga lista e historial", () => {
    const f = montar("total");
    botones(f, "Ejecutar ahora")[0].click();
    f.detectChanges();
    http.expectNone(`${LISTA}/liquidaciones/ejecutar`);
    expect(texto(f)).toContain("¿Ejecutar «Liquidaciones semanales» ahora");
    botones(f, "Confirmar")[0].click();
    const req = http.expectOne(`${LISTA}/liquidaciones/ejecutar`);
    expect(req.request.method).toBe("POST");
    req.flush({
      estado: "ok",
      ejecucion: {
        id: 9, clave: "liquidaciones", nombreTarea: "Liquidaciones semanales", inicio: "2026-12-10T12:00:00Z",
        fin: "2026-12-10T12:00:01Z", duracionMs: 900, estado: "ok", origen: "manual", resumen: "2 liquidaciones",
        error: null, usuarioId: 1, usuarioNombre: "Admin"
      }
    });
    http.expectOne(LISTA).flush({ planificadorActivo: true, items: [tarea()] });
    http.expectOne(esHistorial).flush(historialVacio);
    f.detectChanges();
    expect(texto(f)).toContain("Terminó OK: 2 liquidaciones");
  });

  it("un 409 avisa que la tarea ya se esta ejecutando", () => {
    const f = montar("total");
    f.componentInstance.confirmarEjecutar(tarea());
    http.expectOne(`${LISTA}/liquidaciones/ejecutar`).flush(
      { error: { code: "TAREA_EN_EJECUCION", message: "x" } }, { status: 409, statusText: "Conflict" }
    );
    http.expectOne(LISTA).flush({ planificadorActivo: true, items: [tarea({ enEjecucion: true })] });
    http.expectOne(esHistorial).flush(historialVacio);
    f.detectChanges();
    expect(texto(f)).toContain("La tarea ya se está ejecutando. Intenta en un momento.");
    expect(texto(f)).toContain("En ejecución");
  });

  it("editar horario: vista previa con debounce, error de expresion y guardado", fakeAsync(() => {
    const f = montar("total");
    const c = f.componentInstance;
    c.abrirEditar(tarea());
    f.detectChanges();
    tick(300);
    http.expectOne(esPrevia).flush({ valida: true, descripcion: "Cada lunes a las 03:00", proximas: ["2026-12-14T06:00:00Z"] });
    f.detectChanges();
    expect(texto(f)).toContain("Vista previa");

    // Escribir rapido solo dispara una consulta, con el ultimo valor.
    c.onExpresion("0 9");
    tick(100);
    c.onExpresion("0 99 * * *");
    tick(300);
    const previa = http.expectOne(esPrevia);
    expect(new URL(previa.request.urlWithParams, "http://x").searchParams.get("expresion")).toBe("0 99 * * *");
    previa.flush({ valida: false, error: "La hora debe estar entre 0 y 23." });
    f.detectChanges();
    expect(texto(f)).toContain("La hora debe estar entre 0 y 23.");
    expect(c.previaInvalida()).toBeTrue();

    c.usarEjemplo("0 5 * * *");
    c.onZona("UTC");
    tick(300);
    http.expectOne(esPrevia).flush({ valida: true, descripcion: "Cada día a las 05:00", proximas: [] });
    f.detectChanges();
    expect(c.previaInvalida()).toBeFalse();

    c.guardarHorario();
    const req = http.expectOne(`${LISTA}/liquidaciones`);
    expect(req.request.method).toBe("PATCH");
    expect(req.request.body).toEqual({ expresionCron: "0 5 * * *", zonaHoraria: "UTC" });
    req.flush(tarea({ expresionCron: "0 5 * * *", zonaHoraria: "UTC", descripcionHorario: "Cada día a las 05:00" }));
    f.detectChanges();
    expect(c.editando()).toBeNull();
    expect(texto(f)).toContain("horario actualizado (Cada día a las 05:00)");
    // Al cerrar se cancela la vista previa pendiente: no sale otra consulta.
    tick(300);
    http.expectNone(esPrevia);
  }));

  it("muestra el error del backend al guardar", fakeAsync(() => {
    const f = montar("total");
    const c = f.componentInstance;
    c.abrirEditar(tarea());
    c.onExpresion("0 4 * * *");
    tick(300);
    http.expectOne(esPrevia).flush({ valida: true, descripcion: "x", proximas: [] });
    c.guardarHorario();
    http.expectOne(`${LISTA}/liquidaciones`).flush(
      { error: { code: "ZONA_HORARIA_INVALIDA", message: "Zona desconocida." } }, { status: 400, statusText: "Bad Request" }
    );
    f.detectChanges();
    expect(c.errorGuardar()).toBe("Zona desconocida.");
    expect(c.editando()).not.toBeNull();
  }));
});
