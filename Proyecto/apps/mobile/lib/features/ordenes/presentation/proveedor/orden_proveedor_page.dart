import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/format/formatos.dart';
import '../../../../core/format/precio_caja.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/estado_views.dart';
import '../../domain/orden.dart';
import '../../domain/venta_proveedor.dart';
import '../estado_chip.dart';
import '../ordenes_providers.dart';
import '../cliente/seguimiento_courier.dart';
import 'anular_productos_sheet.dart';
import 'avanzar_envio.dart';

// Detalle de una orden para el distribuidor (KAN-136; ampliado el
// 2026-12-12 con GET /proveedor/ventas/:envioId): qué preparar, para quién
// y cómo contactarlo, dónde entregar, cuánto recibe, los productos anulados
// con su motivo, la calificación del comprador y el historial. Antes de
// despachar puede anular productos (sin stock, dañado, error de precio).
class OrdenProveedorPage extends ConsumerWidget {
  const OrdenProveedorPage({super.key, required this.ordenId});

  final int ordenId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detalle = ref.watch(detalleOrdenProveedorProvider(ordenId));
    return Scaffold(
      appBar: AppBar(title: Text(detalle.valueOrNull?.orden.codigo ?? 'Orden')),
      body: AsyncValueView(
        value: detalle,
        mantenerAlRecargar: true,
        onReintentar: () => ref.invalidate(ordenProvider(ordenId)),
        data: (d) => RefreshIndicator(
          onRefresh: () => ref.refresh(ordenProvider(ordenId).future),
          child: _Contenido(orden: d.orden, venta: d.venta),
        ),
      ),
    );
  }
}

class _Contenido extends ConsumerWidget {
  const _Contenido({required this.orden, required this.venta});

  final Orden orden;
  final VentaDetalle? venta;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final o = orden;
    final v = venta;
    final textTheme = Theme.of(context).textTheme;
    final e = o.envios.single;
    final siguiente = e.estado.siguiente(esRetiro: e.esRetiro);
    final suave = textTheme.bodySmall?.copyWith(color: AppColors.textoSuave);
    Widget fila(String a, String b, {bool fuerte = false, Color? color}) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child: Row(children: [
            Expanded(child: Text(a, style: fuerte ? textTheme.titleSmall : null)),
            Text(b,
                style: (fuerte ? textTheme.titleSmall ?? const TextStyle() : const TextStyle())
                    .copyWith(color: color, fontWeight: fuerte ? FontWeight.w800 : null)),
          ]),
        );

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(children: [
                  Expanded(child: Text(o.clienteOrganizacion ?? 'Cliente', style: textTheme.titleMedium)),
                  EstadoChip.envio(e.estado),
                ]),
                if (o.clienteNombre != null) Text(o.clienteNombre!, style: textTheme.bodySmall),
                if (v?.contacto case final c?) ...[
                  if (c.email != null) Text(c.email!, style: suave),
                  if (c.telefono != null) Text(c.telefono!, style: suave),
                ],
                const SizedBox(height: 8),
                Text('Pagada el ${formatearFechaHora(o.pagadoEn ?? o.creadaEn)}', style: suave),
                Text(
                  e.esRetiro
                      ? 'Retira en ${e.puntoRetiro?.nombre ?? 'tu bodega'}'
                      : 'Despachar a ${o.direccion == null ? (o.comuna ?? '-') : '${o.direccion!.texto}, ${o.direccion!.comuna}'}',
                  style: suave,
                ),
                if (o.direccion?.referencia != null)
                  Text(o.direccion!.referencia!, style: textTheme.bodySmall?.copyWith(fontStyle: FontStyle.italic)),
                if (e.plazoHoras != null) Text('Plazo comprometido: ${formatearPlazo(e.plazoHoras!)}', style: suave),
                // Código del courier del envío despachado (KAN-215).
                SeguimientoCourier(envio: e),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text('Qué preparar', style: textTheme.titleSmall),
                const SizedBox(height: 8),
                if (v == null)
                  for (final l in e.lineas)
                    fila('${cajas(l.cantidad)} × ${l.nombreProducto}${l.formato == null ? '' : ' · ${l.formato}'}',
                        formatearClp(l.totalLinea))
                else
                  for (final l in v.lineas) _LineaVentaView(linea: l),
                const Divider(height: 20),
                fila('Productos', formatearClp(v?.montos.productos ?? e.subtotal)),
                if (v != null && v.montos.anulado > 0)
                  fila('Anulado (se devuelve al comprador)', '-${formatearClp(v.montos.anulado)}', color: AppColors.alerta),
                fila('Despacho', formatearClp(v?.montos.despacho ?? e.costoDespacho)),
                if (v != null)
                  ...[
                    fila('Comisión Cotizapp', '-${formatearClp(v.montos.comision)}'),
                    const Divider(height: 20),
                    fila('Recibes', formatearClp(v.montos.recibes), fuerte: true),
                  ]
                else if (e.montoALiquidar != null) ...[
                  fila('Comisión Cotizapp', '-${formatearClp(e.montoEnvio - e.montoALiquidar!)}'),
                  const Divider(height: 20),
                  fila('Recibes', formatearClp(e.montoALiquidar!), fuerte: true),
                ],
                if (v != null && v.puedeAnular && v.vigentes.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  OutlinedButton.icon(
                    key: const Key('anular-productos'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.alerta,
                      side: const BorderSide(color: AppColors.alerta, width: 1.5),
                    ),
                    onPressed: () => anularProductos(context, ref, orden: o, venta: v),
                    icon: const Icon(Icons.remove_shopping_cart_outlined),
                    label: const Text('Anular productos'),
                  ),
                  const SizedBox(height: 4),
                  Text('Si te falta un producto o llegó dañado, anúlalo antes de despachar: se le devuelve al comprador.',
                      style: suave),
                ],
              ],
            ),
          ),
        ),
        if (v?.calificacion case final c?) ...[
          const SizedBox(height: 12),
          _CalificacionView(calificacion: c),
        ],
        if (siguiente != null) ...[
          const SizedBox(height: 16),
          FilledButton.icon(
            onPressed: () => avanzarEnvio(context, ref, o, e),
            icon: const Icon(Icons.arrow_forward_rounded),
            label: Text(accionAvanzar(siguiente)),
          ),
        ],
        if (v != null && v.historial.isNotEmpty) ...[
          const SizedBox(height: 20),
          Text('Historial', style: textTheme.titleMedium),
          const SizedBox(height: 8),
          for (final h in v.historial.reversed) _EventoView(evento: h),
        ],
      ],
    );
  }
}

