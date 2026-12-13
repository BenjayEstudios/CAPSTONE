import 'package:cotizapp_mobile/core/router/redireccion.dart';
import 'package:cotizapp_mobile/core/router/rutas.dart';
import 'package:cotizapp_mobile/features/auth/domain/perfil.dart';
import 'package:cotizapp_mobile/features/auth/domain/sesion.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

Sesion _sesion(Perfil perfil, {String estado = 'activa'}) => Sesion(
      token: 't',
      perfil: perfil,
      usuario: UsuarioSesion(
        id: 1,
        nombre: 'x',
        email: 'x@x.cl',
        rol: 'x',
        organizacion: OrganizacionSesion(id: 1, nombre: 'x', tipo: 'cliente', estado: estado),
      ),
    );

void main() {
  const cargando = AsyncLoading<Sesion?>();
  const sinSesion = AsyncData<Sesion?>(null);
  final comprador = AsyncData<Sesion?>(_sesion(Perfil.comprador));
  final proveedor = AsyncData<Sesion?>(_sesion(Perfil.proveedor));

  test('mientras restaura la sesión todo va al splash', () {
    expect(redirigir(cargando, Rutas.splash), isNull);
    expect(redirigir(cargando, Rutas.comprador), Rutas.conDestino(Rutas.splash, Rutas.comprador));
  });

  test('sin sesión solo se ven login y conexión', () {
    expect(redirigir(sinSesion, Rutas.splash), Rutas.login);
    expect(redirigir(sinSesion, Rutas.compradorCarro), Rutas.login);
    expect(redirigir(sinSesion, Rutas.login), isNull);
    expect(redirigir(sinSesion, Rutas.conexion), isNull);
  });

  test('error al restaurar se trata como sin sesión', () {
    expect(redirigir(AsyncError<Sesion?>(Exception(), StackTrace.empty), Rutas.splash), Rutas.login);
  });

  test('con sesión, splash y login llevan al inicio del perfil', () {
    expect(redirigir(comprador, Rutas.login), Rutas.comprador);
    expect(redirigir(proveedor, Rutas.splash), Rutas.proveedor);
  });

  test('cada perfil no puede entrar a las rutas del otro', () {
    expect(redirigir(comprador, Rutas.proveedorOrdenes), Rutas.comprador);
    expect(redirigir(proveedor, Rutas.compradorCarro), Rutas.proveedor);
    expect(redirigir(comprador, Rutas.compradorCarro), isNull);
    expect(redirigir(proveedor, Rutas.proveedorAlertas), isNull);
    expect(redirigir(comprador, Rutas.conexion), isNull);
  });

  test('distribuidor en revisión solo ve su pantalla; nadie más entra a ella (KAN-259)', () {
    final enRevision = AsyncData<Sesion?>(_sesion(Perfil.proveedor, estado: 'en_revision'));
    expect(redirigir(enRevision, Rutas.splash), Rutas.enRevision);
    expect(redirigir(enRevision, Rutas.login), Rutas.enRevision);
    expect(redirigir(enRevision, Rutas.proveedor), Rutas.enRevision);
    expect(redirigir(enRevision, Rutas.conDestino(Rutas.splash, Rutas.proveedorOrdenes)), Rutas.enRevision);
    expect(redirigir(enRevision, Rutas.enRevision), isNull);
    expect(redirigir(proveedor, Rutas.enRevision), Rutas.proveedor);
    expect(redirigir(comprador, Rutas.enRevision), Rutas.comprador);
    expect(redirigir(sinSesion, Rutas.enRevision), Rutas.login);
  });

  group('enlace profundo (vuelta de la pasarela)', () {
    const pago = '/comprador/pedidos/12/pago';

    test('arranque en frío: el destino pasa por el splash y se retoma con la sesión', () {
      final splash = redirigir(cargando, pago)!;
      expect(splash, Rutas.conDestino(Rutas.splash, pago));
      expect(redirigir(cargando, splash), isNull);
      expect(redirigir(comprador, splash), pago);
    });

    test('sin sesión guardada, el destino sigue por el login', () {
      final login = redirigir(sinSesion, Rutas.conDestino(Rutas.splash, pago))!;
      expect(login, Rutas.conDestino(Rutas.login, pago));
      expect(redirigir(sinSesion, login), isNull);
      expect(redirigir(comprador, login), pago);
    });

    test('el destino de otro perfil o del login lleva al inicio', () {
      expect(redirigir(proveedor, Rutas.conDestino(Rutas.splash, pago)), Rutas.proveedor);
      expect(redirigir(comprador, Rutas.conDestino(Rutas.login, Rutas.login)), Rutas.comprador);
    });

    test('un logout desde adentro va al login sin destino', () {
      expect(redirigir(sinSesion, Rutas.compradorCuenta), Rutas.login);
    });

    test('el enlace de vuelta apunta al resultado de la orden', () {
      expect(Rutas.enlace(Rutas.resultadoPago(12)), 'cotizapp://app/comprador/pedidos/12/pago');
      expect(Uri.parse(Rutas.enlace(pago)).path, pago);
    });
  });
}
