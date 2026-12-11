import {
  NOMBRE_PASARELA,
  PREFIJO_RETORNO_APP,
  iniciarPagoSchema,
  irAPagoSchema,
  pasarelaDeOrden,
  type CodigoPasarela,
  retornoWebpaySchema,
  type Orden,
  type OrdenRepository,
  type PasarelaPago,
  type SolicitudDevolucionPasarela,
  type TransaccionPago,
  type UsuarioRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";

// Pago de una orden (KAN-95, base de KAN-148). La orden nace en
// pendiente_pago con POST /carro/confirmar; aqui se cobra una vez por el total
// de la orden en la pasarela y, al volver el comprador, se confirma.

// KAN-233: varias pasarelas habilitadas a la vez. `pasarela` es la por
// defecto y `pasarelas` todas las habilitadas (la primera es la por defecto);
// sin `pasarelas`, la unica habilitada es `pasarela` y todo funciona como antes.

/** Pasarelas habilitadas: `pasarelas` o, si no se entrega, solo la por defecto. */
const habilitadas = (deps: { pasarela: PasarelaPago; pasarelas?: PasarelaPago[] }): PasarelaPago[] =>
  deps.pasarelas && deps.pasarelas.length > 0 ? deps.pasarelas : [deps.pasarela];

/**
 * La pasarela con que se inicio el pago de una orden, para confirmarlo,
 * rearmar su formulario o devolverlo: la que se deduce de la forma de
 * referencia_pasarela (pasarelaDeOrden: 64 hex = Webpay, 17 caracteres =
 * PayPal, sim-<uuid> = simulada) si esta habilitada; si no se reconoce o no
 * esta habilitada, `respaldo` (la de la ruta de retorno, o la por defecto).
 */
export function pasarelaParaOrden(
  pasarelas: PasarelaPago[],
  orden: Pick<Orden, "medioPago" | "referenciaPasarela">,
  respaldo: PasarelaPago
): PasarelaPago {
  const nombre = pasarelaDeOrden(orden, null);
  return (nombre && pasarelas.find((p) => p.nombre === nombre)) || respaldo;
}

/** Una URL fija o una por pasarela (cada pasarela vuelve a su propia ruta de retorno). */
type UrlPorPasarela = string | ((pasarela: string) => string);
const urlPara = (u: UrlPorPasarela, pasarela: string) => (typeof u === "function" ? u(pasarela) : u);

interface DepsInicio {
  ordenRepository: OrdenRepository;
  usuarioRepository: UsuarioRepository;
  /** Pasarela por defecto: la que se usa si el body no elige una. */
  pasarela: PasarelaPago;
  /** KAN-233: todas las habilitadas, la por defecto primero. Sin esto, solo `pasarela`. */
  pasarelas?: PasarelaPago[];
  /** URL publica de nuestro retorno (GET|POST /pagos/webpay/retorno), o una por pasarela. */
  urlRetorno: UrlPorPasarela;
  /**
   * El mismo retorno marcado como pago desde la app (ej. con ?origen=app). Se
   * usa si el body trae un urlRetorno que empieza con PREFIJO_RETORNO_APP;
   * cualquier otro urlRetorno se ignora. Sin el, siempre urlRetorno.
   */
  urlRetornoApp?: UrlPorPasarela;
}

/**
 * GET /pagos/metodos (KAN-233): las pasarelas habilitadas con su nombre
 * visible, en orden de preferencia; porDefecto es la primera.
 */
export function listarMetodosPago(pasarelas: PasarelaPago[]) {
  const metodos = pasarelas.map((p) => ({ codigo: p.nombre, nombre: NOMBRE_PASARELA[p.nombre as CodigoPasarela] ?? p.nombre }));
  return { metodos, porDefecto: metodos[0]?.codigo ?? null };
}

/** El body pide volver a la app mobile: urlRetorno empieza exactamente con cotizapp://app/. */
export const esRetornoApp = (urlRetorno: string | undefined): boolean =>
  typeof urlRetorno === "string" && urlRetorno.startsWith(PREFIJO_RETORNO_APP);

/** sesion_id que viaja por la pasarela y vuelve en el retorno. */
export const sesionDeOrden = (ordenId: number) => `orden-${ordenId}`;
const ordenDeSesion = (sesion: string | undefined) => {
  const m = /^orden-(\d+)$/.exec(sesion ?? "");
  return m ? Number(m[1]) : null;
};

/**
 * Orden de compra para la pasarela: el folio, y en un reintento el folio con
 * un sufijo (Webpay no acepta repetir la orden de compra). Maximo 26 caracteres.
 */
export function ordenCompraDe(orden: Pick<Orden, "codigo" | "referenciaPasarela">, ahora = Date.now()): string {
  return orden.referenciaPasarela ? `${orden.codigo}-${ahora.toString(36)}`.slice(0, 26) : orden.codigo;
}

export function iniciarPago(deps: DepsInicio) {
  return async (usuarioId: number, ordenId: number, input: unknown) => {
    const ctx = await deps.usuarioRepository.buscarPorId(usuarioId);
    if (!ctx || ctx.usuario.estado !== "activo") throw new ErrorAplicacion(401, "UNAUTHORIZED", "Sesion invalida");
    if (ctx.organizacion.tipo !== "cliente") throw new ErrorAplicacion(403, "FORBIDDEN", "Solo un comprador paga sus ordenes");
    const dto = validar(iniciarPagoSchema, input ?? {});
    if (dto.medioPago !== "tarjeta") {
      throw new ErrorAplicacion(409, "MEDIO_PAGO_NO_DISPONIBLE", "Por ahora solo se puede pagar con tarjeta (Webpay)");
    }
    // KAN-233: la pasarela elegida tiene que estar habilitada; sin eleccion, la por defecto.
    let pasarela = deps.pasarela;
    if (dto.pasarela) {
      const elegida = habilitadas(deps).find((p) => p.nombre === dto.pasarela);
      if (!elegida) throw new ErrorAplicacion(400, "PASARELA_NO_HABILITADA", `La pasarela ${dto.pasarela} no esta habilitada`);
      pasarela = elegida;
    }
    const oc = await deps.ordenRepository.buscarPorId(ordenId, { tipo: "cliente", usuarioId });
    if (!oc) throw new ErrorAplicacion(404, "ORDEN_NO_ENCONTRADA", "Orden no encontrada");
    if (oc.orden.estado !== "pendiente_pago") throw new ErrorAplicacion(409, "ORDEN_YA_PAGADA", "La orden ya fue pagada");

    const inicio = await pasarela.iniciar({
      ordenCompra: ordenCompraDe(oc.orden),
      sesionId: sesionDeOrden(oc.orden.id),
      monto: oc.orden.total,
      urlRetorno: urlPara(esRetornoApp(dto.urlRetorno) && deps.urlRetornoApp ? deps.urlRetornoApp : deps.urlRetorno, pasarela.nombre)
    });
    await deps.ordenRepository.registrarInicioPago(oc.orden.id, inicio.token);
    return { ordenId: oc.orden.id, codigo: oc.orden.codigo, total: oc.orden.total, pasarela: pasarela.nombre, urlPago: inicio.url, token: inicio.token, metodo: inicio.metodo ?? "POST" };
  };
}

/**
 * GET /pagos/webpay/ir?token_ws=... (mobile): la app no puede hacer el POST
 * del formulario de Webpay, asi que abre esta URL en el navegador y el
 * backend arma ese formulario. Devuelve a donde enviar token_ws:
 * - 400 TOKEN_INVALIDO si el token no tiene el formato seguro (irAPagoSchema);
 * - 404 PAGO_NO_ENCONTRADO si no es el token vigente de una orden pendiente;
 * - 409 PAGO_SIN_FORMULARIO si la pasarela no usa formulario (PayPal: GET).
 */
export function formularioPago(deps: { ordenRepository: OrdenRepository; pasarela: PasarelaPago; pasarelas?: PasarelaPago[] }) {
  return async (input: unknown): Promise<{ accion: string; token: string }> => {
    const p = irAPagoSchema.safeParse(input ?? {});
    if (!p.success) throw new ErrorAplicacion(400, "TOKEN_INVALIDO", "El enlace de pago no es valido");
    const token = p.data.token_ws;
    const orden = await deps.ordenRepository.buscarPorReferenciaPasarela(token);
    if (!orden || orden.estado !== "pendiente_pago") {
      throw new ErrorAplicacion(404, "PAGO_NO_ENCONTRADO", "El pago no existe o ya fue procesado");
    }
    // KAN-233: la pasarela que inicio este pago (con varias habilitadas, la ruta es la de Webpay
    // pero el token puede ser de la simulada).
    const pasarela = pasarelaParaOrden(habilitadas(deps), orden, deps.pasarela);
    const accion = pasarela.urlFormulario?.(token) ?? null;
    if (!accion || !/^https?:\/\//.test(accion)) {
      throw new ErrorAplicacion(409, "PAGO_SIN_FORMULARIO", "Esta pasarela no usa formulario de pago");
    }
    return { accion, token };
  };
}

interface DepsRetorno {
  ordenRepository: OrdenRepository;
  /** La pasarela de la ruta de retorno (respaldo si el token no se reconoce). */
  pasarela: PasarelaPago;
  /** KAN-233: todas las habilitadas; se confirma con la que inicio el pago de la orden. */
  pasarelas?: PasarelaPago[];
  /** Se llama al aprobar (emitirDocumentosOrden). Un error no revierte el pago. */
  alAprobar?: (ordenId: number) => Promise<unknown>;
  /** Se llama al aprobar (correos, KAN-156). Independiente de alAprobar; un error no revierte el pago. */
  alPagar?: (ordenId: number) => Promise<unknown>;
  /**
   * Se llama al aprobar: descuenta la venta del inventario de los proveedores
   * que lo llevan (KAN-230). Independiente de los anteriores; un error no
   * revierte el pago ni detiene los avisos.
   */
  alDescontarInventario?: (ordenId: number) => Promise<unknown>;
  log?: (mensaje: string, error?: unknown) => void;
}

export type ResultadoRetorno = "aprobado" | "rechazado" | "anulado" | "error";

/**
 * Retorno del comprador desde Webpay Plus. Nunca lanza: devuelve a que orden
 * volver y con que resultado, y la ruta redirige al ecommerce.
 * - token_ws: flujo normal. Se confirma (commit) y se aplica el resultado; si
 *   la orden ya no estaba pendiente (retorno repetido) no se confirma de nuevo.
 * - TBK_TOKEN: el comprador anulo. Si el token es el de la orden, queda fallido.
 * - Solo TBK_ID_SESION: se agoto el tiempo. La orden sigue pendiente.
 */
export function confirmarRetornoPago(deps: DepsRetorno) {
  return async (input: unknown): Promise<{ ordenId: number | null; resultado: ResultadoRetorno }> => {
    const p = retornoWebpaySchema.safeParse(input ?? {});
    if (!p.success) return { ordenId: null, resultado: "error" };
    const { token_ws: token, TBK_TOKEN: tokenAnulado, TBK_ID_SESION: sesion } = p.data;

    if (token && !tokenAnulado) {
      const orden = await deps.ordenRepository.buscarPorReferenciaPasarela(token);
      if (!orden) return { ordenId: null, resultado: "error" };
      if (orden.estado !== "pendiente_pago") {
        return { ordenId: orden.id, resultado: orden.estadoPago === "pagado" ? "aprobado" : "rechazado" };
      }
      const pasarela = pasarelaParaOrden(habilitadas(deps), orden, deps.pasarela);
      let tx: TransaccionPago;
      try {
        tx = await pasarela.confirmar(token);
      } catch (err) {
        deps.log?.(`No se pudo confirmar el pago de la orden ${orden.id}`, err);
        return { ordenId: orden.id, resultado: "error" };
      }
      // El monto cobrado tiene que ser el total de la orden; si no, no se da por pagada.
      const aprobado = tx.aprobado && tx.monto === orden.total;
      const aplicado = await deps.ordenRepository.registrarResultadoPago(
        orden.id,
        { aprobado, medioPago: "tarjeta", referencia: token },
        {
          usuarioId: null,
          entidad: "orden",
          entidadId: orden.id,
          accion: "editar",
          datosAntes: { estado: orden.estado, estadoPago: orden.estadoPago },
          datosDespues: {
            operacion: aprobado ? "pago_aprobado" : "pago_rechazado",
            pasarela: pasarela.nombre,
            monto: tx.monto,
            codigoAutorizacion: tx.codigoAutorizacion,
            codigoRespuesta: tx.codigoRespuesta,
            tipoTarjeta: tx.tipoTarjeta,
            ultimosDigitos: tx.ultimosDigitos
          }
        }
      );
      if (aplicado && aprobado && deps.alAprobar) {
        try {
          await deps.alAprobar(orden.id);
        } catch (err) {
          deps.log?.(`Pago aprobado, pero fallo la emision de documentos de la orden ${orden.id}`, err);
        }
      }
      if (aplicado && aprobado && deps.alPagar) {
        try {
          await deps.alPagar(orden.id);
        } catch (err) {
          deps.log?.(`Pago aprobado, pero fallo el aviso por correo de la orden ${orden.id}`, err);
        }
      }
      if (aplicado && aprobado && deps.alDescontarInventario) {
        try {
          await deps.alDescontarInventario(orden.id);
        } catch (err) {
          deps.log?.(`Pago aprobado, pero fallo el descuento del inventario de la orden ${orden.id}`, err);
        }
      }
      return { ordenId: orden.id, resultado: aprobado ? "aprobado" : "rechazado" };
    }

    if (tokenAnulado) {
      const orden = await deps.ordenRepository.buscarPorReferenciaPasarela(tokenAnulado);
      if (!orden) return { ordenId: ordenDeSesion(sesion), resultado: "anulado" };
      if (orden.estado === "pendiente_pago") {
        await deps.ordenRepository.registrarResultadoPago(
          orden.id,
          { aprobado: false, medioPago: "tarjeta", referencia: tokenAnulado },
          {
            usuarioId: null,
            entidad: "orden",
            entidadId: orden.id,
            accion: "editar",
            datosAntes: { estado: orden.estado, estadoPago: orden.estadoPago },
            datosDespues: { operacion: "pago_anulado", pasarela: pasarelaParaOrden(habilitadas(deps), orden, deps.pasarela).nombre }
          }
        );
      }
      return { ordenId: orden.id, resultado: "anulado" };
    }

    return { ordenId: ordenDeSesion(sesion), resultado: "anulado" };
  };
}

/**
 * KAN-233: devolucion por la pasarela con que se pago la orden (la que llega
 * en `pasarela`, deducida de la referencia; ver crearReembolso). Si esa no se
 * reconoce, la por defecto; si se reconoce pero no esta habilitada y hay
 * varias, lanza (la devolucion queda "error" para hacerla a mano). Con una
 * sola pasarela habilitada se usa siempre esa, como antes. undefined si
 * ninguna habilitada sabe devolver (reembolso "no_integrada").
 */
export function devolverConPasarelaDelPago(pasarelas: PasarelaPago[]) {
  if (!pasarelas.some((p) => p.devolver)) return undefined;
  return async (s: { monto: number; ordenCodigo: string; referenciaPasarela: string | null; pasarela?: string | null }) => {
    const p =
      (s.pasarela ? pasarelas.find((x) => x.nombre === s.pasarela) : undefined) ??
      (pasarelas.length === 1 || !s.pasarela ? pasarelas[0] : undefined);
    if (!p) throw Object.assign(new Error(`la orden se pago con ${s.pasarela}, que no esta habilitada`), { pasarela: s.pasarela });
    try {
      if (!p.devolver) throw new Error(`la pasarela ${p.nombre} no devuelve dinero`);
      if (!s.referenciaPasarela) throw new Error("la orden no tiene referencia de pasarela");
      const solicitud: SolicitudDevolucionPasarela = { referencia: s.referenciaPasarela, monto: s.monto, ordenCompra: s.ordenCodigo };
      return { ...(await p.devolver(solicitud)), pasarela: p.nombre };
    } catch (err) {
      throw Object.assign(err instanceof Error ? err : new Error(String(err)), { pasarela: p.nombre });
    }
  };
}
