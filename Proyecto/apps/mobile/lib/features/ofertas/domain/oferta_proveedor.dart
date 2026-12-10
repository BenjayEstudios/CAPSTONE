import '../../../core/format/precio_caja.dart';

// Ofertas del distribuidor (KAN-229): lo que publica en el marketplace, una
// por producto. El precio es el de UNA CAJA (KAN-212) y el cupo Cotizapp son
// las cajas que separa para vender por la plataforma (null = disponible sin
// cifra). Ver docs/negocio/INCORPORACION-DE-PROVEEDORES.md.

// Estados de una oferta: borrador -> publicada <-> pausada. Una publicada no
// vuelve a borrador (reglas de packages/application/ofertas.use-cases.ts).
enum EstadoOferta {
  borrador('borrador', 'Borrador'),
  publicada('publicada', 'Publicada'),
  pausada('pausada', 'Pausada');

  const EstadoOferta(this.codigo, this.etiqueta);
  final String codigo;
  final String etiqueta;

  static EstadoOferta desdeCodigo(String codigo) =>
      values.firstWhere((e) => e.codigo == codigo, orElse: () => throw FormatException('estado de oferta: $codigo'));
}

class OfertaProveedor {
  const OfertaProveedor({
    required this.id,
    required this.productoId,
    required this.nombreProducto,
    required this.sku,
    required this.estado,
    required this.precioCaja,
    required this.actualizadaEn,
    this.formato,
    this.imagenUrl,
    this.unidadesPorCaja,
    this.cajasDisponibles,
    this.cajasIniciales,
    this.minimoCompra,
    this.plazoHoras,
    this.precioReferencia,
    this.topeSobreReferenciaPct,
  });

  final int id;
  final int productoId;
  final String nombreProducto;
  final String sku;
  final String? formato;
  // GET /ofertas todavía no trae la foto del producto: queda null y la
  // tarjeta muestra un ícono. Si el backend la agrega (producto.imagenUrl),
  // se usa sin cambiar nada más.
  final String? imagenUrl;
  final EstadoOferta estado;
  // precioUnitario de la API: el precio de una caja.
  final int precioCaja;
  final int? unidadesPorCaja;
  // Cupo Cotizapp en cajas. null = disponible sin cifra.
  final int? cajasDisponibles;
  final int? cajasIniciales;
  final int? minimoCompra;
  final int? plazoHoras;
  // Referencia por unidad de la ficha y tope de publicación sobre ella (%).
  final int? precioReferencia;
  final int? topeSobreReferenciaPct;
  final DateTime actualizadaEn;

  bool get sinCifra => cajasDisponibles == null;
  int get precioPorUnidad => precioPorUnidadDeCaja(precioCaja, unidadesPorCaja);

  // Tope de publicación llevado a la caja: referencia x (1 + tope %) por
  // unidad, como precioMaximoSinRevision del backend. null si la ficha no
  // tiene referencia o tope.
  int? get precioMaximoPorCaja {
    final ref = precioReferencia, tope = topeSobreReferenciaPct;
    if (ref == null || tope == null) return null;
    return (ref * (100 + tope)) ~/ 100 * unidadesDeCaja(unidadesPorCaja);
  }

  // Lo que el backend rechazaría con PRECIO_SOBRE_TOPE si la oferta queda
  // publicada con este precio de caja (se compara el precio por unidad exacto).
  bool superaTope(int precioCaja) {
    final ref = precioReferencia, tope = topeSobreReferenciaPct;
    if (ref == null || tope == null) return false;
    return precioCaja / unidadesDeCaja(unidadesPorCaja) > (ref * (100 + tope)) ~/ 100;
  }
}

class PaginaOfertas {
  const PaginaOfertas({required this.items, required this.total});
  final List<OfertaProveedor> items;
  // Total con el filtro aplicado; puede ser mayor que items.length.
  final int total;
}

// Lo que se manda en PATCH /ofertas/:id. Solo viajan los campos que cambian.
class CambiosOferta {
  const CambiosOferta({this.precioCaja, this.cambiaCupo = false, this.cajasDisponibles, this.estado, this.motivo})
      : assert(estado != EstadoOferta.borrador, 'una oferta no vuelve a borrador');

  const CambiosOferta.estado(EstadoOferta estado) : this(estado: estado);

  final int? precioCaja;
  // El cupo puede pasar a null ("sin cifra"), así que no basta con mirar si
  // cajasDisponibles es null.
  final bool cambiaCupo;
  final int? cajasDisponibles;
  final EstadoOferta? estado;
  final String? motivo;

  bool get vacio => precioCaja == null && !cambiaCupo && estado == null;

  Map<String, dynamic> toJson() => {
        if (precioCaja != null) 'precioUnitario': precioCaja,
        if (cambiaCupo) 'cajasDisponibles': cajasDisponibles,
        if (estado != null) 'estado': estado!.codigo,
        if (motivo != null && motivo!.trim().isNotEmpty) 'motivo': motivo!.trim(),
      };
}

// Respuesta de PATCH: la oferta como quedó y, si el precio por unidad quedó
// sobre el tope en una oferta no publicada, el caso de revisión que se abrió.
class ResultadoCambioOferta {
  const ResultadoCambioOferta({required this.oferta, this.revisionPrecio});
  final OfertaProveedor oferta;
  final RevisionPrecio? revisionPrecio;
}

class RevisionPrecio {
  const RevisionPrecio({required this.casoId, this.precioMaximoPorCaja});
  final int casoId;
  final int? precioMaximoPorCaja;
}