class _LineaVentaView extends StatelessWidget {
  const _LineaVentaView({required this.linea});

  final LineaVenta linea;

  @override
  Widget build(BuildContext context) {
    final l = linea;
    final anulada = l.anulada;
    final texto = '${cajas(l.cantidad)} × ${l.nombreProducto}${l.formato == null ? '' : ' · ${l.formato}'}';
    final estilo = anulada == null
        ? null
        : const TextStyle(color: AppColors.textoSuave, decoration: TextDecoration.lineThrough);
    return Padding(
      key: Key('linea-${l.id}'),
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            Expanded(child: Text(texto, style: estilo)),
            const SizedBox(width: 8),
            Text(formatearClp(l.totalLinea), style: estilo),
          ]),
          if (anulada != null)
            Text(
              'Anulado: ${anulada.motivo}${anulada.detalle == null ? '' : ' · ${anulada.detalle}'}',
              style: const TextStyle(color: AppColors.alerta, fontSize: 12, fontWeight: FontWeight.w700),
            ),
        ],
      ),
    );
  }
}

class _CalificacionView extends StatelessWidget {
  const _CalificacionView({required this.calificacion});

  final CalificacionVenta calificacion;

  @override
  Widget build(BuildContext context) {
    final c = calificacion;
    final textTheme = Theme.of(context).textTheme;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Calificación del comprador', style: textTheme.titleSmall),
            const SizedBox(height: 6),
            Semantics(
              label: '${c.puntaje} de 5 estrellas',
              excludeSemantics: true,
              child: Row(children: [
                for (var i = 1; i <= 5; i++)
                  Icon(i <= c.puntaje ? Icons.star_rounded : Icons.star_outline_rounded,
                      color: AppColors.estrella, size: 22),
                const SizedBox(width: 6),
                Text('${c.puntaje} de 5', style: const TextStyle(fontWeight: FontWeight.w800)),
              ]),
            ),
            if (c.comentario != null) ...[
              const SizedBox(height: 6),
              Text('"${c.comentario}"', style: textTheme.bodyMedium?.copyWith(fontStyle: FontStyle.italic)),
            ],
          ],
        ),
      ),
    );
  }
}

class _EventoView extends StatelessWidget {
  const _EventoView({required this.evento});

  final EventoVenta evento;

  @override
  Widget build(BuildContext context) {
    final h = evento;
    final icono = switch (h.tipo) {
      'creada' => Icons.receipt_long_outlined,
      'pagada' => Icons.payments_outlined,
      'anulacion' => Icons.remove_shopping_cart_outlined,
      'correo' => Icons.mail_outline_rounded,
      'courier' => Icons.local_shipping_outlined,
      'calificacion' => Icons.star_outline_rounded,
      _ => Icons.sync_alt_rounded,
    };
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icono, size: 18, color: AppColors.turquesa),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(h.texto, style: const TextStyle(fontWeight: FontWeight.w600)),
                Text(
                  [formatearFechaHora(h.fecha), if (h.usuario != null) h.usuario!].join(' · '),
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
