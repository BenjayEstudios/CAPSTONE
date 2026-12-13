import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { PerfilCuenta } from "../../core/models/cuenta.models";
import { MiPerfilComponent } from "./mi-perfil.component";

const API = environment.apiUrl;
const PERFIL: PerfilCuenta = {
  usuario: { id: 8, nombre: "Ana Pérez", email: "compras@elfogon.test", rut: "11111111-1", telefono: null },
  organizacion: {
    id: 6, tipo: "cliente", estado: "activa", razonSocial: "El Fogón SpA", rut: "76086428-5",
    nombreFantasia: "El Fogón", giro: null, telefono: null, emailContacto: "compras@elfogon.test", editable: true
  },
  direccion: { id: 31, calle: "Av. Irarrázaval", numero: "3450", complemento: null, referencia: null, comunaId: 20, comuna: "Ñuñoa", region: "Metropolitana" },
  direcciones: [{ id: 31, calle: "Av. Irarrázaval", numero: "3450", complemento: null, referencia: null, comunaId: 20, comuna: "Ñuñoa", region: "Metropolitana", principal: true }]
};

describe("MiPerfilComponent", () => {
  let ctrl: HttpTestingController;

  async function montar(perfil: PerfilCuenta = PERFIL) {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [MiPerfilComponent], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(MiPerfilComponent);
    f.detectChanges();
    ctrl.expectOne(`${API}/comunas`).flush([{ id: 20, nombre: "Ñuñoa", regionCodigo: "13", regionNombre: "Metropolitana" }]);
    ctrl.expectOne(`${API}/cuenta/perfil`).flush(structuredClone(perfil));
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  afterEach(() => localStorage.clear());

  it("muestra los datos, con el RUT formateado y la seccion de contrasena con ojito", async () => {
    const f = await montar();
    const texto = f.nativeElement.textContent.replace(/\s+/g, " ");
    expect(texto).toContain("compras@elfogon.test");
    expect(texto).toContain("11.111.111-1");
    expect(f.componentInstance.empresa.controls.rut.value).toBe("76.086.428-5");
    expect(f.componentInstance.direccion.controls.calle.value).toBe("Av. Irarrázaval");
    expect(f.nativeElement.querySelectorAll("app-campo-clave").length).toBe(3);
  });

  it("guarda la facturacion con RUT y telefono normalizados", async () => {
    const f = await montar();
    const c = f.componentInstance;
    c.empresa.patchValue({ giro: "Restaurante", telefono: "2 2345 6789", rut: "76.086.428-5" });
    const p = c.guardarEmpresa();
    const req = ctrl.expectOne(`${API}/cuenta/perfil`);
    expect(req.request.method).toBe("PATCH");
    expect(req.request.body).toEqual({
      empresa: { razonSocial: "El Fogón SpA", rut: "76086428-5", nombreFantasia: "El Fogón", giro: "Restaurante", telefono: "+56 2 2345 6789" }
    });
    req.flush({ ...PERFIL, organizacion: { ...PERFIL.organizacion, giro: "Restaurante" } });
    await p;
    expect(c.estado().empresa.ok).toContain("quedaron guardados");
  });

  it("no envia un RUT con digito verificador malo ni un telefono invalido", async () => {
    const f = await montar();
    const c = f.componentInstance;
    c.empresa.patchValue({ rut: "76.086.428-9" });
    await c.guardarEmpresa();
    c.datos.patchValue({ telefono: "123" });
    await c.guardarDatos();
    ctrl.expectNone(`${API}/cuenta/perfil`);
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain("el dígito verificador no calza");
    expect(f.nativeElement.textContent).toContain("Revisa el teléfono");
  });

  it("cambiar contraseña: exige la politica y muestra CLAVE_ACTUAL_INCORRECTA", async () => {
    const f = await montar();
    const c = f.componentInstance;
    c.clave.setValue({ actual: "vieja", clave: "corta", confirmar: "corta" });
    await c.cambiarClave();
    ctrl.expectNone(`${API}/cuenta/contrasena`);

    c.clave.setValue({ actual: "vieja", clave: "Nueva#Clave2026", confirmar: "Nueva#Clave2026" });
    const p = c.cambiarClave();
    const req = ctrl.expectOne(`${API}/cuenta/contrasena`);
    expect(req.request.body).toEqual({ claveActual: "vieja", claveNueva: "Nueva#Clave2026" });
    req.flush({ error: { code: "CLAVE_ACTUAL_INCORRECTA", message: "x" } }, { status: 400, statusText: "Bad Request" });
    await p;
    expect(c.estado().clave.error).toBe("La contraseña actual no es correcta.");
  });

  it("proveedor: la facturacion queda de solo lectura con enlace al perfil de empresa, sin seccion de direccion", async () => {
    const f = await montar({ ...PERFIL, organizacion: { ...PERFIL.organizacion, tipo: "proveedor", editable: false } });
    expect(f.componentInstance.empresa.disabled).toBeTrue();
    const texto = f.nativeElement.textContent;
    expect(texto).toContain("Perfil de empresa");
    expect(texto).not.toContain("Dirección de despacho");
  });
});
