import '../../features/auth/domain/perfil.dart';
import '../../features/ordenes/domain/orden.dart';

// Paths de go_router en un solo lugar, para no repetir strings sueltos en
// cada context.go(). Cada perfil vive bajo su propio prefijo, así el
// redirect puede impedir que un comprador entre a /proveedor/* y viceversa.
abstract final class Rutas {
  static const splash = '/';
  static const login = '/login';
  static const conexion = '/conexion';
  // "¿Olvidaste tu contraseña?" (pública, como el login).
  static const recuperarClave = '/recuperar-clave';

  static const comprador = '/comprador';
  static const compradorCatalogo = '/comprador/catalogo';
  static const compradorCarro = '/comprador/carro';
  static const checkout = '/comprador/carro/checkout';
  static const compradorPedidos = '/comprador/pedidos';
  static const compradorCuenta = '/comprador/cuenta';
  static const compradorPerfil = '/comprador/cuenta/perfil';
  static const compradorClave = '/comprador/cuenta/clave';

  static const proveedor = '/proveedor';
  static const proveedorOrdenes = '/proveedor/ordenes';
  static const proveedorOfertas = '/proveedor/ofertas';
  // Cargar la lista de precios con IA (KAN-236; en la app desde el
  // 2026-12-12). La foto, el PDF o el modo texto viajan como extra.
  static const proveedorListaIA = '/proveedor/ofertas/lista-ia';
  // Reseñas cuelga del Resumen (KAN-229 le dio su pestaña a Ofertas).
  static const proveedorCalificaciones = '/proveedor/calificaciones';
  static const proveedorAlertas = '/proveedor/alertas';
  static const proveedorCuenta = '/proveedor/cuenta';
  static const proveedorPerfil = '/proveedor/cuenta/perfil';
  static const proveedorClave = '/proveedor/cuenta/clave';
  // Documentos de la empresa y liquidaciones cuelgan de Alertas, donde se
  // avisa de un documento rechazado o por vencer y de lo que hay por cobrar.
  static const proveedorDocumentos = '/proveedor/alertas/documentos';
  static const proveedorLiquidaciones = '/proveedor/alertas/liquidaciones';
  // Distribuidor con la organización en revisión (KAN-259): fuera del shell
  // y del prefijo /proveedor, es lo único que ve hasta que lo aprueben.
  static const enRevision = '/en-revision';

  // Listado / búsqueda del catálogo (KAN-127/128). buscar=true abre con el
  // teclado en el campo de búsqueda.
  static String catalogo({int? categoriaId, String? texto, bool buscar = false}) => Uri(
        path: compradorCatalogo,
        queryParameters: {
          if (categoriaId != null) 'categoriaId': '$categoriaId',
          if (texto != null && texto.isNotEmpty) 'q': texto,
          if (buscar) 'buscar': '1',
        },
      ).toString().replaceAll(RegExp(r'\?$'), '');

  // Ficha con comparador (KAN-129). origen alimenta la analítica del
  // proveedor (catalogo | busqueda | directo).
  static String producto(int id, {String origen = 'directo'}) => '/comprador/producto/$id?origen=$origen';

  // Detalle de un pedido del comprador (KAN-132).
  static String pedido(int id) => '$compradorPedidos/$id';

  // Pasarela simulada del fake (KAN-131): pantalla completa, fuera del shell.
  static String pasarela(int ordenId, {required MedioPago medio}) =>
      '/comprador/pasarela/$ordenId?medio=${medio.codigo}';

  // Resultado del pago: confirmación con el folio o reintento.
  static String resultadoPago(int ordenId, {String? error}) => Uri(
        path: '$compradorPedidos/$ordenId/pago',
        queryParameters: {if (error != null) 'error': error},
      ).toString().replaceAll(RegExp(r'\?$'), '');

  // Detalle de una orden del distribuidor (KAN-136).
  static String ordenProveedor(int id) => '$proveedorOrdenes/$id';

  // Ruta con la ubicación a retomar después de restaurar la sesión o de
  // ingresar (enlaces profundos, ver redireccion.dart).
  static String conDestino(String ruta, String destino) =>
      Uri(path: ruta, queryParameters: {'destino': destino}).toString();

  // Enlace profundo a una ruta de la app (esquema registrado en
  // AndroidManifest.xml). Flutter entrega a go_router solo el path, así que
  // el host "app" es de relleno.
  static String enlace(String ruta) => 'cotizapp://app$ruta';

  static String perfilDe(Perfil perfil) => perfil == Perfil.comprador ? compradorPerfil : proveedorPerfil;
  static String claveDe(Perfil perfil) => perfil == Perfil.comprador ? compradorClave : proveedorClave;

  static String inicioDe(Perfil perfil) => switch (perfil) {
        Perfil.comprador => comprador,
        Perfil.proveedor => proveedor,
      };
}
