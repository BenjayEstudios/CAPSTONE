import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/analitica/analitica.dart';
import '../../../core/error/failure.dart';
import '../../../core/format/formatos.dart';
import '../../../core/format/precio_caja.dart';
import '../../../core/router/rutas.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/estado_views.dart';
import '../domain/catalogo_repository.dart';
import '../domain/categoria.dart';
import '../domain/producto.dart';
import '../../carro/presentation/carro_providers.dart';
import 'catalogo_providers.dart';
import 'widgets/atribucion_foto.dart';
import 'widgets/calificacion_view.dart';
import 'widgets/visual_categoria.dart';

// Cómo ordenar el comparador: el cliente compara precio, plazo y
// calificación (descripción del proyecto).
enum OrdenComparador {
  precio('Precio'),
  plazo('Plazo'),
  calificacion('Calificación');

  const OrdenComparador(this.etiqueta);
  final String etiqueta;
}

// Ficha del producto con el comparador de proveedores (KAN-129).
class ProductoPage extends ConsumerStatefulWidget {
  const ProductoPage({super.key, required this.productoId, this.origen = OrigenVista.directo});

  final int productoId;
  final OrigenVista origen;

  @override
  ConsumerState<ProductoPage> createState() => _ProductoPageState();
}

class _ProductoPageState extends ConsumerState<ProductoPage> {
  OrdenComparador _orden = OrdenComparador.precio;

  @override
  void initState() {
    super.initState();
    ref.read(analiticaProvider).vistaProducto(widget.productoId, origen: widget.origen.name);
  }

  @override
  Widget build(BuildContext context) {
    final args = (id: widget.productoId, origen: widget.origen);
    final producto = ref.watch(productoProvider(args));

    return Scaffold(
      appBar: AppBar(title: const Text('Producto')),
      body: AsyncValueView(
        value: producto,
        onReintentar: () => ref.invalidate(productoProvider(args)),
        data: (p) => _contenido(context, p),
      ),
    );
  }

