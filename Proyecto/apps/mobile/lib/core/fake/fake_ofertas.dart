import '../format/precio_caja.dart';
import 'fake_backend.dart';
import 'seed.dart';

// Ofertas del distribuidor sobre FakeBackend (KAN-229): GET /ofertas y
// PATCH /ofertas/:id con las reglas de packages/application
// (ofertas.use-cases.ts): solo las de la organización de la sesión (una
// ajena es 404), estados borrador -> publicada <-> pausada, tope de
// publicación por unidad y validación de actualizarOfertaSchema. Los
// cambios quedan en FakeBackend.ofertas y stock, que lee el comprador.

// topeSobreReferenciaPct de todas las fichas del seed (catalogo.ts).
const topeSobreReferenciaPctSeed = 30;

// Fecha de alta de las ofertas del seed: todas iguales, así el orden cae en
// el id (desc), como en una base recién sembrada.
final _altaSeed = DateTime.utc(2026, 9, 1, 12);

extension OfertasProveedorFake on FakeBackend {
  // requirePermiso('publicar_precio_stock') + proveedorDeSesion.
  int _proveedorDeSesion(int usuarioId) {
    final u = usuario(usuarioId);
    if (u.rol != 'proveedor') FakeBackend.error(403, 'FORBIDDEN', 'No tienes permiso para esto');
    final org = seedOrganizacion(u.organizacionId);
    if (org.tipo != 'proveedor') {
      FakeBackend.error(403, 'SOLO_PROVEEDORES', 'Solo un proveedor puede gestionar ofertas');
    }
    return org.id;
  }

  SeedOferta _miOferta(int proveedorId, int id) {
    final o = ofertas[id];
    if (o == null || o.proveedorId != proveedorId) FakeBackend.error(404, 'OFERTA_NO_ENCONTRADA', 'La oferta no existe');
    return o;
  }

  // GET /ofertas?estado&q&pagina&tamano
  Map<String, dynamic> listarMisOfertas(int usuarioId, Map<String, dynamic> query) {
    final proveedorId = _proveedorDeSesion(usuarioId);
    final estado = query['estado'] as String?;
    final q = (query['q'] as String?)?.trim();
    final pagina = query['pagina'] as int? ?? 1;
    final tamano = query['tamano'] as int? ?? 20;
    if (estado != null && !const ['borrador', 'publicada', 'pausada'].contains(estado)) {
      FakeBackend.error(400, 'VALIDACION', 'estado: Invalid enum value');
    }
    if (pagina < 1 || tamano < 1 || tamano > 100) {
      FakeBackend.error(400, 'VALIDACION', 'tamano: Number must be less than or equal to 100');
    }
    final texto = q == null || q.isEmpty ? null : _normalizar(q);
    final todas = ofertas.values.where((o) => o.proveedorId == proveedorId).where((o) => estado == null || o.estado == estado).where((o) {
      if (texto == null) return true;
      final p = _producto(o.productoId);
      return _normalizar(p.nombre).contains(texto) || _normalizar(p.sku).contains(texto);
    }).toList()
      ..sort((a, b) {
        final c = _actualizada(b.id).compareTo(_actualizada(a.id));
        return c != 0 ? c : b.id.compareTo(a.id);
      });
    return {
      'items': [for (final o in todas.skip((pagina - 1) * tamano).take(tamano)) _ofertaJson(o)],
      'total': todas.length,
      'pagina': pagina,
      'tamano': tamano,
    };
  }

