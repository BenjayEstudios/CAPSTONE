import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/format/formatos.dart';
import '../../../../core/format/precio_caja.dart';
import '../../../../core/theme/app_theme.dart';
import '../../domain/orden.dart';
import '../../domain/venta_proveedor.dart';
import '../ordenes_providers.dart';

// Anular productos de un envío antes de despacharlo (POST
// /proveedor/ventas/:envioId/anular): se eligen las líneas y el motivo; el
// backend devuelve al comprador lo anulado (nota de crédito y devolución en
// la pasarela) y le avisa por correo. Si se anula todo, el envío queda
// cancelado y también se devuelve el despacho.
Future<void> anularProductos(BuildContext context, WidgetRef ref,
    {required Orden orden, required VentaDetalle venta}) async {
  final pedido = await showModalBottomSheet<({List<int> lineas, MotivoAnulacion motivo, String? detalle})>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (context) => _HojaAnular(venta: venta),
  );
  if (pedido == null || !context.mounted) return;
  final mensajero = ScaffoldMessenger.of(context);
  try {
    final r = await ref
        .read(ventasProveedorRepositoryProvider)
        .anular(venta.envioId, lineas: pedido.lineas, motivo: pedido.motivo, detalle: pedido.detalle);
    final productos = pedido.lineas.length == 1 ? '1 producto' : '${pedido.lineas.length} productos';
    mensajero.showSnackBar(SnackBar(
      content: Text([
        '${orden.codigo}: anulaste $productos',
        if (r.monto > 0) 'se devuelven ${formatearClp(r.monto)} al comprador',
        if (r.envioCancelado) 'el envío quedó cancelado',
        if (!r.reembolsoOk) 'el reembolso lo completa el equipo Cotizapp',
      ].join(' · ')),
    ));
  } on Failure catch (f) {
    mensajero.showSnackBar(SnackBar(content: Text(f.message)));
  } finally {
    ref
      ..invalidate(ordenProvider(orden.id))
      ..invalidate(ordenesProvider)
      ..invalidate(resumenVentasProvider);
  }
}

class _HojaAnular extends StatefulWidget {
  const _HojaAnular({required this.venta});

  final VentaDetalle venta;

  @override
  State<_HojaAnular> createState() => _HojaAnularState();
}

class _HojaAnularState extends State<_HojaAnular> {
  final _elegidas = <int>{};
  MotivoAnulacion? _motivo;
  final _detalle = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _detalle.dispose();
    super.dispose();
  }

  void _confirmar() {
    final detalle = _detalle.text.trim();
    final error = _elegidas.isEmpty
        ? 'Elige al menos un producto.'
        : _motivo == null
            ? 'Elige el motivo.'
            : _motivo == MotivoAnulacion.otro && detalle.isEmpty
                ? 'Cuenta el motivo.'
                : null;
    if (error != null) {
      setState(() => _error = error);
      return;
    }
    Navigator.of(context).pop((lineas: _elegidas.toList(), motivo: _motivo!, detalle: detalle.isEmpty ? null : detalle));
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final vigentes = widget.venta.vigentes;
    final monto = vigentes.where((l) => _elegidas.contains(l.id)).fold(0, (s, l) => s + l.totalLinea);
    final todas = _elegidas.length == vigentes.length;
    final devuelve = monto + (todas ? widget.venta.montos.despacho : 0);
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Anular productos', style: textTheme.titleLarge),
              const SizedBox(height: 4),
              Text('Se devuelven al comprador y le avisamos por correo.',
                  style: textTheme.bodyMedium?.copyWith(color: AppColors.textoSuave)),
              const SizedBox(height: 10),
              for (final l in vigentes)
                CheckboxListTile(
                  key: Key('anular-linea-${l.id}'),
                  contentPadding: EdgeInsets.zero,
                  controlAffinity: ListTileControlAffinity.leading,
                  value: _elegidas.contains(l.id),
                  onChanged: (v) => setState(() {
                    v == true ? _elegidas.add(l.id) : _elegidas.remove(l.id);
                    _error = null;
                  }),
                  title: Text('${cajas(l.cantidad)} × ${l.nombreProducto}'),
                  subtitle: Text(formatearClp(l.totalLinea)),
                ),
              const SizedBox(height: 8),
              Text('Motivo', style: textTheme.titleSmall),
              const SizedBox(height: 6),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final m in MotivoAnulacion.values)
                    ChoiceChip(
                      label: Text(m.etiqueta),
                      selected: _motivo == m,
                      onSelected: (_) => setState(() {
                        _motivo = m;
                        _error = null;
                      }),
                    ),
                ],
              ),
              const SizedBox(height: 12),
              TextField(
                key: const Key('anular-detalle'),
                controller: _detalle,
                maxLength: 200,
                decoration: InputDecoration(
                  labelText: _motivo == MotivoAnulacion.otro ? 'Cuenta el motivo' : 'Detalle (opcional)',
                ),
              ),
              if (_elegidas.isNotEmpty) ...[
                Text(
                  'Se devuelven ${formatearClp(devuelve)}${todas ? ' (incluye el despacho: el envío queda cancelado)' : ''}.',
                  style: textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w700, color: AppColors.petroleo),
                ),
                const SizedBox(height: 8),
              ],
              if (_error != null) ...[
                Text(_error!, style: const TextStyle(color: AppColors.alerta, fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
              ],
              FilledButton(
                key: const Key('confirmar-anulacion'),
                style: FilledButton.styleFrom(backgroundColor: AppColors.alerta),
                onPressed: _confirmar,
                child: const Text('Anular y devolver'),
              ),
              const SizedBox(height: 6),
              TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancelar')),
            ],
          ),
        ),
      ),
    );
  }
}
