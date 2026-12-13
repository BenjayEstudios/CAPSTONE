import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import type {
  CambiosPerfilCuenta,
  ComunaRepository,
  CuentaRepository,
  PerfilCuentaDto,
  RegistroAuditoria,
  UsuarioConContexto,
  UsuarioRepository
} from "@cotizapp/domain";
import { actualizarPerfilCuenta, cambiarClave, obtenerPerfilCuenta } from "./perfil-cuenta.use-cases.js";

const CLAVE = "Clave-antigua1";
const hashClave = bcrypt.hashSync(CLAVE, 4);

function perfilBase(tipo: "cliente" | "proveedor" = "cliente"): PerfilCuentaDto {
  return {
    usuario: { id: 8, nombre: "Ana Perez", email: "compras@elfogon.test", rut: "11111111-1", telefono: null },
    organizacion: {
      id: 6,
      tipo,
      estado: "activa",
      razonSocial: "El Fogon SpA",
      rut: "76086428-5",
      nombreFantasia: "El Fogon",
      giro: null,
      telefono: null,
      emailContacto: "compras@elfogon.test",
      editable: tipo === "cliente"
    },
    direccion: { id: 31, calle: "Av. Irarrazaval", numero: "3450", complemento: null, referencia: null, comunaId: 20, comuna: "Nunoa", region: "RM" },
    direcciones: []
  };
}

function cuentaEnMemoria(perfil: PerfilCuentaDto, opciones: { rutEnUso?: string } = {}) {
  const llamadas: Array<{ cambios: CambiosPerfilCuenta; auditorias: RegistroAuditoria[] }> = [];
  const claves: Array<{ hash: string; auditoria?: RegistroAuditoria }> = [];
  const repo: CuentaRepository = {
    crear: async () => ({ ok: false, conflicto: "email" }),
    guardarSecretoMfaPendiente: async () => {},
    activarMfa: async () => {},
    registrarAuditoria: async () => {},
    actualizarClave: async (_id, hash, auditoria) => void claves.push({ hash, auditoria }),
    perfil: async (id) => (id === perfil.usuario.id ? structuredClone(perfil) : null),
    actualizarPerfil: async (_u, _o, cambios, auditorias) => {
      if (cambios.organizacion?.rut && cambios.organizacion.rut === opciones.rutEnUso) return { ok: false, conflicto: "rut" };
      llamadas.push({ cambios, auditorias });
      Object.assign(perfil.usuario, cambios.usuario ?? {});
      Object.assign(perfil.organizacion, cambios.organizacion ?? {});
      if (cambios.direccion) perfil.direccion = { id: 99, ...cambios.direccion, comuna: "Providencia", region: "RM" };
      return { ok: true };
    }
  };
  return { repo, llamadas, claves };
}

const comunas: ComunaRepository = {
  listar: async () => [
    { id: 20, nombre: "Nunoa", regionCodigo: "13", regionNombre: "RM" },
    { id: 23, nombre: "Providencia", regionCodigo: "13", regionNombre: "RM" }
  ]
};

describe("obtenerPerfilCuenta", () => {
  it("devuelve el perfil del usuario del token; sin usuario -> 401", async () => {
    const { repo } = cuentaEnMemoria(perfilBase());
    expect((await obtenerPerfilCuenta({ cuentaRepository: repo })(8)).organizacion.editable).toBe(true);
    await expect(obtenerPerfilCuenta({ cuentaRepository: repo })(999)).rejects.toMatchObject({ statusCode: 401 });
  });
});

