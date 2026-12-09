import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/format/formatos.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/marca.dart';
import '../../domain/categoria.dart';
import '../../domain/producto.dart';
import '../catalogo_providers.dart';
import 'visual_categoria.dart';

// Fila del listado / búsqueda / destacados (diseño Laguna): imagen, nombre,
// precio desde y proveedores, la píldora arena con el ahorro y, si se pasa
// onAgregar, el botón "+" que agrega la oferta más barata al carro.
class ProductoCard extends ConsumerWidget {
  const ProductoCard({super.key, required this.producto, required this.onTap, this.onAgregar});

  final ProductoResumen producto;
  final VoidCallback onTap;
  final VoidCallback? onAgregar;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final porUnidad = ref.watch(verPrecioPorUnidadProvider);
    final raiz = ref.watch(categoriasProvider).valueOrNull?.raizDe(producto.categoriaId)?.id;
    final precioUnidad = producto.precioDesdePorUnidad;
    // Precio por unidad (la caja de cada proveedor puede traer distinto número, KAN-212);
    // con el toggle, por kg / L.
    final precio = porUnidad && precioUnidad != null
        ? formatearPrecioPorUnidad(precioUnidad, producto.unidad.abreviatura)
        : '${formatearClp(producto.precioPorUnidadDesde)} c/u';
    final proveedores = producto.cantidadOfertas == 1 ? '1 proveedor' : '${producto.cantidadOfertas} proveedores';
    final detalle = [if (producto.marca != null) producto.marca!, if (producto.formato != null) producto.formato!];

    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Ink(
          decoration: decoracionTarjeta(),
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              ImagenProducto(raizId: raiz, imagenUrl: producto.imagenUrl),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      producto.nombre,
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, height: 1.25),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                    if (detalle.isNotEmpty)
                      Text(
                        detalle.join(' · '),
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.textoSuave),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    const SizedBox(height: 2),
                    Text.rich(
                      TextSpan(
                        text: 'desde ',
                        children: [
                          TextSpan(
                            text: precio,
                            style:
                                const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.petroleo),
                          ),
                          TextSpan(text: ' · $proveedores'),
                          if (producto.plazoMinHoras != null)
                            // Espacio duro: que "24 h" no se parta en dos líneas.
                            TextSpan(text: ' · ${formatearPlazo(producto.plazoMinHoras!).replaceAll(' ', '\u00A0')}'),
                        ],
                      ),
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textoSuave),
                    ),
                    if (producto.diferencia > 0) ...[
                      const SizedBox(height: 6),
                      _Pildora(texto: 'Ahorras hasta ${formatearClp(producto.diferencia)} c/u'),
                    ],
                  ],
                ),
              ),
              const SizedBox(width: 8),
              if (onAgregar != null)
                IconButton.filled(
                  onPressed: onAgregar,
                  tooltip: 'Agregar ${producto.nombre} al carro',
                  style: IconButton.styleFrom(
                    backgroundColor: AppColors.turquesa,
                    foregroundColor: Colors.white,
                    fixedSize: const Size.square(44),
                  ),
                  icon: const Icon(Icons.add_rounded),
                )
              else
                const Icon(Icons.chevron_right_rounded, color: AppColors.textoSuave),
            ],
          ),
        ),
      ),
    );
  }
}

class _Pildora extends StatelessWidget {
  const _Pildora({required this.texto});

  final String texto;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
      decoration: BoxDecoration(color: AppColors.arena, borderRadius: BorderRadius.circular(999)),
      child: Text(
        texto,
        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.petroleo),
        overflow: TextOverflow.ellipsis,
      ),
    );
  }
}
