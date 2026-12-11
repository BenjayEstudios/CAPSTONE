import 'package:cotizapp_mobile/core/config/app_config.dart';
import 'package:cotizapp_mobile/core/fake/fake_providers.dart';
import 'package:cotizapp_mobile/features/estadisticas/presentation/estadisticas_providers.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

const losAndes = 4;

// Reloj del modo fake: con USE_FAKES=true la app parte el 18-11-2026 (la fecha
// del recorrido del README), así una demo en diciembre no abre el Resumen en
// $0. Con la API real sigue la hora del teléfono. Estos tests NO sobreescriben
// ahoraProvider, a diferencia de overridesDePrueba.
void main() {
  setUpAll(() => initializeDateFormatting('es_CL'));

  ProviderContainer contenedor({required bool usarFakes}) {
    final c = ProviderContainer(overrides: [
      appConfigProvider.overrideWithValue(AppConfig(apiUrl: 'http://api.test', usarFakes: usarFakes)),
      latenciaFakeProvider.overrideWithValue(Duration.zero),
      usuarioFakeProvider.overrideWithValue(() => losAndes),
    ]);
    addTearDown(c.dispose);
    return c;
  }

  Future<T> leer<T>(ProviderContainer c, ProviderListenable<AsyncValue<T>> p, Refreshable<Future<T>> futuro) async {
    c.listen(p, (_, __) {});
    return c.read(futuro);
  }

  test('con fakes el reloj parte el 18-11-2026 y avanza con el tiempo de la app', () async {
    final ahora = contenedor(usarFakes: true).read(ahoraProvider);
    final primero = ahora();
    expect(DateTime(primero.year, primero.month, primero.day), DateTime(2026, 11, 18));
    expect(primero.difference(inicioRelojFake), lessThan(const Duration(seconds: 5)));
    await Future<void>.delayed(const Duration(milliseconds: 20));
    expect(ahora().isAfter(primero), isTrue);
  });

  test('con la API real (USE_FAKES=false) usa la hora real', () {
    final ahora = contenedor(usarFakes: false).read(ahoraProvider)();
    expect(ahora.difference(DateTime.now()).abs(), lessThan(const Duration(minutes: 1)));
  });

  test('con fakes y sin pagar, el Resumen abre en octubre con los números del README', () async {
    final c = contenedor(usarFakes: true);
    final noviembre = DateTime(2026, 11);
    await leer(c, comparacionMensualProvider(noviembre), comparacionMensualProvider(noviembre).future);
    c.listen(mesResumenProvider, (_, __) {});
    final mes = c.read(mesResumenProvider);
    expect(mes, DateTime(2026, 10));

    final octubre = await leer(c, comparacionMensualProvider(mes!), comparacionMensualProvider(mes).future);
    expect(octubre.actual.envios, 3);
    expect(octubre.actual.ventas, 411140);
    expect(octubre.actual.neto, 378249);

    final visitas = await leer(c, visitasProvider(90), visitasProvider(90).future);
    expect((visitas.vistas, visitas.clicks), (1094, 213));
  });
}
