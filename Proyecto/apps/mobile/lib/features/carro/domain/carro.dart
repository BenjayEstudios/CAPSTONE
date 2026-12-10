import '../../../core/format/precio_caja.dart';
import '../../catalogo/domain/producto.dart';

// Ítem tal como lo guarda y devuelve GET/PUT /carro (detalleItems en
// carro.use-cases.ts). cantidad en cajas; precioVisto es el precio que vio
// el cliente al agregarlo (si cambió, el checkout lo rechaza con
// PRECIO_CAMBIO).
class ItemCarro {
  const ItemCarro({
    required this.ofertaId,
    required this.cantidad,
    required this.precioVisto,
    this.precioActual,
    this.productoId,
    this.nombreProducto,
    this.formato,
    this.proveedorId,
    this.disponible = true,
    this.cajasDisponibles,
    this.unidadesPorCaja,
    this.minimoCompra,
  });

  final int ofertaId;
  final int cantidad;
  final int precioVisto;
  final int? precioActual;
  final int? productoId;
  final String? nombreProducto;
  final String? formato;
  final int? proveedorId;
  final bool disponible;
  final int? cajasDisponibles;
  // Aditivos de GET /carro (KAN-212): null si el backend no los manda.
  final int? unidadesPorCaja;
  final int? minimoCompra;

  bool get precioCambio => precioActual != null && precioActual != precioVisto;
  // Precio de una caja (cantidad va en cajas).
  int get precio => precioActual ?? precioVisto;
  int get total => precio * cantidad;
}

// Línea del carro con lo que hace falta para mostrarla: los datos de la
// oferta y del producto salen de la ficha del catálogo.
class LineaCarro {
  const LineaCarro({required this.item, this.oferta, this.producto});

  final ItemCarro item;
  final OfertaProducto? oferta;
  final ProductoDetalle? producto;

  String get nombre => item.nombreProducto ?? producto?.nombre ?? 'Producto ${item.productoId ?? ''}';

  // Unidades por caja: las del carro o, si no vienen, las de la oferta.
  int? get unidadesPorCaja => item.unidadesPorCaja ?? oferta?.unidadesPorCaja;

  // Precio de una unidad de la caja.
  int get precioPorUnidad => precioPorUnidadDeCaja(item.precio, unidadesPorCaja);

  // El mínimo de compra se mide en cajas (KAN-212): el backend exige
  // cantidad >= minimoCompra (planificarOrden).
  int get cantidadMinima => cajasMinimasDe(item.minimoCompra ?? oferta?.minimoCompra);

  int? get cantidadMaxima => item.cajasDisponibles ?? oferta?.cajasDisponibles;

  // Pide más de lo que hay: el checkout lo rechazaría con SIN_STOCK.
  bool get excedeStock => cantidadMaxima != null && item.cantidad > cantidadMaxima!;

  // Lo que se ahorra frente al proveedor más caro del mismo producto,
  // comparando por unidad (las cajas pueden ser de distinto tamaño).
  int get ahorro {
    final max = producto?.precioMaximo;
    if (max == null || max <= precioPorUnidad) return 0;
    return (max - precioPorUnidad) * unidadesDeCaja(unidadesPorCaja) * item.cantidad;
  }
}

// Un proveedor dentro del carro: será un envío de la orden.
class GrupoCarro {
  const GrupoCarro({required this.proveedorId, required this.proveedor, required this.lineas});

  final int proveedorId;
  final ProveedorOferta? proveedor;
  final List<LineaCarro> lineas;

  String get nombre => proveedor?.nombre ?? 'Proveedor $proveedorId';
  int get subtotal => lineas.fold(0, (s, l) => s + l.item.total);

  // Plazo del envío = el mayor de sus ofertas (planificarOrden).
  int? get plazoHoras {
    final plazos = lineas.map((l) => l.oferta?.plazoHoras).whereType<int>();
    return plazos.isEmpty ? null : plazos.reduce((a, b) => a > b ? a : b);
  }

  // Estimado con la tarifa de despacho del proveedor; el monto final lo
  // calcula el backend al confirmar según la dirección (cobertura).
  int get despachoEstimado {
    final p = proveedor;
    if (p == null || p.costoDespacho == null) return 0;
    if (p.despachoGratisDesde != null && subtotal >= p.despachoGratisDesde!) return 0;
    return p.costoDespacho!;
  }

  // Cuánto falta para el despacho gratis (null si ya aplica o no hay umbral).
  int? get faltaParaGratis {
    final umbral = proveedor?.despachoGratisDesde;
    if (umbral == null || subtotal >= umbral) return null;
    return umbral - subtotal;
  }
}

class CarroDetallado {
  const CarroDetallado({required this.grupos});

  static const vacio = CarroDetallado(grupos: []);

  final List<GrupoCarro> grupos;

  List<LineaCarro> get lineas => [for (final g in grupos) ...g.lineas];
  List<ItemCarro> get items => [for (final l in lineas) l.item];
  bool get estaVacio => lineas.isEmpty;
  int get cantidadLineas => lineas.length;
  int get unidades => items.fold(0, (s, i) => s + i.cantidad);
  int get subtotal => grupos.fold(0, (s, g) => s + g.subtotal);
  int get despachos => grupos.fold(0, (s, g) => s + g.despachoEstimado);
  int get ahorro => lineas.fold(0, (s, l) => s + l.ahorro);
  int get total => subtotal + despachos;
  bool get hayPreciosCambiados => items.any((i) => i.precioCambio);
  bool get hayNoDisponibles => items.any((i) => !i.disponible);
  bool get haySinStock => lineas.any((l) => l.excedeStock);

  // Lo que el backend rechazaría al confirmar: mejor resolverlo en el carro.
  bool get listoParaPagar => !estaVacio && !hayPreciosCambiados && !hayNoDisponibles && !haySinStock;
}
