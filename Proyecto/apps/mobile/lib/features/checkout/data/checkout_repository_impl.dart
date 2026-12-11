import '../../../core/network/parseo.dart';
import '../../../core/router/rutas.dart';
import '../../ordenes/domain/orden.dart';
import '../domain/checkout.dart';
import '../domain/checkout_repository.dart';
import 'checkout_datasource.dart';

class CheckoutRepositoryImpl implements CheckoutRepository {
  const CheckoutRepositoryImpl(this._datasource);

  final CheckoutDatasource _datasource;

  @override
  Future<OpcionesEntrega> opcionesEntrega() async {
    final j = await _datasource.opcionesEntrega();
    return parsear(() => OpcionesEntrega(
          direcciones: [
            for (final d in j['direcciones'] as List)
              DireccionEntrega(
                id: d['id'] as int,
                calle: d['calle'] as String,
                numero: d['numero'] as String?,
                complemento: d['complemento'] as String?,
                referencia: d['referencia'] as String?,
                comunaId: d['comunaId'] as int,
                comuna: d['comuna'] as String,
              ),
          ],
          puntosRetiro: [
            for (final p in j['puntosRetiro'] as List)
              PuntoRetiro(
                id: p['id'] as int,
                proveedorId: p['proveedorId'] as int,
                nombre: p['nombre'] as String,
                direccion: p['direccion'] as String,
                horario: p['horario'] as String?,
              ),
          ],
        ));
  }

  @override
  Future<List<Comuna>> comunas() async {
    final lista = await _datasource.comunas();
    return parsear(() => [
          for (final c in lista)
            Comuna(id: c['id'] as int, nombre: c['nombre'] as String, regionNombre: c['regionNombre'] as String),
        ]);
  }

  @override
  Future<OrdenCreada> confirmar(PedidoCheckout pedido) async {
    final j = await _datasource.confirmar(pedido.toJson());
    return parsear(() => OrdenCreada(
          ordenId: j['ordenId'] as int,
          codigo: j['codigo'] as String,
          subtotal: j['subtotal'] as int,
          costoDespachoTotal: j['costoDespachoTotal'] as int,
          total: j['total'] as int,
        ));
  }

  @override
  Future<MetodosPago> metodosPago() async {
    final j = await _datasource.metodosPago();
    return parsear(() {
      final metodos = [
        for (final m in j['metodos'] as List)
          PasarelaPago(codigo: m['codigo'] as String, nombre: m['nombre'] as String),
      ];
      if (metodos.isEmpty) throw const FormatException('GET /pagos/metodos sin pasarelas');
      return MetodosPago(metodos: metodos, porDefecto: j['porDefecto'] as String? ?? metodos.first.codigo);
    });
  }

  @override
  Future<InicioPago> iniciarPago(int ordenId, MedioPago medio, {String? pasarela}) async {
    final j = await _datasource.iniciarPago(ordenId, {
      'medioPago': medio.codigo,
      'urlRetorno': urlRetornoPago(ordenId),
      if (pasarela != null) 'pasarela': pasarela,
    });
    return parsear(() => InicioPago(
          ordenId: j['ordenId'] as int,
          urlPago: j['urlPago'] as String,
          metodo: j['metodo'] as String?,
          token: j['token'] as String?,
        ));
  }
}

// Marca el pago como iniciado desde la app: con un urlRetorno que empieza con
// cotizapp://app/, el retorno de la pasarela responde una página con el
// resultado y el botón "Volver a Cotizapp", que abre la pantalla de resultado
// de esa orden (el backend arma ese enlace, no usa este valor). Si el usuario
// vuelve a mano, la misma pantalla consulta al volver a la app.
String urlRetornoPago(int ordenId) => Rutas.enlace(Rutas.resultadoPago(ordenId));
