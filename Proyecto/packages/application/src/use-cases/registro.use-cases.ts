import bcrypt from "bcryptjs";
import {
  registroCompradorSchema,
  registroProveedorSchema,
  type CuentaRepository,
  type ModeracionRepository,
  type LoginResultadoDto,
  type NuevaCuenta,
  type RegistroCompradorDto,
  type RegistroProveedorDto,
  type RegistroProveedorResultadoDto,
  type TokenClaims,
  type UsuarioRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { aSesionConOrganizacion } from "./login.use-case.js";
import { abrirCasoModeracion } from "./moderacion.use-cases.js";

const COSTO_BCRYPT = 10;

async function crearCuenta(repo: CuentaRepository, cuenta: NuevaCuenta) {
  const r = await repo.crear(cuenta);
  if (r.ok) return r;
  if (r.conflicto === "email") throw new ErrorAplicacion(409, "EMAIL_EN_USO", "Ya existe una cuenta con ese correo");
  if (r.conflicto === "rut") throw new ErrorAplicacion(409, "RUT_EN_USO", "Ya existe una organizacion con ese RUT");
  // Seed incompleto: el rol de sistema no existe en la base.
  throw new ErrorAplicacion(500, "ROL_INEXISTENTE", `Falta el rol "${cuenta.rolCodigo}" en la base`);
}

// POST /auth/registro/comprador (KAN-97 / KAN-144). Crea organizacion tipo
// cliente (activa) + usuario comprador (activo) y deja la sesion iniciada.
// Persona: la organizacion lleva su nombre y su RUT. Empresa: los datos de
// "empresa".
export function registrarComprador(deps: {
  cuentaRepository: CuentaRepository;
  usuarioRepository: UsuarioRepository;
  firmarToken: (claims: TokenClaims) => string;
  ahora?: () => Date;
}) {
  const ahora = deps.ahora ?? (() => new Date());
  return async (input: RegistroCompradorDto): Promise<LoginResultadoDto> => {
    const d = validar(registroCompradorSchema, input);
    const hashClave = await bcrypt.hash(d.clave, COSTO_BCRYPT);
    const org = d.empresa
      ? {
          razonSocial: d.empresa.razonSocial,
          rut: d.empresa.rut,
          nombreFantasia: d.empresa.nombreFantasia ?? null,
          giro: d.empresa.giro ?? null,
          telefono: d.empresa.telefono ?? d.telefono ?? null
        }
      : { razonSocial: d.nombre, rut: d.rut, nombreFantasia: null, giro: null, telefono: d.telefono ?? null };

    const { usuarioId } = await crearCuenta(deps.cuentaRepository, {
      organizacion: { tipo: "cliente", ...org, emailContacto: d.email, estado: "activa" },
      usuario: { nombre: d.nombre, email: d.email, rut: d.rut, telefono: d.telefono ?? null, hashClave, estado: "activo" },
      rolCodigo: "comprador"
    });

    const ctx = await deps.usuarioRepository.buscarPorId(usuarioId);
    if (!ctx) throw new ErrorAplicacion(500, "REGISTRO_INCONSISTENTE", "No se pudo leer la cuenta recien creada");
    await deps.usuarioRepository.registrarUltimoAcceso(usuarioId, ahora());
    const token = deps.firmarToken({ sub: String(usuarioId), organizacionId: ctx.usuario.organizacionId, rol: ctx.rol.codigo });
    return { token, usuario: aSesionConOrganizacion(ctx) };
  };
}

/**
 * POST /auth/registro/proveedor (KAN-100 / KAN-144): crea la organizacion
 * en_revision con su usuario y abre el caso de moderacion alta_proveedor
 * para que un administrador la revise. No inicia sesion, pero desde KAN-259
 * el proveedor ya puede ingresar con su correo y clave: entra a un panel
 * restringido para subir sus tres documentos y completar su perfil. Todo lo
 * demas (publicar ofertas, ventas, etc.) responde 403 PROVEEDOR_EN_REVISION
 * hasta que el administrador aprueba los documentos y la empresa.
 */
export function registrarProveedor(deps: {
  cuentaRepository: CuentaRepository;
  /** Para abrir el caso alta_proveedor; sin el, solo se crea la cuenta. */
  moderacionRepository?: ModeracionRepository;
  /** Si abrir el caso falla, la cuenta ya existe: se registra y se sigue. */
  log?: (mensaje: string, error?: unknown) => void;
}) {
  return async (input: RegistroProveedorDto): Promise<RegistroProveedorResultadoDto> => {
    const d = validar(registroProveedorSchema, input);
    const hashClave = await bcrypt.hash(d.clave, COSTO_BCRYPT);
    const { organizacionId } = await crearCuenta(deps.cuentaRepository, {
      organizacion: {
        tipo: "proveedor",
        razonSocial: d.empresa.razonSocial,
        rut: d.empresa.rut,
        nombreFantasia: d.empresa.nombreFantasia ?? null,
        giro: d.empresa.giro ?? null,
        emailContacto: d.email,
        telefono: d.empresa.telefono ?? d.telefono ?? null,
        estado: "en_revision"
      },
      usuario: { nombre: d.nombre, email: d.email, rut: d.rut ?? null, telefono: d.telefono ?? null, hashClave, estado: "activo" },
      rolCodigo: "proveedor"
    });
    if (deps.moderacionRepository) {
      const detalle = `${d.empresa.razonSocial} (${d.empresa.rut})${d.empresa.giro ? ` · ${d.empresa.giro}` : ""} · contacto ${d.nombre}, ${d.email}`;
      try {
        await abrirCasoModeracion({ moderacionRepository: deps.moderacionRepository })("alta_proveedor", "organizacion", organizacionId, detalle.slice(0, 300));
      } catch (err) {
        deps.log?.(`No se pudo abrir el caso de alta del proveedor ${organizacionId}`, err);
      }
    }
    return {
      organizacionId,
      estado: "en_revision",
      mensaje:
        "Recibimos tu solicitud. Ya puedes ingresar con tu correo y clave para subir tus documentos; cuando los revisemos y aprobemos tu empresa, tendrás el panel completo."
    };
  };
}
