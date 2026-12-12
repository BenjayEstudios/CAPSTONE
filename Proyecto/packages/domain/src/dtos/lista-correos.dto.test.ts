import { describe, expect, it } from "vitest";
import { listaCorreosSchema, MAXIMO_DESTINATARIOS_CORREO, separarCorreos, sinCorreosDuplicados } from "./lista-correos.dto.js";
import { pruebaPlantillaCorreoSchema } from "./plantilla-correo.dto.js";

// Lista de correos de MAIL_REDIRIGIR_A y del correo de prueba (2026-12-11).
const mensaje = (r: ReturnType<ReturnType<typeof listaCorreosSchema>["safeParse"]>) =>
  r.success ? "" : r.error.issues.map((i) => i.message).join("; ");

describe("listaCorreosSchema", () => {
  const schema = listaCorreosSchema();

  it("un solo correo: lista de uno, sin espacios (el caso de siempre)", () => {
    expect(schema.parse("  demo@gmail.com ")).toEqual(["demo@gmail.com"]);
    expect(schema.parse(["demo@gmail.com"])).toEqual(["demo@gmail.com"]);
  });

  it("tres correos separados por coma (con espacios) o como lista", () => {
    expect(schema.parse("a@x.cl, b@y.cl ,c@z.cl")).toEqual(["a@x.cl", "b@y.cl", "c@z.cl"]);
    expect(schema.parse(["a@x.cl", " b@y.cl", "c@z.cl "])).toEqual(["a@x.cl", "b@y.cl", "c@z.cl"]);
    // Punto y coma (lo que pega Outlook) y comas sobrantes tambien sirven.
    expect(schema.parse("a@x.cl; b@y.cl,, c@z.cl,")).toEqual(["a@x.cl", "b@y.cl", "c@z.cl"]);
  });

  it("descarta duplicados sin distinguir mayusculas y conserva la primera forma", () => {
    expect(schema.parse("Ana@X.cl, b@y.cl, ana@x.cl, b@y.cl")).toEqual(["Ana@X.cl", "b@y.cl"]);
    expect(sinCorreosDuplicados(["a@x.cl", "A@X.CL"])).toEqual(["a@x.cl"]);
  });

  it("un correo invalido da un error claro que lo nombra", () => {
    const r = schema.safeParse("a@x.cl, no-es-correo, c@z.cl");
    expect(r.success).toBe(false);
    expect(mensaje(r)).toBe("Correo invalido: no-es-correo");
    expect(mensaje(schema.safeParse("x, y@"))).toBe("Correos invalidos: x, y@");
    expect(mensaje(listaCorreosSchema({ nombre: "MAIL_REDIRIGIR_A" }).safeParse("x"))).toBe("MAIL_REDIRIGIR_A: Correo invalido: x");
  });

  it("mas de 5 distintos se rechaza; 5 con repetidos pasa", () => {
    const seis = ["a", "b", "c", "d", "e", "f"].map((l) => `${l}@x.cl`);
    expect(MAXIMO_DESTINATARIOS_CORREO).toBe(5);
    expect(mensaje(schema.safeParse(seis.join(",")))).toBe("Maximo 5 correos distintos (vienen 6)");
    expect(schema.parse([...seis.slice(0, 5), "A@x.cl"])).toHaveLength(5);
    expect(listaCorreosSchema({ maximo: 2 }).safeParse("a@x.cl, b@x.cl, c@x.cl").success).toBe(false);
  });

  it("vacio o solo comas: pide al menos un correo", () => {
    expect(mensaje(schema.safeParse(" , "))).toBe("Indica al menos un correo");
    expect(mensaje(schema.safeParse([]))).toBe("Indica al menos un correo");
    expect(schema.safeParse(42).success).toBe(false);
  });

  it("separarCorreos no valida, solo separa", () => {
    expect(separarCorreos(["a, b", "c"])).toEqual(["a", "b", "c"]);
  });
});

describe("pruebaPlantillaCorreoSchema.para", () => {
  it("acepta el string de siempre, una lista separada por coma o un arreglo", () => {
    expect(pruebaPlantillaCorreoSchema.parse({ para: "yo@gmail.com" }).para).toEqual(["yo@gmail.com"]);
    expect(pruebaPlantillaCorreoSchema.parse({ para: "a@x.cl, b@y.cl, a@x.cl" }).para).toEqual(["a@x.cl", "b@y.cl"]);
    expect(pruebaPlantillaCorreoSchema.parse({ para: ["a@x.cl", "b@y.cl", "c@z.cl"] }).para).toHaveLength(3);
    expect(pruebaPlantillaCorreoSchema.safeParse({}).success).toBe(false);
  });
});