  Widget _contenido(BuildContext context, ProductoDetalle p) {
    final textTheme = Theme.of(context).textTheme;
    final raiz = ref.watch(categoriasProvider).valueOrNull?.raizDe(p.categoria.id)?.id;
    final ofertas = _ordenar(p.ofertas);

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
      children: [
        Center(child: ImagenProducto(raizId: raiz, imagenUrl: p.imagenUrl, tamano: 140, radio: 28)),
        if (p.imagenUrl != null) AtribucionFoto(atribucion: p.atribucionImagen),
        const SizedBox(height: 16),
        Text(
          [if (p.categoria.padreNombre != null) p.categoria.padreNombre!, p.categoria.nombre].join(' › '),
          style: textTheme.labelMedium?.copyWith(color: AppColors.turquesa, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 4),
        Text(p.nombre, style: textTheme.headlineSmall),
        const SizedBox(height: 4),
        Text(
          [if (p.marca != null) p.marca!, if (p.formato != null) p.formato!, 'SKU ${p.sku}'].join(' · '),
          style: textTheme.bodyMedium?.copyWith(color: AppColors.textoSuave),
        ),
        const SizedBox(height: 16),
        if (p.ofertas.isEmpty)
          const VacioView(
            titulo: 'Sin proveedores por ahora',
            mensaje: 'Ningún proveedor tiene este producto publicado en este momento.',
          )
        else ...[
          _ResumenPrecios(producto: p),
          const SizedBox(height: 24),
          Row(
            children: [
              Expanded(
                child: Text(
                  p.ofertas.length == 1 ? '1 proveedor lo vende' : '${p.ofertas.length} proveedores lo venden',
                  style: textTheme.titleMedium,
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            'Puedes mezclar proveedores en el mismo carro y pagar una sola vez.',
            style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
          ),
          const SizedBox(height: 12),
          if (p.ofertas.length > 1) ...[
            SizedBox(
              width: double.infinity,
              child: SegmentedButton<OrdenComparador>(
                showSelectedIcon: false,
                segments: [
                  for (final o in OrdenComparador.values) ButtonSegment(value: o, label: Text(o.etiqueta)),
                ],
                selected: {_orden},
                onSelectionChanged: (sel) => setState(() => _orden = sel.first),
              ),
            ),
            const SizedBox(height: 12),
          ],
          for (final o in ofertas) ...[
            _TarjetaOferta(
              oferta: o,
              producto: p,
              insignias: _insignias(o, p.ofertas),
            ),
            const SizedBox(height: 12),
          ],
        ],
        const SizedBox(height: 12),
        Text('Sobre este producto', style: textTheme.titleMedium),
        const SizedBox(height: 6),
        Text(
          p.descripcion ??
              'Ficha única para todos los proveedores: las diferencias de precio vienen del proveedor, no del producto.',
          style: textTheme.bodyMedium?.copyWith(height: 1.4),
        ),
      ],
    );
  }

  List<OfertaProducto> _ordenar(List<OfertaProducto> ofertas) {
    final lista = [...ofertas];
    switch (_orden) {
      // Por precio por unidad, no por caja: las cajas pueden ser de distinto tamaño (KAN-212).
      case OrdenComparador.precio:
        lista.sort(compararPorPrecioUnidad);
      case OrdenComparador.plazo:
        lista.sort((a, b) {
          final c = (a.plazoHoras ?? 9999).compareTo(b.plazoHoras ?? 9999);
          return c != 0 ? c : compararPorPrecioUnidad(a, b);
        });
      case OrdenComparador.calificacion:
        lista.sort((a, b) {
          final c = (b.proveedor.calificacion.promedio ?? 0).compareTo(a.proveedor.calificacion.promedio ?? 0);
          return c != 0 ? c : compararPorPrecioUnidad(a, b);
        });
    }
    return lista;
  }

  // "Más bajo", "Más rápido", "Mejor calificado": solo si hay con quién
  // comparar y la oferta gana sola (sin empates).
  List<String> _insignias(OfertaProducto o, List<OfertaProducto> todas) {
    if (todas.length < 2) return const [];
    bool unicoMejor<T extends num>(T? Function(OfertaProducto) valor, {required bool menor}) {
      final v = valor(o);
      if (v == null) return false;
      final valores = todas.map(valor).whereType<T>().toList();
      final mejor = valores.reduce((a, b) => (menor ? a < b : a > b) ? a : b);
      return v == mejor && valores.where((x) => x == mejor).length == 1;
    }

    return [
      if (unicoMejor<int>((x) => x.precioPorUnidad, menor: true)) 'Más bajo',
      if (unicoMejor<int>((x) => x.plazoHoras, menor: true)) 'Más rápido',
      if (unicoMejor<double>((x) => x.proveedor.calificacion.promedio, menor: false)) 'Mejor calificado',
    ];
  }
}

class _ResumenPrecios extends ConsumerWidget {
  const _ResumenPrecios({required this.producto});

  final ProductoDetalle producto;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Precios por unidad (la caja de cada proveedor puede traer distinto número).
    final min = producto.precioMinimo!;
    final max = producto.precioMaximo!;
    final barata = producto.ofertaMasBarata!;
    final porMedida = precioPorMedida(min, producto.contenido);

    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: AppColors.degradado,
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Más bajo hoy', style: TextStyle(color: Colors.white70, fontSize: 13)),
                const SizedBox(height: 2),
                Text(
                  '${formatearClp(min)} c/u',
                  style: const TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w800),
                ),
                Text(
                  [
                    '${formatearClp(barata.precioUnitario)} ${etiquetaCaja(barata.unidadesPorCaja)}',
                    if (porMedida != null) formatearPrecioPorUnidad(porMedida, producto.unidad.abreviatura),
                  ].join(' · '),
                  style: const TextStyle(color: Colors.white70),
                ),
              ],
            ),
          ),
          if (max > min)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                color: AppColors.arena,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Column(
                children: [
                  const Text('Ahorras hasta', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
                  Text(formatearClp(max - min), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                  const Text('por unidad', style: TextStyle(fontSize: 11)),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _TarjetaOferta extends ConsumerWidget {
  const _TarjetaOferta({required this.oferta, required this.producto, required this.insignias});

  final OfertaProducto oferta;
  final ProductoDetalle producto;
  final List<String> insignias;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final textTheme = Theme.of(context).textTheme;
    final porMedida = precioPorMedida(oferta.precioPorUnidad, producto.contenido);
    final proveedor = oferta.proveedor;
    final masBajo = insignias.contains('Más bajo');

    return Card(
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: masBajo ? AppColors.turquesa : AppColors.divisor, width: masBajo ? 1.5 : 1),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (insignias.isNotEmpty) ...[
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [for (final i in insignias) _Insignia(texto: i)],
              ),
              const SizedBox(height: 10),
            ],
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(proveedor.nombre, style: textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                      const SizedBox(height: 2),
                      CalificacionView(calificacion: proveedor.calificacion),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Flexible(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      // Precio de la caja (KAN-212) con el precio por unidad al lado.
                      Text(formatearClp(oferta.precioUnitario),
                          style: textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                      Text(
                        etiquetaCaja(oferta.unidadesPorCaja),
                        style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
                      ),
                      Text(
                        [
                          '${formatearClp(oferta.precioPorUnidad)} c/u',
                          if (porMedida != null) formatearPrecioPorUnidad(porMedida, producto.unidad.abreviatura),
                        ].join(' · '),
                        textAlign: TextAlign.end,
                        style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave, fontWeight: FontWeight.w600),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                if (oferta.plazoHoras != null)
                  _Dato(icono: Icons.schedule_rounded, texto: 'Entrega ${formatearPlazo(oferta.plazoHoras!)}'),
                if (oferta.unidadesPorCaja != null)
                  _Dato(icono: Icons.inventory_2_outlined, texto: 'Caja de ${oferta.unidadesPorCaja} un'),
                if (oferta.cajasMinimas > 1)
                  _Dato(icono: Icons.shopping_bag_outlined, texto: 'Mínimo ${oferta.cajasMinimas} cajas'),
                if (oferta.cajasDisponibles != null)
                  _Dato(
                    icono: Icons.check_circle_outline_rounded,
                    texto: oferta.cajasDisponibles! > 0 ? '${oferta.cajasDisponibles} cajas disponibles' : 'Sin stock',
                  ),
              ],
            ),
            const SizedBox(height: 10),
            // Despacho y retiro, cada uno con su costo y si el proveedor lo
            // ofrece (revisión del 2026-12-12: antes era un chip chico).
            EntregaOferta(oferta: oferta),
            if (proveedor.entregasATiempoPct != null && proveedor.entregasATiempoPct! > 0) ...[
              const SizedBox(height: 6),
              Text('${proveedor.entregasATiempoPct!.round()}% de sus entregas llegan a tiempo',
                  style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
            ],
            if (oferta.notasCliente != null) ...[
              const SizedBox(height: 6),
              Text(oferta.notasCliente!, style: textTheme.bodySmall?.copyWith(fontStyle: FontStyle.italic)),
            ],
            const SizedBox(height: 12),
            SizedBox(
                width: double.infinity,
                child: _BotonAgregar(oferta: oferta, productoId: producto.id, destacado: masBajo)),
          ],
        ),
      ),
    );
  }
}