  // PATCH /ofertas/:id. 200 {oferta, revisionPrecio}.
  Map<String, dynamic> actualizarOferta(int usuarioId, int id, Map<String, dynamic> body) {
    final proveedorId = _proveedorDeSesion(usuarioId);
    final antes = _miOferta(proveedorId, id);

    // actualizarOfertaSchema (las claves desconocidas se ignoran, como zod).
    final errores = <String>[];
    final precio = body['precioUnitario'];
    if (precio != null && (precio is! int || precio < 1 || precio > 100000000)) {
      errores.add('precioUnitario: debe ser un entero entre 1 y 100000000');
    }
    final cambiaCupo = body.containsKey('cajasDisponibles');
    final cajas = body['cajasDisponibles'];
    if (cajas != null && (cajas is! int || cajas < 0 || cajas > 10000000)) {
      errores.add('cajasDisponibles: debe ser un entero entre 0 y 10000000');
    }
    final estado = body['estado'];
    if (estado != null && estado != 'publicada' && estado != 'pausada') {
      errores.add("estado: Invalid enum value. Expected 'publicada' | 'pausada'");
    }
    final motivo = body['motivo'];
    if (motivo != null && (motivo is! String || motivo.trim().isEmpty || motivo.trim().length > 120)) {
      errores.add('motivo: debe tener entre 1 y 120 caracteres');
    }
    if (precio == null && !cambiaCupo && estado == null) errores.add('(raiz): Indica al menos un campo a modificar');
    if (errores.isNotEmpty) FakeBackend.error(400, 'VALIDACION', errores.join('; '));

    if (estado == 'publicada' && seedOrganizacion(proveedorId).estado != 'activa') {
      FakeBackend.error(409, 'PROVEEDOR_NO_ACTIVO', 'Tu empresa debe estar aprobada para publicar ofertas');
    }

    final precioCaja = precio as int? ?? antes.precioUnitario;
    final cambiaPrecio = precioCaja != antes.precioUnitario;
    final estadoFinal = estado as String? ?? antes.estado;
    final producto = _producto(antes.productoId);
    final maximo = (producto.precioReferencia * (100 + topeSobreReferenciaPctSeed)) ~/ 100;
    final unidades = unidadesDeCaja(antes.unidadesPorCaja);
    final sobreTope = precioCaja / unidades > maximo;
    // Publicar, o cambiar el precio de una publicada: no puede quedar sobre el tope.
    if ((cambiaPrecio || estado == 'publicada') && estadoFinal == 'publicada' && sobreTope) {
      FakeBackend.error(
        409,
        'PRECIO_SOBRE_TOPE',
        'El precio por unidad supera el tope de publicacion de la ficha (maximo ${_clp(maximo)} por unidad, '
            '${_clp(maximo * unidades)} por caja de $unidades)',
        {
          'precioMaximo': maximo,
          'precioReferencia': producto.precioReferencia,
          'topePct': topeSobreReferenciaPctSeed,
          'precioPorUnidad': precioPorUnidadDeCaja(precioCaja, unidades),
          'unidadesPorCaja': unidades,
          'precioMaximoPorCaja': maximo * unidades,
        },
      );
    }

    ofertas[id] = (
      id: antes.id,
      productoId: antes.productoId,
      proveedorId: antes.proveedorId,
      precioUnitario: precioCaja,
      unidadesPorCaja: antes.unidadesPorCaja,
      cajasIniciales: antes.cajasIniciales,
      cajasDisponibles: antes.cajasDisponibles,
      minimoCompra: antes.minimoCompra,
      plazoHoras: antes.plazoHoras,
      modalidadEntrega: antes.modalidadEntrega,
      estado: estadoFinal,
    );
    if (cambiaCupo) stock[id] = cajas as int?;
    ofertaActualizadaEn[id] = ahora();

    // Sobre el tope en borrador o pausada: se guarda y se abre (o reutiliza)
    // un caso de moderación precio_fuera_rango.
    Map<String, dynamic>? revision;
    if (cambiaPrecio && sobreTope) {
      final casoId = casosPrecioFueraDeRango[id] ??= 100 + casosPrecioFueraDeRango.length + 1;
      revision = {
        'casoId': casoId,
        'precioReferencia': producto.precioReferencia,
        'topePct': topeSobreReferenciaPctSeed,
        'precioMaximo': maximo,
        'precioPorUnidad': precioPorUnidadDeCaja(precioCaja, unidades),
        'precioMaximoPorCaja': maximo * unidades,
      };
    }
    return {'oferta': _ofertaJson(ofertas[id]!), 'revisionPrecio': revision};
  }

  DateTime _actualizada(int id) => ofertaActualizadaEn[id] ?? _altaSeed;

  // OfertaProveedorDto (packages/domain/src/dtos/oferta.dto.ts).
  Map<String, dynamic> _ofertaJson(SeedOferta o) {
    final p = _producto(o.productoId);
    return {
      'id': o.id,
      'productoId': o.productoId,
      'proveedorId': o.proveedorId,
      'precioUnitario': o.precioUnitario,
      'precioPorUnidad': precioPorUnidadDeCaja(o.precioUnitario, o.unidadesPorCaja),
      'unidadesPorCaja': o.unidadesPorCaja,
      'cajasDisponibles': stock[o.id],
      'cajasIniciales': o.cajasIniciales,
      'minimoCompra': o.minimoCompra,
      'plazoHoras': o.plazoHoras,
      'modalidadEntrega': o.modalidadEntrega,
      'notasCliente': null,
      'estado': o.estado,
      'actualizadaEn': FakeBackend.iso(_actualizada(o.id)),
      'producto': {
        'id': p.id,
        'sku': p.sku,
        'nombre': p.nombre,
        'formato': p.formato,
        'unidad': p.unidad,
        'contenido': p.contenido,
        'precioReferencia': p.precioReferencia,
        'topeSobreReferenciaPct': topeSobreReferenciaPctSeed,
      },
    };
  }
}

SeedProducto _producto(int id) => seedProductos.firstWhere((p) => p.id == id);

String _clp(int n) => '\$${n.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => '.')}';

// Como la colación de MySQL: sin distinguir mayúsculas ni tildes.
String _normalizar(String s) {
  const conTilde = 'áéíóúüñ';
  const sinTilde = 'aeiouun';
  final buffer = StringBuffer();
  for (final ch in s.toLowerCase().split('')) {
    final i = conTilde.indexOf(ch);
    buffer.write(i >= 0 ? sinTilde[i] : ch);
  }
  return buffer.toString();
}