describe("actualizarPerfilCuenta", () => {
  it("guarda solo lo que cambia, normaliza RUT y telefono y audita usuario y organizacion por separado", async () => {
    const c = cuentaEnMemoria(perfilBase());
    const r = await actualizarPerfilCuenta({ cuentaRepository: c.repo, comunaRepository: comunas })(8, {
      nombre: "Ana Perez",
      telefono: "912345678",
      empresa: { razonSocial: "El Fogon SpA", rut: "77.777.777-7", giro: "Restaurante" }
    });
    expect(c.llamadas).toHaveLength(1);
    expect(c.llamadas[0]!.cambios).toEqual({
      usuario: { telefono: "+56 9 1234 5678" },
      organizacion: { rut: "77777777-7", giro: "Restaurante" }
    });
    expect(c.llamadas[0]!.auditorias).toEqual([
      {
        usuarioId: 8, entidad: "usuario", entidadId: 8, accion: "editar",
        datosAntes: { telefono: null },
        datosDespues: { operacion: "editar_perfil_comprador", telefono: "+56 9 1234 5678" }
      },
      {
        usuarioId: 8, entidad: "organizacion", entidadId: 6, accion: "editar",
        datosAntes: { rut: "76086428-5", giro: null },
        datosDespues: { operacion: "editar_perfil_comprador", rut: "77777777-7", giro: "Restaurante" }
      }
    ]);
    expect(r.organizacion.rut).toBe("77777777-7");
  });

  it("direccion nueva: se manda entera; si es igual a la actual no se escribe nada", async () => {
    const c = cuentaEnMemoria(perfilBase());
    const act = actualizarPerfilCuenta({ cuentaRepository: c.repo, comunaRepository: comunas });
    await act(8, { direccion: { comunaId: 20, calle: "Av. Irarrazaval", numero: "3450" } });
    expect(c.llamadas).toHaveLength(0);
    const r = await act(8, { direccion: { comunaId: 23, calle: "Av. Providencia", numero: "2000", referencia: "Conserjeria" } });
    expect(c.llamadas[0]!.cambios.direccion).toEqual({ comunaId: 23, calle: "Av. Providencia", numero: "2000", complemento: null, referencia: "Conserjeria" });
    expect(c.llamadas[0]!.auditorias[0]).toMatchObject({ entidad: "organizacion", datosAntes: { direccion: { calle: "Av. Irarrazaval" } } });
    expect(r.direccion?.id).toBe(99);
  });

  it("comuna inexistente -> 400; RUT invalido -> 400; body vacio -> 400", async () => {
    const act = actualizarPerfilCuenta({ cuentaRepository: cuentaEnMemoria(perfilBase()).repo, comunaRepository: comunas });
    await expect(act(8, { direccion: { comunaId: 5000, calle: "X" } })).rejects.toMatchObject({ statusCode: 400, code: "VALIDACION" });
    await expect(act(8, { empresa: { rut: "76.086.428-9" } })).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining("dígito verificador") });
    await expect(act(8, {})).rejects.toMatchObject({ statusCode: 400 });
  });

  it("RUT de otra organizacion -> 409 RUT_EN_USO", async () => {
    const c = cuentaEnMemoria(perfilBase(), { rutEnUso: "77777777-7" });
    await expect(actualizarPerfilCuenta({ cuentaRepository: c.repo, comunaRepository: comunas })(8, { empresa: { rut: "77777777-7" } }))
      .rejects.toMatchObject({ statusCode: 409, code: "RUT_EN_USO" });
  });

  it("proveedor: edita sus datos personales, pero no la empresa ni la direccion (403)", async () => {
    const c = cuentaEnMemoria(perfilBase("proveedor"));
    const act = actualizarPerfilCuenta({ cuentaRepository: c.repo, comunaRepository: comunas });
    await act(8, { nombre: "Pedro" });
    expect(c.llamadas[0]!.cambios).toEqual({ usuario: { nombre: "Pedro" } });
    await expect(act(8, { empresa: { giro: "Otro" } })).rejects.toMatchObject({ statusCode: 403, code: "ORGANIZACION_NO_EDITABLE" });
    await expect(act(8, { direccion: { comunaId: 20, calle: "X" } })).rejects.toMatchObject({ statusCode: 403, code: "ORGANIZACION_NO_EDITABLE" });
  });
});

describe("cambiarClave", () => {
  function deps(estado: "activo" | "suspendido" = "activo") {
    const ctx = { usuario: { id: 8, hashClave, estado } } as unknown as UsuarioConContexto;
    const usuarioRepository = { buscarPorId: async (id: number) => (id === 8 ? ctx : null) } as unknown as UsuarioRepository;
    const c = cuentaEnMemoria(perfilBase());
    return { cambiar: cambiarClave({ usuarioRepository, cuentaRepository: c.repo }), c };
  }

  it("con la clave actual correcta guarda el hash nuevo y audita sin la clave", async () => {
    const { cambiar, c } = deps();
    expect(await cambiar(8, { claveActual: CLAVE, claveNueva: "Nueva#Clave2026" })).toEqual({ ok: true });
    expect(await bcrypt.compare("Nueva#Clave2026", c.claves[0]!.hash)).toBe(true);
    expect(c.claves[0]!.auditoria).toEqual({
      usuarioId: 8, entidad: "usuario", entidadId: 8, accion: "editar", datosAntes: null, datosDespues: { operacion: "cambiar_clave" }
    });
  });

  it("clave actual mala -> 400 CLAVE_ACTUAL_INCORRECTA (no 401); igual a la actual -> 400 CLAVE_REPETIDA", async () => {
    const { cambiar, c } = deps();
    await expect(cambiar(8, { claveActual: "otra", claveNueva: "Nueva#Clave2026" })).rejects.toMatchObject({ statusCode: 400, code: "CLAVE_ACTUAL_INCORRECTA" });
    const { cambiar: cambiar2 } = deps();
    const repetida = "Repetida#2026x";
    const ctx2 = { usuario: { id: 8, hashClave: bcrypt.hashSync(repetida, 4), estado: "activo" } } as unknown as UsuarioConContexto;
    const cambiar3 = cambiarClave({ usuarioRepository: { buscarPorId: async () => ctx2 } as unknown as UsuarioRepository, cuentaRepository: c.repo });
    await expect(cambiar3(8, { claveActual: repetida, claveNueva: repetida })).rejects.toMatchObject({ code: "CLAVE_REPETIDA" });
    await expect(cambiar2(8, { claveActual: CLAVE, claveNueva: "debil" })).rejects.toMatchObject({ statusCode: 400, code: "VALIDACION" });
    expect(c.claves).toEqual([]);
  });

  it("usuario suspendido o inexistente -> 401", async () => {
    await expect(deps("suspendido").cambiar(8, { claveActual: CLAVE, claveNueva: "Nueva#Clave2026" })).rejects.toMatchObject({ statusCode: 401 });
    await expect(deps().cambiar(9, { claveActual: CLAVE, claveNueva: "Nueva#Clave2026" })).rejects.toMatchObject({ statusCode: 401 });
  });
});
