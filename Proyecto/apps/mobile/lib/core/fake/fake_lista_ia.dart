import 'dart:convert';
import 'dart:typed_data';

import '../format/precio_caja.dart';
import 'fake_backend.dart';
import 'seed.dart';

// Cargar la lista de precios con IA sobre FakeBackend (KAN-236, en la app
// desde el 2026-12-12): POST /ofertas/importar-ia?simular=true|false con las
// reglas de packages/application (importar-ofertas-ia.use-case.ts,
// asociar-producto-lista.ts e importar-ofertas.use-case.ts), sin IA real.
// Igual que IA_EXTRACTOR=falso (packages/infrastructure/src/ia/
// extractor-lista-falso.ts):
// - foto o PDF: no se leen; devuelven siempre la lista de ejemplo
//   (filasListaEjemploFake), con productos del seed de la app;
// - texto pegado: se lee de verdad, sin IA (una fila por línea, columnas
//   separadas por "|", ";", tabulador o coma).
// Lo aplicado cambia FakeBackend.ofertas y stock: lo ve la pestaña Ofertas y
// también el comprador en el catálogo.

const modeloFalsoIA = 'falso';
const _maxBytes = 5 * 1024 * 1024;
const _maxCaracteres = 60000;
const _maxFilas = 200;
// topeSobreReferenciaPct de todas las fichas del seed (catalogo.ts), como en fake_ofertas.dart.
const _topePct = 30;

Map<String, dynamic> _fila(String nombre,
        {String? marca,
        String? formato,
        required int precioCaja,
        int? unidadesPorCaja,
        int? cajasDisponibles,
        String? sku,
        String? ean,
        String confianza = 'alta',
        String? nota}) =>
    {
      'nombre': nombre,
      'marca': marca,
      'formato': formato,
      'precioCaja': precioCaja,
      'unidadesPorCaja': unidadesPorCaja,
      'cajasDisponibles': cajasDisponibles,
      'sku': sku,
      'ean': ean,
      'confianza': confianza,
      'nota': nota,
    };

// La lista de ejemplo de docs/desarrollo/IA-LISTA-DE-PRECIOS.md, con los
// productos del seed de la app (el Spaghetti por EAN es de datos-qa y acá no
// existe: lo reemplaza el azúcar, asociado por SKU). Para Los Andes:
// 3 se actualizan (aceite, leche, azúcar), 2 se crean (crema y mozzarella,
// esta con confianza media) y 1 no está en el catálogo (salsa de soya).
List<Map<String, dynamic>> filasListaEjemploFake() => [
      _fila('Aceite vegetal maravilla',
          marca: 'Belmont', formato: 'Bidón 5 L', precioCaja: 48960, unidadesPorCaja: 4, cajasDisponibles: 35),
      _fila('Leche entera',
          marca: 'Colún', formato: 'Caja 1 L', precioCaja: 12960, unidadesPorCaja: 12, cajasDisponibles: 60),
      _fila('Azúcar granulada',
          marca: 'Iansa',
          formato: 'Saco 25 kg',
          precioCaja: 26990,
          unidadesPorCaja: 1,
          cajasDisponibles: 25,
          sku: 'AZU-0001'),
      _fila('Crema para batir 35% MG',
          marca: 'Soprole', formato: 'Caja 1 L', precioCaja: 63480, unidadesPorCaja: 12, cajasDisponibles: 20),
      _fila('Queso mozzarella en barra',
          marca: 'Soprole',
          formato: 'Barra 1 kg',
          precioCaja: 52740,
          unidadesPorCaja: 6,
          cajasDisponibles: 15,
          confianza: 'media',
          nota: 'Precio por unidad convertido a caja (6 x \$8.790)'),
      _fila('Salsa de soya', marca: 'Kikkoman', formato: 'Bidón 1,9 L', precioCaja: 39900, unidadesPorCaja: 6),
    ];

