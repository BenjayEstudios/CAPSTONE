import 'package:cotizapp_mobile/features/checkout/data/checkout_remote_datasource.dart';
import 'package:cotizapp_mobile/features/checkout/data/checkout_repository_impl.dart';
import 'package:cotizapp_mobile/features/checkout/domain/checkout.dart';
import 'package:cotizapp_mobile/features/ordenes/domain/orden.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/api_simulada.dart';

// Pago con la API real (KAN-148): Webpay exige un formulario POST con
// token_ws, que arma el backend en GET /pagos/webpay/ir; PayPal se abre
// directo en urlPago.
void main() {
  const token = '01ab9f0e2c4d6b8a01ab9f0e2c4d6b8a01ab9f0e2c4d6b8a01ab9f0e2c4d6b8a';
  const webpay = 'https://webpay3gint.transbank.cl/webpayserver/initTransaction';

  test('POST /ordenes/:id/pago manda urlRetorno cotizapp://app/... y lee metodo y token', () async {
    final api = ApiSimulada({
      'POST /ordenes/12/pago': (
        201,
        {'ordenId': 12, 'codigo': 'CM-90012', 'total': 80150, 'pasarela': 'webpay', 'urlPago': webpay, 'token': token, 'metodo': 'POST'}
      ),
    });
    final inicio = await CheckoutRepositoryImpl(CheckoutRemoteDatasource(api.cliente())).iniciarPago(12, MedioPago.tarjeta);
    expect(api.pedidos.single.data, {'medioPago': 'tarjeta', 'urlRetorno': 'cotizapp://app/comprador/pedidos/12/pago'});
    expect(inicio.metodo, 'POST');
    expect(inicio.token, token);
    expect(inicio.esSimulado, isFalse);
    expect(inicio.usaFormulario, isTrue);
    expect(inicio.urlNavegador('https://cotizapp.duckdns.org/api').toString(),
        'https://cotizapp.duckdns.org/api/pagos/webpay/ir?token_ws=$token');
  });

  test('Webpay (POST): abre el formulario del backend; la base puede venir con barra al final', () {
    const inicio = InicioPago(ordenId: 12, urlPago: webpay, metodo: 'POST', token: 'sim-1a2b');
    expect(inicio.urlNavegador('http://10.0.2.2:8000/').toString(), 'http://10.0.2.2:8000/pagos/webpay/ir?token_ws=sim-1a2b');
  });

  test('PayPal (GET): abre urlPago como antes', () {
    const paypal = 'https://www.sandbox.paypal.com/checkoutnow?token=5O190127TN364715T';
    const inicio = InicioPago(ordenId: 12, urlPago: paypal, metodo: 'GET', token: '5O190127TN364715T');
    expect(inicio.usaFormulario, isFalse);
    expect(inicio.urlNavegador('https://cotizapp.duckdns.org/api').toString(), paypal);
  });

  test('sin token (respuesta antigua) abre urlPago; el fake sigue siendo la pasarela simulada', () {
    expect(const InicioPago(ordenId: 3, urlPago: webpay).urlNavegador('http://api.test').toString(), webpay);
    const fake = InicioPago(ordenId: 3, urlPago: 'fake://pasarela/3');
    expect(fake.esSimulado, isTrue);
    expect(fake.usaFormulario, isFalse);
  });
}
