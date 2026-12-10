import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/error/failure.dart';
import '../../../core/format/formatos.dart';
import '../../../core/format/precio_caja.dart';
import '../../../core/theme/app_theme.dart';
import '../domain/oferta_proveedor.dart';
import 'acciones_oferta.dart';
import 'ofertas_providers.dart';

// Límites de actualizarOfertaSchema (packages/domain/src/dtos/oferta.dto.ts).
const precioCajaMaximo = 100000000;
const cupoMaximo = 10000000;

// Abre la hoja para cambiar el precio por caja y el cupo de una oferta. Al
// guardar muestra el resultado en un SnackBar de la pantalla.
Future<void> editarOferta(BuildContext context, OfertaProveedor oferta) async {
  // En el navegador raíz: tapa la barra de pestañas y queda sobre los
  // avisos (SnackBar) del shell, que si no tapaban el botón Guardar.
  final mensajero = ScaffoldMessenger.of(context)..hideCurrentSnackBar();
  final mensaje = await showModalBottomSheet<String>(
    context: context,
    useRootNavigator: true,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) => EditarOfertaSheet(oferta: oferta),
  );
  if (mensaje != null) mensajero.showSnackBar(SnackBar(content: Text(mensaje)));
}

// Validaciones del formulario, puras para poder probarlas sin widgets.
// Devuelven el mensaje de error o null si el valor sirve.
String? validarPrecioCaja(String texto, OfertaProveedor oferta) {
  final precio = int.tryParse(texto.trim());
  if (texto.trim().isEmpty) return 'Ingresa el precio de la caja.';
  if (precio == null || precio < 1) return 'El precio tiene que ser mayor que cero.';
  if (precio > precioCajaMaximo) return 'El precio no puede superar ${formatearClp(precioCajaMaximo)}.';
  // Publicada: el backend la rechazaría (PRECIO_SOBRE_TOPE). Pausada o en
  // borrador sí se guarda, y se abre una revisión.
  if (oferta.estado == EstadoOferta.publicada && oferta.superaTope(precio)) {
    return 'Supera el tope de publicación de la ficha: máximo ${formatearClp(oferta.precioMaximoPorCaja!)} por caja.';
  }
  return null;
}

String? validarCupo(String texto, {required bool sinCifra}) {
  if (sinCifra) return null;
  final cupo = int.tryParse(texto.trim());
  if (texto.trim().isEmpty) return 'Ingresa las cajas o marca "Sin cifra".';
  if (cupo == null || cupo < 0) return 'El cupo es un número de cajas, 0 o más.';
  if (cupo > cupoMaximo) return 'El cupo no puede superar ${formatearEntero(cupoMaximo)} cajas.';
  return null;
}

class EditarOfertaSheet extends ConsumerStatefulWidget {
  const EditarOfertaSheet({super.key, required this.oferta});

  final OfertaProveedor oferta;

  @override
  ConsumerState<EditarOfertaSheet> createState() => _EditarOfertaSheetState();
}

class _EditarOfertaSheetState extends ConsumerState<EditarOfertaSheet> {
  final _form = GlobalKey<FormState>();
  late final _precio = TextEditingController(text: '${widget.oferta.precioCaja}');
  late final _cupo = TextEditingController(text: widget.oferta.cajasDisponibles?.toString() ?? '');
  late bool _sinCifra = widget.oferta.sinCifra;
  bool _guardando = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _precio.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _precio.dispose();
    _cupo.dispose();
    super.dispose();
  }

  // Solo viaja lo que cambió; sin cambios no se llama a la API.
  CambiosOferta _cambios() {
    final o = widget.oferta;
    final precio = int.parse(_precio.text.trim());
    final cupo = _sinCifra ? null : int.parse(_cupo.text.trim());
    return CambiosOferta(
      precioCaja: precio != o.precioCaja ? precio : null,
      cambiaCupo: cupo != o.cajasDisponibles,
      cajasDisponibles: cupo,
    );
  }

  Future<void> _guardar() async {
    setState(() => _error = null);
    if (!_form.currentState!.validate()) return;
    final cambios = _cambios();
    if (cambios.vacio) {
      Navigator.of(context).pop();
      return;
    }
    setState(() => _guardando = true);
    try {
      final r = await ref.read(misOfertasProvider.notifier).actualizar(widget.oferta.id, cambios);
      if (!mounted) return;
      final ok = 'Guardado: ${widget.oferta.nombreProducto}.';
      Navigator.of(context).pop(r.revisionPrecio == null ? ok : '$ok $avisoRevisionPrecio');
    } on Failure catch (f) {
      if (mounted) setState(() => _error = mensajeErrorOferta(f));
    } finally {
      if (mounted) setState(() => _guardando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final o = widget.oferta;
    final textTheme = Theme.of(context).textTheme;
    final precio = int.tryParse(_precio.text.trim());
    final unidades = unidadesDeCaja(o.unidadesPorCaja);
    final maximo = o.precioMaximoPorCaja;
    final ayudaPrecio = [
      if (precio != null && precio > 0 && unidades > 1)
        '${formatearClp(precioPorUnidadDeCaja(precio, unidades))} c/u (caja de $unidades)',
      if (maximo != null) 'máximo para publicar ${formatearClp(maximo)}',
    ].join(' · ');

    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
      child: Form(
        key: _form,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(o.nombreProducto, style: textTheme.titleMedium),
              Text(
                [if (o.formato != null) o.formato!, etiquetaCaja(o.unidadesPorCaja)].join(' · '),
                style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
              ),
              const SizedBox(height: 16),
              TextFormField(
                key: const Key('editar-precio'),
                controller: _precio,
                enabled: !_guardando,
                keyboardType: TextInputType.number,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                decoration: InputDecoration(
                  labelText: 'Precio por caja',
                  prefixText: r'$ ',
                  helperText: ayudaPrecio.isEmpty ? null : ayudaPrecio,
                ),
                validator: (v) => validarPrecioCaja(v ?? '', o),
              ),
              const SizedBox(height: 16),
              TextFormField(
                key: const Key('editar-cupo'),
                controller: _cupo,
                enabled: !_guardando && !_sinCifra,
                keyboardType: TextInputType.number,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                decoration: InputDecoration(
                  labelText: 'Cupo Cotizapp (cajas)',
                  helperText: _sinCifra
                      ? 'Se muestra como disponible, sin número de cajas.'
                      : 'Las cajas que separas para vender por Cotizapp. Cada venta las descuenta.',
                  helperMaxLines: 2,
                ),
                validator: (v) => validarCupo(v ?? '', sinCifra: _sinCifra),
              ),
              SwitchListTile(
                key: const Key('editar-sin-cifra'),
                contentPadding: EdgeInsets.zero,
                title: const Text('Sin cifra'),
                subtitle: const Text('No llevo la cuenta de cajas para Cotizapp.'),
                value: _sinCifra,
                onChanged: _guardando ? null : (v) => setState(() => _sinCifra = v),
              ),
              if (_error != null) ...[
                const SizedBox(height: 4),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.alertaFondo,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(_error!, style: const TextStyle(color: AppColors.alerta, fontWeight: FontWeight.w600)),
                ),
              ],
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _guardando ? null : _guardar,
                child: _guardando
                    ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5))
                    : const Text('Guardar'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