extension ListaIAFake on FakeBackend {
  // POST /ofertas/importar-ia. Una de tres entradas: texto, archivo (bytes) o
  // filas confirmadas (aplicar sin volver a "leer").
  Map<String, dynamic> importarListaIA(int usuarioId,
      {String? texto,
      Uint8List? archivo,
      String? nombreArchivo,
      List<Map<String, dynamic>>? filas,
      required bool simular}) {
    final proveedorId = _proveedorIA(usuarioId);

    String? modelo;
    final asociadas = <_FilaAsociada>[];
    if (filas == null) {
      final extraidas = archivo != null ? _leerArchivo(archivo, nombreArchivo ?? '') : _leerTexto(texto ?? '');
      modelo = modeloFalsoIA;
      if (extraidas.isEmpty) {
        FakeBackend.error(422, 'LISTA_SIN_FILAS',
            'No se encontraron productos con precio en la lista. Prueba con una foto mas nitida o pega la lista como texto.');
      }
      for (final (i, e) in extraidas.take(_maxFilas).indexed) {
        asociadas.add(_asociar(i + 1, e));
      }
    } else {
      if (filas.isEmpty) FakeBackend.error(400, 'ARCHIVO_VACIO', 'No hay filas para aplicar');
      if (filas.length > _maxFilas) {
        FakeBackend.error(400, 'DEMASIADAS_FILAS', 'El maximo por carga es $_maxFilas filas');
      }
      if (filas.map((f) => f['fila']).toSet().length != filas.length) {
        FakeBackend.error(400, 'VALIDACION', 'Hay numeros de fila repetidos');
      }
      for (final c in filas) {
        final p = seedProductos.where((p) => p.id == c['productoId']).firstOrNull;
        asociadas.add(_FilaAsociada(c['fila'] as int, Map<String, dynamic>.from(c['extraida'] as Map), p,
            p == null ? null : (via: 'confirmada', confianza: c['confianza'] as String? ?? 'alta')));
      }
    }

    // La importación de KAN-227 sobre las filas con producto.
    final vistos = <int, int>{};
    final resultados = <Map<String, dynamic>>[];
    for (final f in asociadas) {
      final comun = {
        'extraida': f.extraida,
        'productoAsociado': f.producto == null ? null : _productoJson(f.producto!),
        'asociacion': f.asociacion == null ? null : {'via': f.asociacion!.via, 'confianza': f.asociacion!.confianza},
        'confianza': f.asociacion == null ? null : _menor(f.extraida['confianza'] as String, f.asociacion!.confianza),
      };
      final p = f.producto;
      if (p == null) {
        resultados.add({
          'fila': f.fila,
          'sku': f.extraida['sku'],
          'ean': f.extraida['ean'],
          'accion': 'no_encontrado',
          'error': {
            'codigo': 'PRODUCTO_NO_ENCONTRADO',
            'mensaje': 'No se encontro un producto parecido en el catalogo de Cotizapp'
          },
          ...comun,
        });
        continue;
      }
      final base = {'fila': f.fila, 'sku': p.sku, 'ean': null, 'producto': p.nombre};
      try {
        final previa = vistos[p.id];
        // Como en la importación de KAN-227: un error de la fila, no de la carga.
        if (previa != null) {
          throw FalloFila('PRODUCTO_REPETIDO_EN_ARCHIVO', 'El producto ya aparece en la fila $previa');
        }
        vistos[p.id] = f.fila;
        final r = _importarFila(proveedorId, p, f.extraida, simular);
        resultados.add({...base, ...r, ...comun});
      } on FalloFila catch (e) {
        resultados.add({
          ...base,
          'accion': 'error',
          'error': {'codigo': e.codigo, 'mensaje': e.mensaje},
          ...comun,
        });
      }
    }

    int cuenta(String a) => resultados.where((r) => r['accion'] == a).length;
    return {
      'simulacion': simular,
      'totalFilas': asociadas.length,
      'resumen': {
        'creadas': cuenta('crear'),
        'actualizadas': cuenta('actualizar'),
        'sinCambios': cuenta('sin_cambios'),
        'errores': cuenta('error'),
        'noEncontradas': cuenta('no_encontrado'),
      },
      'filas': resultados,
      'modelo': modelo,
    };
  }

  // requirePermiso('publicar_precio_stock') + proveedorDeSesion: la empresa
  // en revisión o suspendida recibe 403 antes de "gastar" una lectura.
  int _proveedorIA(int usuarioId) {
    final u = usuario(usuarioId);
    final org = seedOrganizacion(u.organizacionId);
    if (u.rol != 'proveedor' || org.tipo != 'proveedor') {
      FakeBackend.error(403, 'FORBIDDEN', 'No tienes permiso para esto');
    }
    if (org.estado == 'en_revision') FakeBackend.error(403, 'PROVEEDOR_EN_REVISION', 'Tu empresa está en revisión');
    if (org.estado == 'suspendida') FakeBackend.error(403, 'PROVEEDOR_SUSPENDIDO', 'Tu empresa está suspendida');
    return org.id;
  }

