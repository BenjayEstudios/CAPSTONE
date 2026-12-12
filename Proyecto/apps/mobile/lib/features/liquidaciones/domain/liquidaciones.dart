// Liquidaciones del distribuidor y depósito anticipado (contrato
// "documentos y liquidaciones" del 2026-12-12): GET /liquidaciones/mias,
// GET y POST /liquidaciones/anticipada.
//
// Cotizapp deposita cada martes lo entregado la semana anterior. Si el
// distribuidor necesita el dinero antes, pide un depósito anticipado de todo
// lo entregado sin liquidar y paga una comisión por tramos.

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
  sinPendientes,
  anticipoAbierto,
  montoInsuficiente,
  otro;

  static MotivoSinAnticipo? desdeCodigo(String? c) => switch (c) {
        null => null,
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

// Vista previa del depósito anticipado (GET /liquidaciones/anticipada).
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
}

// Comisión por depósito anticipado, sobre el NETO acumulado pendiente (copia
// de comisionAnticipo en @cotizapp/domain). Solo para mostrar: el monto que
// vale es el que devuelve el backend.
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

  // GET /liquidaciones/anticipada (no escribe).
  Future<VistaAnticipo> vistaAnticipo();

  // POST /liquidaciones/anticipada con el neto que el distribuidor vio. Un
  // 409 ACUMULADO_CAMBIO pide volver a mirar la vista previa.
  Future<Liquidacion> pedirAnticipo({required int netoConfirmado});
}
