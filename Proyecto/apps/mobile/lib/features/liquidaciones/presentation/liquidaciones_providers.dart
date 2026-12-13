import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/error/failure.dart';
import '../../../core/config/app_config.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/fake/fake_proveedor_extra.dart';
import '../../../core/network/api_client.dart';
import '../data/liquidaciones_data.dart';
import '../domain/liquidaciones.dart';

// Composition root: GET /liquidaciones/mias y GET/POST
// /liquidaciones/anticipada con la API; con fakes, FakeBackend
// (fake_proveedor_extra.dart).
final liquidacionesRepositoryProvider = Provider<LiquidacionesRepository>((ref) {
  final LiquidacionesDatasource ds = ref.watch(appConfigProvider).usarFakes
      ? LiquidacionesFakeDatasource(ref.watch(fakeBackendProvider), ref.watch(usuarioFakeProvider),
          latencia: ref.watch(latenciaFakeProvider))
      : LiquidacionesRemoteDatasource(ref.watch(apiClientProvider));
  return LiquidacionesRepositoryImpl(ds);
});

final misLiquidacionesProvider = FutureProvider.autoDispose<List<Liquidacion>>((ref) {
  return ref.watch(liquidacionesRepositoryProvider).listar();
});

final vistaAnticipoProvider = FutureProvider.autoDispose<VistaAnticipo>((ref) {
  return ref.watch(liquidacionesRepositoryProvider).vistaAnticipo();
});

// Espera tras el último toque antes de pedir los totales de la selección.
const esperaRecalculoAnticipo = Duration(milliseconds: 350);

// Estado de la hoja del depósito anticipado: lo marcado ahora (seleccion) y
// los últimos totales que calculó el backend (vista). Los totales valen solo
// si vista.seleccion coincide con lo marcado (totalesAlDia).
class SeleccionAnticipo {
  const SeleccionAnticipo({
    required this.vista,
    required this.seleccion,
    this.recalculando = false,
    this.error,
    this.aviso,
  });

  final VistaAnticipo vista;
  final Set<int> seleccion;
  final bool recalculando;
  // Error al recalcular (sin red, 5xx): se ofrece reintentar.
  final Failure? error;
  // Por qué cambió la lista (ENVIO_NO_ELEGIBLE, ACUMULADO_CAMBIO).
  final String? aviso;

  List<EnvioElegibleAnticipo> get elegibles => vista.elegibles ?? const [];
  bool get todasMarcadas => elegibles.every((e) => seleccion.contains(e.envioId));
  int get noElegidas => elegibles.where((e) => !seleccion.contains(e.envioId)).length;

  bool get totalesAlDia =>
      !recalculando &&
      error == null &&
      (!vista.permiteElegir || (seleccion.isNotEmpty && setEquals(vista.seleccion?.toSet(), seleccion)));

  bool get puedePedir => vista.disponible && totalesAlDia;

  SeleccionAnticipo copyWith({
    VistaAnticipo? vista,
    Set<int>? seleccion,
    bool? recalculando,
    Failure? error,
    String? aviso,
    bool limpiarError = false,
    bool limpiarAviso = false,
  }) =>
      SeleccionAnticipo(
        vista: vista ?? this.vista,
        seleccion: seleccion ?? this.seleccion,
        recalculando: recalculando ?? this.recalculando,
        error: limpiarError ? null : (error ?? this.error),
        aviso: limpiarAviso ? null : (aviso ?? this.aviso),
      );
}

// Selección de entregas del depósito anticipado. Parte con todas marcadas;
// cada cambio vuelve a pedir la vista previa con ?envios= (con espera, y
// descartando respuestas viejas), así la comisión y el tramo los calcula
// siempre el backend.
class SeleccionAnticipoController extends AutoDisposeFamilyNotifier<SeleccionAnticipo, VistaAnticipo> {
  Timer? _espera;
  // Número del último pedido: una respuesta de un pedido anterior se ignora.
  var _pedido = 0;
  var _vivo = true;

  @override
  SeleccionAnticipo build(VistaAnticipo arg) {
    ref.onDispose(() {
      _vivo = false;
      _espera?.cancel();
    });
    return SeleccionAnticipo(
      vista: arg,
      seleccion: {...?arg.seleccion ?? arg.elegibles?.map((e) => e.envioId)},
    );
  }

  LiquidacionesRepository get _repo => ref.read(liquidacionesRepositoryProvider);

