import { AlertasProveedor } from "../../core/proveedor/panel-proveedor.service";
import { verificacionCuenta } from "./verificacion";

type Doc = AlertasProveedor["documentos"][number];
const doc = (tipo: Doc["tipo"], revision: Doc["revision"], estado: Doc["estado"] = "al_dia"): Doc => ({ tipo, venceEn: null, revision, estado, diasParaVencer: null });
const aprobados = [doc("carpeta_tributaria", "aprobado"), doc("resolucion_sanitaria", "aprobado"), doc("vigencia", "aprobado")];

describe("verificacionCuenta", () => {
  it("verificada solo con la cuenta activa y los tres documentos aprobados y vigentes", () => {
    expect(verificacionCuenta("activa", aprobados)).toEqual({ texto: "Cuenta verificada", tono: "ok" });
    expect(verificacionCuenta("activa", [...aprobados.slice(0, 2), doc("vigencia", "pendiente")]).texto).toBe("Cuenta activa · documentos en revisión");
    expect(verificacionCuenta("activa", [...aprobados.slice(0, 2), doc("vigencia", null, "falta")]).texto).toBe("Cuenta activa · documentos por regularizar");
    expect(verificacionCuenta("activa", [doc("carpeta_tributaria", "aprobado", "vencido")]).tono).toBe("aviso");
    expect(verificacionCuenta("activa", null)).toEqual({ texto: "Cuenta activa", tono: "ok" });
    expect(verificacionCuenta("en_revision", aprobados).texto).toBe("Cuenta en revisión");
    expect(verificacionCuenta("suspendida", aprobados).texto).toBe("Cuenta suspendida");
  });
});