// Agrega la oferta al carro (KAN-130) con la cantidad mínima; si ya está,
// suma. Muestra cuántas hay y un atajo al carro.
class _BotonAgregar extends ConsumerStatefulWidget {
  const _BotonAgregar({required this.oferta, required this.productoId, required this.destacado});

  final OfertaProducto oferta;
  final int productoId;
  final bool destacado;

  @override
  ConsumerState<_BotonAgregar> createState() => _BotonAgregarState();
}

class _BotonAgregarState extends ConsumerState<_BotonAgregar> {
  bool _agregando = false;

  Future<void> _agregar() async {
    setState(() => _agregando = true);
    final mensajero = ScaffoldMessenger.of(context);
    final router = GoRouter.of(context);
    try {
      ref.read(analiticaProvider).clickOferta(widget.productoId, widget.oferta.id);
      await ref.read(carroProvider.notifier).agregar(widget.oferta);
      mensajero
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(
          content: Text('Agregado al carro: ${widget.oferta.proveedor.nombre}'),
          // Sin persist: false, el aviso con acción queda fijo y tapa otras pantallas.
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
      mensajero
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(f.message)));
    } finally {
      if (mounted) setState(() => _agregando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final enCarro =
        ref.watch(carroProvider).valueOrNull?.items.where((i) => i.ofertaId == widget.oferta.id).firstOrNull;
    final icono = _agregando
        ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2))
        : Icon(enCarro == null ? Icons.add_shopping_cart_rounded : Icons.shopping_cart_checkout_rounded);
    final texto = Text(enCarro == null ? 'Agregar al carro' : 'Agregar otra (${enCarro.cantidad} en el carro)');
    final onPressed = _agregando ? null : _agregar;
    return widget.destacado
        ? FilledButton.icon(onPressed: onPressed, icon: icono, label: texto)
        : OutlinedButton.icon(onPressed: onPressed, icon: icono, label: texto);
  }
}

