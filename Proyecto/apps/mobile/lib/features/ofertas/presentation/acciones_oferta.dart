import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/error/failure.dart';
import '../../../core/format/formatos.dart';
import '../../../core/format/precio_caja.dart';
import '../domain/oferta_proveedor.dart';
import 'ofertas_providers.dart';

// Textos y acciones de una oferta del distribuidor (KAN-229): pausar,
// reanudar y publicar con un toque y una confirmación breve.

// "40 cajas", "1 caja", "Sin cupo (0 cajas)" o "Sin cifra".
String textoCupo(int? cajas) => switch (cajas) {
      null => 'Sin cifra',
      0 => 'Sin cupo (0 cajas)',
      1 => '1 caja',
      final n => '${formatearEntero(n)} cajas',
    };

// La acción de un toque según el estado; null si no hay (no se da el caso hoy).
EstadoOferta? siguienteEstado(EstadoOferta e) => switch (e) {
      EstadoOferta.publicada => EstadoOferta.pausada,
      EstadoOferta.pausada || EstadoOferta.borrador => EstadoOferta.publicada,
    };

String textoAccion(OfertaProveedor o) => switch (o.estado) {
      EstadoOferta.publicada => 'Pausar',
      EstadoOferta.pausada => 'Reanudar',
      EstadoOferta.borrador => 'Publicar',
    };

String mensajeCambioEstado(OfertaProveedor antes, EstadoOferta nuevo) => switch ((antes.estado, nuevo)) {
      (_, EstadoOferta.pausada) => '${antes.nombreProducto} quedó pausada: ya no se muestra a los compradores.',
      (EstadoOferta.pausada, EstadoOferta.publicada) => '${antes.nombreProducto} está publicada otra vez.',
      _ => '${antes.nombreProducto} está publicada.',
    };

const avisoRevisionPrecio = 'El precio por unidad supera el tope de la ficha: el equipo de Cotizapp lo revisará.';

// Mensaje para el distribuidor a partir del error del backend. Los conocidos
// se explican en simple; el resto se muestra tal cual lo manda la API.
String mensajeErrorOferta(Failure f) {
  switch (f.code) {
    case 'PRECIO_SOBRE_TOPE':
      final detalle = f.detalle;
      final maximo = detalle is Map ? detalle['precioMaximoPorCaja'] : null;
      return maximo is num
          ? 'Ese precio supera el tope de publicación de la ficha: máximo ${formatearClp(maximo.toInt())} por caja.'
          : 'Ese precio supera el tope de publicación de la ficha.';
    case 'PROVEEDOR_NO_ACTIVO':
      return 'Tu empresa todavía no está aprobada para publicar.';
    case 'OFERTA_NO_ENCONTRADA':
      return 'Esta oferta ya no existe. Actualiza la lista.';
    default:
      return f.message;
  }
}

// Confirmación breve antes de pausar, reanudar o publicar.
Future<bool> confirmarCambioEstado(BuildContext context, OfertaProveedor o) async {
  final nuevo = siguienteEstado(o.estado);
  if (nuevo == null) return false;
  final accion = textoAccion(o);
  final detalle = switch (nuevo) {
    EstadoOferta.pausada =>
      'Deja de mostrarse a los compradores hasta que la reanudes. Los pedidos ya pagados no cambian.',
    _ => 'Se muestra a los compradores a ${formatearPrecioCaja(o.precioCaja, o.unidadesPorCaja)}, '
        'cupo: ${textoCupo(o.cajasDisponibles).toLowerCase()}.',
  };
  final confirmado = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text('¿$accion ${o.nombreProducto}?'),
      content: Text(detalle),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Cancelar')),
        FilledButton(onPressed: () => Navigator.of(context).pop(true), child: Text(accion)),
      ],
    ),
  );
  return confirmado == true;
}

// Aplica el cambio de estado (PATCH /ofertas/:id {estado}). El resultado va
// en un SnackBar, que reemplaza al anterior (pausar varias seguidas no deja
// avisos en cola); si el backend lo rechaza, su mensaje.
Future<void> aplicarCambioEstado(ScaffoldMessengerState mensajero, WidgetRef ref, OfertaProveedor o) async {
  final nuevo = siguienteEstado(o.estado);
  if (nuevo == null) return;
  mensajero.hideCurrentSnackBar();
  try {
    final r = await ref.read(misOfertasProvider.notifier).actualizar(o.id, CambiosOferta.estado(nuevo));
    final ok = mensajeCambioEstado(o, nuevo);
    mensajero.showSnackBar(SnackBar(content: Text(r.revisionPrecio == null ? ok : '$ok $avisoRevisionPrecio')));
  } on Failure catch (f) {
    mensajero.showSnackBar(SnackBar(content: Text(mensajeErrorOferta(f))));
  }
}
