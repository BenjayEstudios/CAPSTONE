import '../../../core/error/failure.dart';

// Liquidaciones del distribuidor y depósito anticipado (contrato
// "documentos y liquidaciones" del 2026-12-12): GET /liquidaciones/mias,
// GET y POST /liquidaciones/anticipada.
//
// Cotizapp deposita cada martes lo entregado la semana anterior. Si el
// distribuidor necesita el dinero antes, pide un depósito anticipado de las
// entregas que elige (desde el 2026-12-12 por la tarde; antes era todo lo
// entregado sin liquidar) y paga una comisión por tramos sobre la suma
// elegida. Lo que no elige se paga el martes, sin comisión.
//
// Desde la ampliación del 2026-12-12 (contrato v2) el pedido no liquida:
// crea una solicitud pendiente que el admin aprueba (ahí se liquida) o
// rechaza con motivo. Mientras está pendiente, sus entregas quedan
// reservadas y el distribuidor puede cancelarla.

enum TipoLiquidacion {
  semanal('Semanal'),
  anticipada('Depósito anticipado');

  const TipoLiquidacion(this.etiqueta);
  final String etiqueta;

  static TipoLiquidacion desdeCodigo(String? c) => c == 'anticipada' ? anticipada : semanal;
}

class Liquidacion {
  const Liquidacion({
    required this.id,
    required this.periodoDesde,
    required this.periodoHasta,
    required this.montoBruto,
    required this.comision,
    required this.comisionAnticipo,
    required this.montoNeto,
    required this.pagada,
    required this.tipo,
    this.pagadaEn,
  });

  final int id;
  final DateTime periodoDesde;
  final DateTime periodoHasta;
  final int montoBruto;
  final int comision;
  // 0 en las semanales.
  final int comisionAnticipo;
  // Lo que se deposita: bruto - comisión - comisión del anticipo.
  final int montoNeto;
  final bool pagada;
  final DateTime? pagadaEn;
  final TipoLiquidacion tipo;
}

// Por qué no se puede pedir un depósito anticipado ahora.
enum MotivoSinAnticipo {
  solicitudPendiente,
  sinPendientes,
  anticipoAbierto,
  montoInsuficiente,
  otro;

  static MotivoSinAnticipo? desdeCodigo(String? c) => switch (c) {
        null => null,
        'SOLICITUD_PENDIENTE' => solicitudPendiente,
        'SIN_PENDIENTES' => sinPendientes,
        'ANTICIPO_ABIERTO' => anticipoAbierto,
        'MONTO_INSUFICIENTE' => montoInsuficiente,
        _ => otro,
      };
}

class AcumuladoSinLiquidar {
  const AcumuladoSinLiquidar({
    required this.envios,
    required this.montoBruto,
    required this.comision,
    required this.montoNeto,
    this.desde,
    this.hasta,
  });

  final int envios;
  final int montoBruto;
  final int comision;
  final int montoNeto;
  final DateTime? desde;
  final DateTime? hasta;
}

// Una entrega que se puede adelantar: entregada y sin liquidar. montoNeto
// (bruto - comisión Cotizapp) es lo que recibiría el martes.
class EnvioElegibleAnticipo {
  const EnvioElegibleAnticipo({
    required this.envioId,
    required this.ordenId,
    required this.ordenCodigo,
    required this.cliente,
    required this.montoBruto,
    required this.comision,
    required this.montoNeto,
    this.entregadoEn,
  });

  final int envioId;
  final int ordenId;
  final String ordenCodigo;
  final String cliente;
  final DateTime? entregadoEn;
  final int montoBruto;
  final int comision;
  final int montoNeto;
}

// Por qué una entrega pedida ya no se puede adelantar (409
// ENVIO_NO_ELEGIBLE, error.detalle.envios).
enum MotivoNoElegible {
  noEncontrado('ya no está disponible'),
  noEntregado('todavía no está entregada'),
  yaLiquidado('ya se liquidó'),
  reservado('está en otra solicitud pendiente'),
  otro('ya no se puede adelantar');

  const MotivoNoElegible(this.etiqueta);
  final String etiqueta;

  static MotivoNoElegible desdeCodigo(String? c) => switch (c) {
        'NO_ENCONTRADO' => noEncontrado,
        'NO_ENTREGADO' => noEntregado,
        'YA_LIQUIDADO' => yaLiquidado,
        'RESERVADO' => reservado,
        _ => otro,
      };
}

class EnvioNoElegible {
  const EnvioNoElegible(this.envioId, this.motivo);
  final int envioId;
  final MotivoNoElegible motivo;
}

enum EstadoSolicitudAnticipo {
  pendiente('Pendiente de aprobación'),
  aprobada('Aprobada'),
  rechazada('Rechazada'),
  cancelada('Cancelada');

  const EstadoSolicitudAnticipo(this.etiqueta);
  final String etiqueta;

  static EstadoSolicitudAnticipo desdeCodigo(String? c) => switch (c) {
        'aprobada' => aprobada,
        'rechazada' => rechazada,
        'cancelada' => cancelada,
        _ => pendiente,
      };
}

// Solicitud de depósito anticipado (contrato v2). Los montos y envios son la
// foto de lo elegido al solicitar; montoNeto es lo que recibe (bruto -
// comisión - comisión de anticipo).
class SolicitudAnticipo {
  const SolicitudAnticipo({
    required this.id,
    required this.estado,
    required this.cantidadEnvios,
    required this.montoBruto,
    required this.comision,
    required this.comisionAnticipo,
    required this.montoNeto,
    required this.envios,
    this.tramo,
    this.solicitadaEn,
    this.resueltaEn,
    this.motivoRechazo,
    this.liquidacionId,
  });