  void alternar(int envioId) {
    final s = {...state.seleccion};
    if (!s.remove(envioId)) s.add(envioId);
    _cambiar(s);
  }

  void marcarTodo() => _cambiar({for (final e in state.elegibles) e.envioId});

  void desmarcarTodo() => _cambiar({});

  void reintentar() => _cambiar(state.seleccion, inmediato: true);

  void _cambiar(Set<int> seleccion, {bool inmediato = false}) {
    _espera?.cancel();
    _pedido++; // lo que esté en vuelo ya no vale
    if (seleccion.isEmpty) {
      state = state.copyWith(seleccion: seleccion, recalculando: false, limpiarError: true);
      return;
    }
    if (setEquals(state.vista.seleccion?.toSet(), seleccion)) {
      // Volvió a lo que ya está calculado: no hace falta pedir.
      state = state.copyWith(seleccion: seleccion, recalculando: false, limpiarError: true);
      return;
    }
    state = state.copyWith(seleccion: seleccion, recalculando: true, limpiarError: true);
    if (inmediato) {
      _recalcular();
    } else {
      _espera = Timer(esperaRecalculoAnticipo, _recalcular);
    }
  }

  Future<void> _recalcular() async {
    final pedido = ++_pedido;
    final ids = state.seleccion.toList()..sort();
    try {
      final vista = await _repo.vistaAnticipo(envios: ids);
      if (!_vivo || pedido != _pedido) return;
      state = state.copyWith(vista: vista, recalculando: false, limpiarError: true);
    } on Failure catch (f) {
      if (!_vivo || pedido != _pedido) return;
      if (f.code == codigoEnvioNoElegible) {
        await recargar(aviso: f.message, quitar: {for (final e in enviosNoElegiblesDe(f)) e.envioId});
      } else {
        state = state.copyWith(recalculando: false, error: f);
      }
    }
  }

  // Vuelve a pedir la lista completa y conserva lo marcado que siga
  // elegible (menos quitar). Se usa tras ENVIO_NO_ELEGIBLE o
  // ACUMULADO_CAMBIO.
  Future<void> recargar({String? aviso, Set<int> quitar = const {}}) async {
    _espera?.cancel();
    final pedido = ++_pedido;
    state = state.copyWith(recalculando: true, aviso: aviso, limpiarError: true);
    try {
      final todas = await _repo.vistaAnticipo();
      if (!_vivo || pedido != _pedido) return;
      final vigentes = {for (final e in todas.elegibles ?? const <EnvioElegibleAnticipo>[]) e.envioId};
      final seleccion = state.seleccion.difference(quitar).intersection(vigentes);
      state = state.copyWith(vista: todas, recalculando: false);
      _cambiar(seleccion, inmediato: true);
    } on Failure catch (f) {
      if (!_vivo || pedido != _pedido) return;
      state = state.copyWith(recalculando: false, error: f);
    }
  }

  // POST con lo marcado y el neto que el distribuidor vio (crea la
  // solicitud). Con el backend anterior (sin lista) no manda envios: se
  // adelanta todo.
  Future<PedidoAnticipo> pedir() {
    final v = state.vista;
    return _repo.pedirAnticipo(
      netoConfirmado: v.netoARecibir,
      envios: v.permiteElegir ? (v.seleccion!.toList()..sort()) : null,
    );
  }
}

final seleccionAnticipoProvider =
    NotifierProvider.autoDispose.family<SeleccionAnticipoController, SeleccionAnticipo, VistaAnticipo>(
        SeleccionAnticipoController.new);

// Solo con fakes (demo sin backend): resolver la solicitud pendiente como lo
// haría el admin en el admin-site. null con la API: ahí la aprueba o la
// rechaza Cotizapp y llega por correo.
typedef SimuladorAdminAnticipo = ({void Function(int id) aprobar, void Function(int id) rechazar});

const motivoRechazoDemo = 'Demo: el admin rechazó la solicitud para revisar las entregas.';

final simuladorAdminAnticipoProvider = Provider<SimuladorAdminAnticipo?>((ref) {
  if (!ref.watch(appConfigProvider).usarFakes) return null;
  final backend = ref.watch(fakeBackendProvider);
  return (
    aprobar: (id) => backend.aprobarSolicitudAnticipo(id),
    rechazar: (id) => backend.rechazarSolicitudAnticipo(id, motivoRechazoDemo),
  );
});