class _Insignia extends StatelessWidget {
  const _Insignia({required this.texto});

  final String texto;

  @override
  Widget build(BuildContext context) {
    final (color, icono) = switch (texto) {
      'Más bajo' => (AppColors.turquesa, Icons.trending_down_rounded),
      'Más rápido' => (AppColors.turquesa, Icons.bolt_rounded),
      _ => (AppColors.estrella, Icons.star_rounded),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icono, size: 14, color: color),
          const SizedBox(width: 4),
          Flexible(
            child: Text(
              texto,
              style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w700),
              overflow: TextOverflow.ellipsis,
            ),
          ),
        ],
      ),
    );
  }
}

class _Dato extends StatelessWidget {
  const _Dato({required this.icono, required this.texto});

  final IconData icono;
  final String texto;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(color: AppColors.superficie, borderRadius: BorderRadius.circular(10)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icono, size: 14, color: AppColors.textoSuave),
          const SizedBox(width: 4),
          Flexible(child: Text(texto, style: const TextStyle(fontSize: 12), overflow: TextOverflow.ellipsis)),
        ],
      ),
    );
  }
}

// Cómo entrega este proveedor: despacho a domicilio (con su costo y desde
// cuánto es gratis) y retiro en bodega (sin costo), con un check o una cruz
// según lo ofrezca. Así se ve de un vistazo, sin abrir el checkout.
class EntregaOferta extends StatelessWidget {
  const EntregaOferta({super.key, required this.oferta});

  final OfertaProducto oferta;

  @override
  Widget build(BuildContext context) {
    final p = oferta.proveedor;
    final despacho = oferta.modalidad != ModalidadEntrega.retiro;
    final retiro = oferta.modalidad != ModalidadEntrega.despacho;
    final detalleDespacho = [
      if (p.costoDespacho != null) p.costoDespacho == 0 ? 'gratis' : formatearClp(p.costoDespacho!),
      if (p.despachoGratisDesde != null) 'gratis desde ${formatearClp(p.despachoGratisDesde!)}',
    ].join(' · ');
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(color: AppColors.superficie, borderRadius: BorderRadius.circular(12)),
      child: Column(
        children: [
          _FilaEntrega(
            icono: Icons.local_shipping_outlined,
            titulo: 'Despacho a domicilio',
            detalle: despacho ? (detalleDespacho.isEmpty ? null : detalleDespacho) : 'No ofrece',
            ofrece: despacho,
          ),
          const SizedBox(height: 6),
          _FilaEntrega(
            icono: Icons.store_mall_directory_outlined,
            titulo: 'Retiro en bodega',
            detalle: retiro ? 'sin costo' : 'No ofrece',
            ofrece: retiro,
          ),
        ],
      ),
    );
  }
}

class _FilaEntrega extends StatelessWidget {
  const _FilaEntrega({required this.icono, required this.titulo, required this.ofrece, this.detalle});

  final IconData icono;
  final String titulo;
  final String? detalle;
  final bool ofrece;

  @override
  Widget build(BuildContext context) {
    final color = ofrece ? AppColors.petroleo : AppColors.textoSuave;
    return Semantics(
      label: '$titulo: ${ofrece ? 'sí' : 'no'}${detalle != null && ofrece ? ', $detalle' : ''}',
      excludeSemantics: true,
      child: Row(
        children: [
          Icon(icono, size: 18, color: color),
          const SizedBox(width: 8),
          Expanded(
            child: Text.rich(
              TextSpan(
                text: titulo,
                style: TextStyle(fontWeight: FontWeight.w700, color: color),
                children: [
                  if (detalle != null)
                    TextSpan(
                        text: ' · $detalle', style: const TextStyle(fontWeight: FontWeight.w500, color: AppColors.textoSuave)),
                ],
              ),
              style: const TextStyle(fontSize: 13),
            ),
          ),
          Icon(ofrece ? Icons.check_circle_rounded : Icons.cancel_outlined,
              size: 18, color: ofrece ? AppColors.exito : AppColors.textoSuave),
        ],
      ),
    );
  }
}
