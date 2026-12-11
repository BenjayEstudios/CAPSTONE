import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../features/auth/presentation/sesion_controller.dart';
import '../config/app_config.dart';
import 'fake_backend.dart';

// Día en que arranca el reloj del modo fake: el seed llega a octubre y
// noviembre de 2026, así que el 18 de noviembre (el mismo día que usan los
// tests y el recorrido del README) el Resumen y las Visitas salen con datos.
final inicioRelojFake = DateTime(2026, 11, 18, 12);

// Reloj de la app (rangos de estadísticas, "hoy" del fake, alertas).
// - Con la API real (USE_FAKES=false): la hora real.
// - Con fakes: parte el 18-11-2026 a las 12:00 y avanza con el tiempo que
//   lleva abierta la app, para que las órdenes nuevas queden después de las
//   del seed y el seguimiento del courier simulado avance. Sin esto, una
//   demo en diciembre abre el Resumen en $0.
// Los tests lo fijan con overridesDePrueba.
final ahoraProvider = Provider<DateTime Function()>((ref) {
  if (!ref.watch(appConfigProvider).usarFakes) return DateTime.now;
  final transcurrido = Stopwatch()..start();
  return () => inicioRelojFake.add(transcurrido.elapsed);
});

// Una sola instancia por ejecución de la app: todos los datasources fake
// comparten el mismo estado (ver FakeBackend).
final fakeBackendProvider = Provider<FakeBackend>((ref) => FakeBackend(ahora: ref.watch(ahoraProvider)));

// Id del usuario logueado, para los fakes: el token fake es
// "fake-token-<id>" (AuthFakeDatasource), así como el backend real saca el
// id del claim sub del JWT. Se lee en cada llamada, no al construir.
final usuarioFakeProvider = Provider<int Function()>((ref) {
  return () {
    final token = ref.read(sesionProvider).valueOrNull?.token;
    final id = int.tryParse(token?.replaceFirst('fake-token-', '') ?? '');
    if (id == null) FakeBackend.error(401, 'UNAUTHORIZED', 'Falta el token');
    return id;
  };
});

// Latencia simulada de los fakes, para que se vean los estados de carga.
// Los tests la dejan en cero.
final latenciaFakeProvider = Provider<Duration>((ref) => const Duration(milliseconds: 300));

Future<T> llamadaFake<T>(Duration latencia, T Function() operacion) async {
  await Future<void>.delayed(latencia);
  return operacion();
}
