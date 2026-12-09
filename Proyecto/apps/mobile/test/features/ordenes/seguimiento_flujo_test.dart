import 'package:flutter_test/flutter_test.dart';

import '../carro/carro_flujo_test.dart' show irA;
import 'pedidos_flujo_test.dart' show entrarConCorreo;

// El detalle del pedido muestra el seguimiento del courier de los envíos de
// despacho ya despachados o entregados (KAN-215), con el fake.
void main() {
  testWidgets('un envío entregado por despacho muestra el código y el estado del courier', (tester) async {
    await entrarConCorreo(tester, 'compras@dulcehogar.test');
    await irA(tester, 'Pedidos');
    await tester.tap(find.text('CM-10010'));
    await tester.pumpAndSettle();
    expect(find.text('Courier: Entregado'), findsWidgets);
    expect(find.textContaining('Seguimiento SIM-FAKE-'), findsWidgets);
    expect(tester.takeException(), isNull);
  });

  testWidgets('un envío por despachar no muestra seguimiento', (tester) async {
    await entrarConCorreo(tester, 'compras@elfogon.test');
    await irA(tester, 'Pedidos');
    await tester.tap(find.text('CM-10011'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Seguimiento SIM-'), findsNothing);
  });
}
