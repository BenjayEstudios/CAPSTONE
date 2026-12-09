import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { UsuarioSesion } from "../../core/models/auth.models";
import { DashboardCatalogo } from "../../core/models/dashboard.models";
import { SessionState } from "../../core/state/session.state";
import { DashboardCatalogoComponent } from "./dashboard-catalogo.component";
import { DashboardComponent } from "./dashboard.component";
import { vistaDashboard } from "./dashboard.util";

const base = environment.apiUrl;
const datos: DashboardCatalogo = {
  mes: "2026-10",
  saludCatalogo: { sinImagen: 2, sinOfertas: 1, duplicadas: 0, detalle: [{ productoId: 7, producto: "Levadura seca", problema: "sin_imagen" }] },
  busquedas: { total: 40, sinResultados: 4, tasaSinResultados: 0.1, terminos: [{ termino: "levadura", veces: 3 }, { termino: "mantequilla", veces: 1 }] }
};
const usuario = (rol: string, permisos: UsuarioSesion["permisos"]): UsuarioSesion => ({
  id: "2", nombre: "Editora", email: "catalogo@cotizapp.test", organizacionId: "1", rol, permisos
});

describe("vistaDashboard (KAN-223)", () => {
  it("elige el dashboard segun la matriz de permisos", () => {
    expect(vistaDashboard({ ver_todas_ordenes: "total", crear_producto: "total" })).toBe("plataforma");
    expect(vistaDashboard({ ver_todas_ordenes: "total", crear_producto: "ninguno" })).toBe("plataforma");
    expect(vistaDashboard({ ver_todas_ordenes: "ninguno", crear_producto: "total" })).toBe("catalogo");
    expect(vistaDashboard({ cargar_imagenes: "total" })).toBe("catalogo");
    expect(vistaDashboard({ cargar_imagenes: "parcial" })).toBe("bienvenida");
    expect(vistaDashboard({ ver_auditoria: "parcial" })).toBe("bienvenida");
    expect(vistaDashboard(undefined)).toBe("bienvenida");
  });
});

describe("DashboardCatalogoComponent", () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it("carga el mes actual, muestra salud y busquedas sin resultado, y cambia de mes", () => {
    const fixture = TestBed.createComponent(DashboardCatalogoComponent);
    http.expectOne(`${base}/dashboard/catalogo`).flush(datos);
    fixture.detectChanges();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? "";
    expect(texto).toContain("Salud del catálogo");
    expect(texto).toContain("Levadura seca");
    expect(texto).toContain("Búsquedas sin resultado");
    expect(texto).toContain("mantequilla");
    expect(texto).toContain("10 %");
    expect(texto).not.toContain("Órdenes");

    fixture.componentInstance.onMes("2026-09");
    http.expectOne(`${base}/dashboard/catalogo?mes=2026-09`).flush({ ...datos, mes: "2026-09" });
    expect(fixture.componentInstance.datos()?.mes).toBe("2026-09");
    fixture.componentInstance.onMes("no-es-mes");
    http.expectNone(`${base}/dashboard/catalogo?mes=no-es-mes`);
  });

  it("muestra el error y permite reintentar", () => {
    const fixture = TestBed.createComponent(DashboardCatalogoComponent);
    http.expectOne(`${base}/dashboard/catalogo`).flush({}, { status: 403, statusText: "Forbidden" });
    expect(fixture.componentInstance.error()).toContain("permiso");
    fixture.componentInstance.cargar();
    http.expectOne(`${base}/dashboard/catalogo`).flush(datos);
    expect(fixture.componentInstance.error()).toBeNull();
  });
});

describe("DashboardComponent por rol (KAN-223)", () => {
  let http: HttpTestingController;
  let session: SessionState;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionState);
  });
  afterEach(() => http.verify());

  it("el editor de catalogo ve el dashboard de catalogo y no pide el resumen con ordenes", () => {
    session.iniciar("t", usuario("editor_catalogo", { crear_producto: "total", cargar_imagenes: "total", ver_todas_ordenes: "ninguno" }));
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.vista()).toBe("catalogo");
    http.expectNone(`${base}/dashboard/resumen`);
    http.expectOne(`${base}/dashboard/catalogo`).flush(datos);
  });

  it("el administrador sigue viendo el resumen de la plataforma", () => {
    session.iniciar("t", usuario("admin_general", { crear_producto: "total", ver_todas_ordenes: "total" }));
    const fixture = TestBed.createComponent(DashboardComponent);
    expect(fixture.componentInstance.vista()).toBe("plataforma");
    http.expectNone(`${base}/dashboard/catalogo`);
    http.expectOne(`${base}/dashboard/resumen`);
  });

  it("un rol sin ordenes ni catalogo ve la bienvenida sin pedir nada", () => {
    session.iniciar("t", usuario("otro", { ver_auditoria: "parcial" }));
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.vista()).toBe("bienvenida");
    expect((fixture.nativeElement as HTMLElement).textContent).toContain("Bienvenid");
  });
});
