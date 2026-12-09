import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/analitica/analitica.dart';
import '../../../core/error/failure.dart';
import '../../../core/router/rutas.dart';
import '../../catalogo/domain/catalogo_repository.dart';
import '../../catalogo/domain/producto.dart';
import '../../catalogo/presentation/catalogo_providers.dart';
import 'carro_providers.dart';

// Botón "+" de las tarjetas del catálogo (diseño Laguna): agrega la oferta
// más barata del producto sin pasar por la ficha. La ficha llega ordenada por
// precio (GET /catalogo/productos/:id), así que es la primera.
Future<void> agregarMasBarato(BuildContext context, WidgetRef ref, ProductoResumen producto) async {
  final mensajero = ScaffoldMessenger.of(context);
  final router = GoRouter.of(context);
  void avisar(SnackBar s) => mensajero
    ..hideCurrentSnackBar()
    ..showSnackBar(s);
  try {
    final ficha = await ref.read(catalogoRepositoryProvider).detalleProducto(producto.id, origen: OrigenVista.catalogo);
    if (ficha.ofertas.isEmpty) throw const NotFoundFailure('Ningún proveedor tiene este producto disponible.');
    final oferta = ficha.ofertas.first;
    ref.read(analiticaProvider).clickOferta(producto.id, oferta.id);
    await ref.read(carroProvider.notifier).agregar(oferta);
    // persist: false: con una acción, Flutter deja el aviso fijo hasta cerrarlo,
    // y quedaba tapando el carro y el botón "Ir a pagar".
    avisar(SnackBar(
      content: Text('${producto.nombre} de ${oferta.proveedor.nombre} al carro'),
      persist: false,
      duration: const Duration(seconds: 3),
      action: SnackBarAction(
        label: 'Ver carro',
        onPressed: () {
          mensajero.hideCurrentSnackBar();
          router.go(Rutas.compradorCarro);
        },
      ),
    ));
  } on Failure catch (f) {
    avisar(SnackBar(content: Text(f.message)));
  }
}