  final int id;
  final EstadoSolicitudAnticipo estado;
  final int cantidadEnvios;
  final int montoBruto;
  final int comision;
  final int comisionAnticipo;
  final int montoNeto;
  final String? tramo;
  final List<EnvioElegibleAnticipo> envios;
  final DateTime? solicitadaEn;
  final DateTime? resueltaEn;
  final String? motivoRechazo;
  final int? liquidacionId;

  bool get pendiente => estado == EstadoSolicitudAnticipo.pendiente;
}

// Lo que responde el POST: con el contrato v2, la solicitud pendiente; con
// un backend anterior, la liquidación ya hecha.
class PedidoAnticipo {
  const PedidoAnticipo({this.solicitud, this.liquidacion});
  final SolicitudAnticipo? solicitud;
  final Liquidacion? liquidacion;
}

// Códigos de 409 tras los que la app recarga la vista previa (quitando de la
// selección lo que ya no está) en vez de cerrar el flujo.
const codigoEnvioNoElegible = 'ENVIO_NO_ELEGIBLE';
const codigoAcumuladoCambio = 'ACUMULADO_CAMBIO';
const codigoSolicitudNoPendiente = 'SOLICITUD_NO_PENDIENTE';

// Las entregas rechazadas de un Failure 409 ENVIO_NO_ELEGIBLE (el
// repositorio deja la lista tipada en detalle); vacío si es otro error.
List<EnvioNoElegible> enviosNoElegiblesDe(Object error) =>
    error is Failure && error.detalle is List<EnvioNoElegible> ? error.detalle as List<EnvioNoElegible> : const [];

// Vista previa del depósito anticipado (GET /liquidaciones/anticipada).
// acumulado, comisionAnticipo, netoARecibir y tramo son de la selección
// (seleccion); elegibles trae siempre todas las entregas que se pueden
// adelantar. elegibles y seleccion son null con un backend anterior al
// 2026-12-12 por la tarde: entonces se adelanta todo, sin elegir.
class VistaAnticipo {
  const VistaAnticipo({
    required this.disponible,
    required this.acumulado,
    required this.comisionAnticipo,
    required this.netoARecibir,
    required this.tramos,
    this.motivo,
    this.mensaje,
    this.tramo,
    this.solicitudAbierta,
    this.elegibles,
    this.seleccion,
    this.solicitudPendiente,
    this.solicitudes = const [],
  });

  final bool disponible;
  final MotivoSinAnticipo? motivo;
  final String? mensaje;
  final AcumuladoSinLiquidar acumulado;
  final int comisionAnticipo;
  final int netoARecibir;
  // Tramo que aplica y la lista completa, con los textos de la API.
  final String? tramo;
  final List<String> tramos;
  final Liquidacion? solicitudAbierta;
  final List<EnvioElegibleAnticipo>? elegibles;
  final List<int>? seleccion;
  // Contrato v2: la solicitud esperando aprobación y las últimas 5 (más
  // nuevas primero). null y vacía con un backend anterior.
  final SolicitudAnticipo? solicitudPendiente;
  final List<SolicitudAnticipo> solicitudes;

  // false con el backend anterior (sin lista): se adelanta todo.
  bool get permiteElegir => elegibles != null;
}

// Comisión por depósito anticipado, sobre el NETO acumulado pendiente (copia
// de comisionAnticipo en @cotizapp/domain). No la usa la UI: los totales de
// la selección (y su tramo) se le piden al backend; queda como referencia
// probada de la regla.
//   n < 300.000               -> 3.000 fijo
//   300.000 <= n < 2.000.000  -> 1,5 % con tope de 10.000
//   n >= 2.000.000            -> 1 % sin tope
//   n <= 0                    -> 0
int comisionAnticipo(int neto) {
  if (neto <= 0) return 0;
  if (neto < 300000) return 3000;
  if (neto < 2000000) {
    final c = (neto * 0.015).round();
    return c > 10000 ? 10000 : c;
  }
  return (neto * 0.01).round();
}

const tramosComisionAnticipo = [
  r'Menos de $300.000: $3.000 fijo',
  r'$300.000 a $1.999.999: 1,5% con tope de $10.000',
  r'$2.000.000 o más: 1% sin tope',
];

String tramoDe(int neto) => neto < 300000
    ? tramosComisionAnticipo[0]
    : neto < 2000000
        ? tramosComisionAnticipo[1]
        : tramosComisionAnticipo[2];

abstract interface class LiquidacionesRepository {
  // GET /liquidaciones/mias (las más recientes primero).
  Future<List<Liquidacion>> listar();

  // GET /liquidaciones/anticipada[?envios=1,2,3] (no escribe). Sin envios,
  // calcula sobre todas las entregas elegibles. Un id que ya no es elegible
  // da ValidationFailure ENVIO_NO_ELEGIBLE (ver enviosNoElegiblesDe).
  Future<VistaAnticipo> vistaAnticipo({List<int>? envios});

  // POST /liquidaciones/anticipada con las entregas elegidas (null = todas,
  // como el backend anterior) y el neto que el distribuidor vio. Crea una
  // solicitud pendiente de aprobación (contrato v2). Un 409
  // ACUMULADO_CAMBIO o ENVIO_NO_ELEGIBLE pide volver a mirar la vista previa.
  Future<PedidoAnticipo> pedirAnticipo({required int netoConfirmado, List<int>? envios});

  // POST /liquidaciones/anticipada/solicitudes/:id/cancelar. 409
  // SOLICITUD_NO_PENDIENTE si el admin ya la resolvió.
  Future<SolicitudAnticipo> cancelarSolicitud(int id);
}