  // Una fila asociada, por las reglas de crearFila / actualizarFila de
  // KAN-227. Escribe solo si no es simulación.
  Map<String, dynamic> _importarFila(int proveedorId, SeedProducto p, Map<String, dynamic> e, bool simular) {
    final precio = e['precioCaja'] as num;
    final unidades = e['unidadesPorCaja'] as num?;
    final cajas = e['cajasDisponibles'] as num?;
    if (precio % 1 != 0 || precio < 1 || precio > 100000000) {
      throw FalloFila('VALIDACION', 'precio_caja: debe estar entre 1 y 100.000.000 (vino $precio)');
    }
    if (unidades != null && (unidades % 1 != 0 || unidades < 1 || unidades > 10000)) {
      throw FalloFila('VALIDACION', 'unidades_por_caja: debe estar entre 1 y 10.000 (vino $unidades)');
    }
    if (cajas != null && (cajas % 1 != 0 || cajas < 0 || cajas > 10000000)) {
      throw FalloFila('VALIDACION', 'cajas_disponibles: debe estar entre 0 y 10.000.000 (vino $cajas)');
    }
    final precioCaja = precio.toInt();
    final unidadesNuevas = unidades?.toInt();
    final cajasNuevas = cajas?.toInt();
    final maximo = (p.precioReferencia * (100 + _topePct)) ~/ 100;
    bool sobreTope(int precio, int? unidades) => precio / unidadesDeCaja(unidades) > maximo;
    String errorTope(int? unidades) {
      final u = unidadesDeCaja(unidades);
      return 'El precio por unidad supera el tope de publicacion de la ficha (maximo ${_clp(maximo)} por unidad, '
          '${_clp(maximo * u)} por caja de $u)';
    }

    final existente = ofertas.values.where((o) => o.proveedorId == proveedorId && o.productoId == p.id).firstOrNull;
    if (existente == null) {
      if (seedOrganizacion(proveedorId).estado != 'activa') {
        throw FalloFila('PROVEEDOR_NO_ACTIVO', 'Tu empresa debe estar aprobada para publicar ofertas');
      }
      if (p.estado != 'publicado') {
        throw FalloFila('PRODUCTO_NO_DISPONIBLE', 'El producto no existe o no esta publicado en el catalogo');
      }
      if (sobreTope(precioCaja, unidadesNuevas)) throw FalloFila('PRECIO_SOBRE_TOPE', errorTope(unidadesNuevas));
      final fila = <String, dynamic>{
        'accion': 'crear',
        'estado': 'publicada',
        'cambios': [
          'precio ${_clp(precioCaja)}',
          if (unidadesNuevas != null) '$unidadesNuevas ${unidadesNuevas == 1 ? 'unidad' : 'unidades'} por caja',
          'cajas ${_cajas(cajasNuevas)}',
        ],
      };
      if (!simular) {
        final id = ofertas.keys.fold(0, (m, k) => k > m ? k : m) + 1;
        ofertas[id] = (
          id: id,
          productoId: p.id,
          proveedorId: proveedorId,
          precioUnitario: precioCaja,
          unidadesPorCaja: unidadesNuevas ?? 1,
          cajasIniciales: cajasNuevas ?? 0,
          cajasDisponibles: cajasNuevas ?? 0,
          minimoCompra: 1,
          // VALORES_OFERTA_NUEVA: despacho o retiro, 24 horas.
          plazoHoras: 24,
          modalidadEntrega: 'ambos',
          estado: 'publicada',
        );
        stock[id] = cajasNuevas;
        ofertaActualizadaEn[id] = ahora();
        fila['ofertaId'] = id;
      }
      return fila;
    }

    // Solo lo que la fila trae y es distinto de la oferta actual. Sin cifra
    // de cajas en la lista, el cupo no se toca.
    final textos = <String>[];
    if (precioCaja != existente.precioUnitario) {
      textos.add('precio ${_clp(existente.precioUnitario)} -> ${_clp(precioCaja)}');
    }
    if (unidadesNuevas != null && unidadesNuevas != existente.unidadesPorCaja) {
      textos.add('unidades por caja ${existente.unidadesPorCaja} -> $unidadesNuevas');
    }
    final cupoActual = stock[existente.id];
    if (cajasNuevas != null && cajasNuevas != cupoActual) {
      textos.add('cajas ${_cajas(cupoActual)} -> ${_cajas(cajasNuevas)}');
    }
    if (textos.isEmpty) return {'accion': 'sin_cambios', 'ofertaId': existente.id, 'estado': existente.estado};

    final unidadesFinal = unidadesNuevas ?? existente.unidadesPorCaja;
    final cambiaPorUnidad = precioCaja != existente.precioUnitario || unidadesFinal != existente.unidadesPorCaja;
    final tope = cambiaPorUnidad && sobreTope(precioCaja, unidadesFinal);
    if (tope && existente.estado == 'publicada') throw FalloFila('PRECIO_SOBRE_TOPE', errorTope(unidadesFinal));
    final fila = <String, dynamic>{
      'accion': 'actualizar',
      'ofertaId': existente.id,
      'estado': existente.estado,
      'cambios': textos,
      if (tope) 'revisionPrecio': true,
    };
    if (!simular) {
      final o = existente;
      ofertas[o.id] = (
        id: o.id,
        productoId: o.productoId,
        proveedorId: o.proveedorId,
        precioUnitario: precioCaja,
        unidadesPorCaja: unidadesFinal,
        cajasIniciales: o.cajasIniciales,
        cajasDisponibles: o.cajasDisponibles,
        minimoCompra: o.minimoCompra,
        plazoHoras: o.plazoHoras,
        modalidadEntrega: o.modalidadEntrega,
        estado: o.estado,
      );
      if (cajasNuevas != null) stock[o.id] = cajasNuevas;
      ofertaActualizadaEn[o.id] = ahora();
      if (tope) casosPrecioFueraDeRango[o.id] ??= 100 + casosPrecioFueraDeRango.length + 1;
    }
    return fila;
  }
}

