import 'package:flutter/material.dart';
import '../../../../core/theme/app_theme.dart';

// Ícono y colores de cada categoría raíz del seed, con la paleta Laguna
// (arena, aqua, petróleo, turquesa en rotación, como los círculos del
// diseño). Mientras los productos no tengan imágenes (producto.imagenes es
// NULL, KAN-157) se usan para las tarjetas y la ficha.
typedef VisualCategoria = ({IconData icono, Color fondo, Color tinta});

const _arena = (fondo: AppColors.arena, tinta: AppColors.petroleo);
const _aqua = (fondo: AppColors.aqua, tinta: AppColors.petroleo);
const _petroleo = (fondo: AppColors.petroleo, tinta: AppColors.arena);
const _turquesa = (fondo: AppColors.turquesa, tinta: Colors.white);

VisualCategoria visualCategoria(int? raizId) {
  final (icono, colores) = switch (raizId) {
    1 => (Icons.rice_bowl_outlined, _arena),
    2 => (Icons.local_drink_outlined, _aqua),
    3 => (Icons.kebab_dining_outlined, _petroleo),
    4 => (Icons.eco_outlined, _turquesa),
    5 => (Icons.wine_bar_outlined, _arena),
    6 => (Icons.bakery_dining_outlined, _aqua),
    7 => (Icons.cleaning_services_outlined, _petroleo),
    _ => (Icons.shopping_basket_outlined, _turquesa),
  };
  return (icono: icono, fondo: colores.fondo, tinta: colores.tinta);
}

// Imagen del producto, o el ícono de su categoría sobre su color.
class ImagenProducto extends StatelessWidget {
  const ImagenProducto({super.key, required this.raizId, this.imagenUrl, this.tamano = 66, this.radio = 14});

  final int? raizId;
  final String? imagenUrl;
  final double tamano;
  final double radio;

  @override
  Widget build(BuildContext context) {
    final visual = visualCategoria(raizId);
    final placeholder = Container(
      width: tamano,
      height: tamano,
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(radio), color: visual.fondo),
      child: Icon(visual.icono, color: visual.tinta, size: tamano * 0.46),
    );
    if (imagenUrl == null) return placeholder;
    // contain y no cover: la foto se ve completa (un producto alto, como una
    // botella, ya no sale cortado), sobre fondo blanco.
    return ClipRRect(
      borderRadius: BorderRadius.circular(radio),
      child: ColoredBox(
        color: Colors.white,
        child: Image.network(
          imagenUrl!,
          width: tamano,
          height: tamano,
          fit: BoxFit.contain,
          errorBuilder: (_, __, ___) => placeholder,
        ),
      ),
    );
  }
}
