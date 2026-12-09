import '../../../core/format/precio_caja.dart';
import 'atribucion_imagen.dart';
export 'atribucion_imagen.dart';

// Unidad de medida del contenido (enum unidad de la tabla producto): permite
// comparar precio por kg / L / unidad entre formatos distintos.
enum Unidad {
  kg('kg'),
  litro('L'),
  unidad('un');

  const Unidad(this.abreviatura);
  final String abreviatura;

  static Unidad desdeCodigo(String codigo) => switch (codigo) {
        'kg' => Unidad.kg,
        'L' => Unidad.litro,
        _ => Unidad.unidad,
      };
}

// Fila del listado / búsqueda: la ficha más el rango de precios de sus
// ofertas publicadas.
class ProductoResumen {
  const ProductoResumen({
    required this.id,
    required this.sku,
    required this.nombre,
    required this.marca,
    required this.formato,
    required this.contenido,
    required this.unidad,
    required this.categoriaId,
    required this.imagenUrl,
    required this.precioDesde,
    required this.precioHasta,
    int? precioPorUnidadDesde,
    int? precioPorUnidadHasta,
    required this.cantidadOfertas,
    required this.plazoMinHoras,
  })  : precioPorUnidadDesde = precioPorUnidadDesde ?? precioDesde,
        precioPorUnidadHasta = precioPorUnidadHasta ?? precioHasta;

  final int id;
  final String sku;
  final String nombre;
  final String? marca;
  final String? formato;
  final double? contenido;
  final Unidad unidad;
  final int categoriaId;
  final String? imagenUrl;
  // Rango del precio por caja (oferta.precioUnitario, KAN-212).
  final int precioDesde;
  final int precioHasta;
  // Rango del precio por unidad (precio de la caja / unidades por caja):
  // es lo que se compara entre proveedores, porque las cajas pueden ser de
  // distinto tamaño. Si el backend no lo manda, se usa el de la caja.
  final int precioPorUnidadDesde;
  final int precioPorUnidadHasta;
  final int cantidadOfertas;
  final int? plazoMinHoras;

  // Lo que se ahorra por unidad eligiendo la oferta más barata en vez de la más cara.
  int get diferencia => precioPorUnidadHasta - precioPorUnidadDesde;

  // Precio más bajo por kg / L / unidad de contenido (null si falta el contenido).
  int? get precioDesdePorUnidad => precioPorMedida(precioPorUnidadDesde, contenido);
}

class PaginaProductos {
  const PaginaProductos({required this.items, required this.total});

  final List<ProductoResumen> items;
  final int total;
}

class ResumenCalificacion {
  const ResumenCalificacion({required this.promedio, required this.cantidad});

  // null si el proveedor aún no tiene calificaciones.
  final double? promedio;
  final int cantidad;
}

class ProveedorOferta {
  const ProveedorOferta({
    required this.id,
    required this.nombre,
    required this.calificacion,
    required this.entregasATiempoPct,
    required this.despachoGratisDesde,
    required this.costoDespacho,
  });

  final int id;
  final String nombre;
  final ResumenCalificacion calificacion;
  final double? entregasATiempoPct;
  final int? despachoGratisDesde;
  final int? costoDespacho;
}

enum ModalidadEntrega {
  despacho,
  retiro,
  ambos;

  static ModalidadEntrega desdeCodigo(String codigo) => switch (codigo) {
        'retiro' => ModalidadEntrega.retiro,
        'ambos' => ModalidadEntrega.ambos,
        _ => ModalidadEntrega.despacho,
      };

  String get etiqueta => switch (this) {
        ModalidadEntrega.despacho => 'Despacho',
        ModalidadEntrega.retiro => 'Retiro en bodega',
        ModalidadEntrega.ambos => 'Despacho o retiro',
      };
}

// Una fila del comparador: lo que vende un proveedor para este producto.
class OfertaProducto {
  const OfertaProducto({
    required this.id,
    required this.precioUnitario,
    required this.unidadesPorCaja,
    required this.cajasDisponibles,
    required this.minimoCompra,
    required this.plazoHoras,
    required this.modalidad,
    required this.notasCliente,
    required this.proveedor,
  });

  final int id;
  // Precio de UNA CAJA (el formato mayorista, KAN-212). La cantidad del carro va en cajas.
  final int precioUnitario;
  final int? unidadesPorCaja;
  final int? cajasDisponibles;
  final int? minimoCompra;
  final int? plazoHoras;
  final ModalidadEntrega modalidad;
  final String? notasCliente;
  final ProveedorOferta proveedor;

  // Unidades que trae la caja (null o 0 cuentan como 1).
  int get unidades => unidadesDeCaja(unidadesPorCaja);

  // Precio de una unidad de la caja: lo que se compara entre proveedores.
  int get precioPorUnidad => precioPorUnidadDeCaja(precioUnitario, unidadesPorCaja);

  // Mínimo de compra en cajas (KAN-212): al menos 1.
  int get cajasMinimas => cajasMinimasDe(minimoCompra);
}

class CategoriaProducto {
  const CategoriaProducto({required this.id, required this.nombre, this.padreNombre});

  final int id;
  final String nombre;
  final String? padreNombre;
}

// Ficha completa con sus ofertas publicadas (GET /productos/:id).
class ProductoDetalle {
  const ProductoDetalle({
    required this.id,
    required this.sku,
    required this.nombre,
    required this.marca,
    required this.formato,
    required this.contenido,
    required this.unidad,
    required this.descripcion,
    required this.imagenUrl,
    required this.categoria,
    required this.precioReferencia,
    required this.ofertas,
    this.atribucionImagen,
  });

  final int id;
  final String sku;
  final String nombre;
  final String? marca;
  final String? formato;
  final double? contenido;
  final Unidad unidad;
  final String? descripcion;
  final String? imagenUrl;
  final CategoriaProducto categoria;
  final int? precioReferencia;
  final List<OfertaProducto> ofertas;
  // Origen y licencia de la foto si no es propia (KAN-222).
  final AtribucionImagen? atribucionImagen;

  // Precio por unidad más bajo y más alto entre las ofertas (no por caja:
  // dos proveedores pueden vender cajas de distinto tamaño).
  int? get precioMinimo =>
      ofertas.isEmpty ? null : ofertas.map((o) => o.precioPorUnidad).reduce((a, b) => a < b ? a : b);
  int? get precioMaximo =>
      ofertas.isEmpty ? null : ofertas.map((o) => o.precioPorUnidad).reduce((a, b) => a > b ? a : b);

  // La oferta con el precio por unidad más bajo (desempate: caja más barata).
  OfertaProducto? get ofertaMasBarata {
    if (ofertas.isEmpty) return null;
    return ([...ofertas]..sort(compararPorPrecioUnidad)).first;
  }
}

// Orden del comparador por precio: precio por unidad, luego caja, luego id.
int compararPorPrecioUnidad(OfertaProducto a, OfertaProducto b) {
  final c = (a.precioUnitario / a.unidades).compareTo(b.precioUnitario / b.unidades);
  if (c != 0) return c;
  final d = a.precioUnitario.compareTo(b.precioUnitario);
  return d != 0 ? d : a.id.compareTo(b.id);
}

// Precio por kg / L / unidad de contenido a partir del precio de UNA unidad:
// 12490 por un bidón de 5 L -> 2498 ($/L).
int? precioPorMedida(int precioUnidad, double? contenido) {
  if (contenido == null || contenido <= 0) return null;
  return (precioUnidad / contenido).round();
}