// Error de negocio de una fila: se informa en la fila, no corta la carga.
class FalloFila implements Exception {
  FalloFila(this.codigo, this.mensaje);
  final String codigo;
  final String mensaje;
}

class _FilaAsociada {
  _FilaAsociada(this.fila, this.extraida, this.producto, this.asociacion);
  final int fila;
  final Map<String, dynamic> extraida;
  final SeedProducto? producto;
  final ({String via, String confianza})? asociacion;
}

Map<String, dynamic> _productoJson(SeedProducto p) =>
    {'id': p.id, 'sku': p.sku, 'ean': null, 'nombre': p.nombre, 'marca': p.marca, 'formato': p.formato};

// --------------------------------------------------------------- lectura

// tipoDeArchivoLista + validarArchivo del backend: el tipo por los primeros
// bytes, el tope de 5 MB, y la foto o el PDF devuelven la lista de ejemplo.
List<Map<String, dynamic>> _leerArchivo(Uint8List datos, String nombre) {
  bool empieza(List<int> firma) =>
      datos.length >= firma.length && Iterable<int>.generate(firma.length).every((i) => datos[i] == firma[i]);
  final esImagenOPdf = empieza(const [0xff, 0xd8, 0xff]) ||
      empieza(const [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ||
      empieza(const [0x25, 0x50, 0x44, 0x46, 0x2d]);
  final esTexto = RegExp(r'\.(txt|csv|tsv)$', caseSensitive: false).hasMatch(nombre) && !datos.take(4096).contains(0);
  if (!esImagenOPdf && !esTexto) {
    FakeBackend.error(400, 'ARCHIVO_INVALIDO', 'Sube una foto (JPG o PNG), un PDF, o la lista como .txt o .csv');
  }
  if (esTexto) return _leerTexto(utf8.decode(datos, allowMalformed: true));
  if (datos.isEmpty) FakeBackend.error(400, 'ARCHIVO_VACIO', 'El archivo esta vacio');
  if (datos.length > _maxBytes) {
    FakeBackend.error(
        413, 'ARCHIVO_DEMASIADO_GRANDE', 'El archivo supera 5 MB: usa una foto mas liviana o divide el PDF');
  }
  return filasListaEjemploFake();
}

List<Map<String, dynamic>> _leerTexto(String texto) {
  final t = texto.trim();
  if (t.isEmpty) FakeBackend.error(400, 'ARCHIVO_VACIO', 'La lista esta vacia');
  if (t.length > _maxCaracteres) {
    FakeBackend.error(413, 'LISTA_DEMASIADO_LARGA', 'El texto supera los 60.000 caracteres: dividelo en partes');
  }
  return leerListaTextoFake(t);
}

const _encabezados = {
  'producto': 'nombre',
  'nombre': 'nombre',
  'descripcion': 'nombre',
  'marca': 'marca',
  'formato': 'formato',
  'presentacion': 'formato',
  'precio': 'precioCaja',
  'precio caja': 'precioCaja',
  'precio por caja': 'precioCaja',
  'unidades': 'unidadesPorCaja',
  'unidades por caja': 'unidadesPorCaja',
  'unid caja': 'unidadesPorCaja',
  'un caja': 'unidadesPorCaja',
  'stock': 'cajasDisponibles',
  'cajas': 'cajasDisponibles',
  'cajas disponibles': 'cajasDisponibles',
  'sku': 'sku',
  'codigo': 'sku',
  'ean': 'ean',
  'codigo de barras': 'ean',
};
const _ordenSinEncabezado = ['nombre', 'marca', 'formato', 'precioCaja', 'unidadesPorCaja', 'cajasDisponibles'];

// leerListaTexto del extractor falso, línea por línea.
List<Map<String, dynamic>> leerListaTextoFake(String texto) {
  final lineas = texto
      .split(RegExp(r'\r?\n'))
      .map((l) => l.trim())
      .where((l) => l.isNotEmpty && !RegExp(r'^[-=|+\s]+$').hasMatch(l))
      .toList();
  if (lineas.isEmpty) return [];
  int cuenta(String c) => lineas.where((l) => l.contains(c)).length;
  final candidatos = ['|', ';', '\t']..sort((a, b) => cuenta(b) - cuenta(a));
  final sep = cuenta(candidatos.first) > 0 ? candidatos.first : ',';
  List<String> celdas(String l) => l.split(sep).map((c) => c.trim()).toList();
  final tabla = lineas.where((l) => l.contains(sep)).toList();

  final iEncabezado =
      tabla.indexWhere((l) => celdas(l).where((c) => _encabezados.containsKey(_normalizarEncabezado(c))).length >= 2);
  final columnas = iEncabezado >= 0
      ? celdas(tabla[iEncabezado]).map((c) => _encabezados[_normalizarEncabezado(c)]).toList()
      : _ordenSinEncabezado;
  final datos = iEncabezado >= 0 ? tabla.sublist(iEncabezado + 1) : tabla;

  final filas = <Map<String, dynamic>>[];
  for (final l in datos) {
    final f = _fila('', precioCaja: 0);
    int? precio;
    for (final (i, v) in celdas(l).indexed) {
      if (v.isEmpty || v == '-') continue;
      if (RegExp(r'^\d{8,14}$').hasMatch(v)) {
        f['ean'] = v;
        continue;
      }
      if (RegExp(r'^[A-Za-z]{2,5}-\d{3,6}$').hasMatch(v)) {
        f['sku'] = v.toUpperCase();
        continue;
      }
      final campo = i < columnas.length ? columnas[i] : null;
      switch (campo) {
        case 'precioCaja':
          precio = _monto(v);
        case 'unidadesPorCaja' || 'cajasDisponibles':
          final m = RegExp(r'(\d+)').firstMatch(v);
          f[campo!] = m == null ? null : int.parse(m.group(1)!);
        case 'nombre' || 'marca' || 'formato':
          f[campo!] = v;
      }
    }
    if ((f['nombre'] as String).isEmpty || precio == null) continue;
    f['precioCaja'] = precio;
    if (f['marca'] == null && f['formato'] == null) f['confianza'] = 'media';
    filas.add(f);
  }
  return filas.take(_maxFilas).toList();
}

// "$12.990" / "12990" / "12.990,00" -> 12990. null si no es un monto.
int? _monto(String s) {
  final t = s.replaceAll(RegExp(r'[$\s]'), '').replaceAll(RegExp(r',00$'), '');
  if (!RegExp(r'^\d{1,3}(\.\d{3})+$|^\d+$').hasMatch(t)) return null;
  return int.parse(t.replaceAll('.', ''));
}

String _normalizarEncabezado(String s) => _sinTildes(s).toLowerCase().replaceAll(RegExp(r'[^a-z0-9]+'), ' ').trim();

// ------------------------------------------------------------ asociación

// asociarFila (asociar-producto-lista.ts): EAN o SKU con confianza alta; si
// no, el producto publicado con mejor puntaje (nombre 60 %, marca 25 %,
// formato 15 %) entre los que comparten alguna palabra del nombre (como la
// búsqueda FULLTEXT del backend). alta >= 0,8; media >= 0,6; baja >= 0,4.
_FilaAsociada _asociar(int fila, Map<String, dynamic> e) {
  final publicados = seedProductos.where((p) => p.estado == 'publicado');
  final sku = (e['sku'] as String?)?.trim().toUpperCase();
  if (sku != null && sku.isNotEmpty) {
    final p = publicados.where((p) => p.sku == sku).firstOrNull;
    if (p != null) return _FilaAsociada(fila, e, p, (via: 'sku', confianza: 'alta'));
  }
  final nombre = _palabras(e['nombre'] as String?);
  final ordenados = [
    for (final p in publicados)
      if (_palabras(p.nombre).any(nombre.contains)) (p: p, puntaje: _puntaje(e, p)),
  ]..sort((a, b) {
      final c = b.puntaje.compareTo(a.puntaje);
      return c != 0 ? c : a.p.id.compareTo(b.p.id);
    });
  if (ordenados.isEmpty) return _FilaAsociada(fila, e, null, null);
  final mejor = ordenados.first;
  var nivel = _nivel(mejor.puntaje);
  if (nivel == null) return _FilaAsociada(fila, e, null, null);
  if (ordenados.length > 1 && mejor.puntaje - ordenados[1].puntaje < 0.05) {
    nivel = _niveles[(_niveles.indexOf(nivel) + 1).clamp(0, 2)];
  }
  return _FilaAsociada(fila, e, mejor.p, (via: 'nombre', confianza: nivel));
}

const _niveles = ['alta', 'media', 'baja'];
String? _nivel(double puntaje) => puntaje >= 0.8
    ? 'alta'
    : puntaje >= 0.6
        ? 'media'
        : puntaje >= 0.4
            ? 'baja'
            : null;
String _menor(String a, String b) =>
    _niveles[_niveles.indexOf(a) > _niveles.indexOf(b) ? _niveles.indexOf(a) : _niveles.indexOf(b)];

double _puntaje(Map<String, dynamic> f, SeedProducto p) {
  final nombre = _dice(_palabras(f['nombre'] as String?), _palabras(p.nombre));
  final mf = _marcaClave(f['marca'] as String?), mp = _marcaClave(p.marca);
  final marca = mf.isEmpty || mp.isEmpty ? 0.5 : (mf == mp ? 1.0 : 0.0);
  final formato = f['formato'] == null ? 0.5 : _dice(_palabras(f['formato'] as String?), _palabras(p.formato));
  return 0.6 * nombre + 0.25 * marca + 0.15 * formato;
}

const _palabrasVacias = {
  'de',
  'del',
  'la',
  'las',
  'el',
  'los',
  'en',
  'con',
  'para',
  'por',
  'y',
  'x',
  'un',
  'una',
  'sin'
};

Set<String> _palabras(String? s) {
  if (s == null) return {};
  return _sinTildes(s)
      .toLowerCase()
      .replaceAllMapped(RegExp(r'(\d),(\d)'), (m) => '${m[1]}.${m[2]}')
      .split(RegExp(r'[^a-z0-9.]+'))
      .map((t) => t.replaceAll(RegExp(r'^\.+|\.+$'), ''))
      .where((t) => RegExp(r'^\d').hasMatch(t) ? t.isNotEmpty : t.length >= 2 && !_palabrasVacias.contains(t))
      .map((t) => t.length >= 5 && t.endsWith('es')
          ? t.substring(0, t.length - 2)
          : t.length >= 4 && t.endsWith('s')
              ? t.substring(0, t.length - 1)
              : t)
      .toSet();
}

double _dice(Set<String> a, Set<String> b) {
  if (a.isEmpty || b.isEmpty) return 0;
  return 2 * a.where(b.contains).length / (a.length + b.length);
}

String _marcaClave(String? s) => s == null ? '' : _sinTildes(s).toLowerCase().replaceAll(RegExp(r'[^a-z0-9]'), '');

String _sinTildes(String s) {
  const con = 'áéíóúüñÁÉÍÓÚÜÑ';
  const sin = 'aeiouunAEIOUUN';
  final b = StringBuffer();
  for (final ch in s.split('')) {
    final i = con.indexOf(ch);
    b.write(i >= 0 ? sin[i] : ch);
  }
  return b.toString();
}

String _clp(int n) => '\$${n.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => '.')}';
String _cajas(int? n) =>
    n == null ? 'sin cifra' : n.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => '.');
