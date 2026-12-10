import 'formatos.dart';

// Precio por mayor (KAN-212): el precio de una oferta es el de UNA CAJA y la
// cantidad del carro va en cajas. El precio por unidad se calcula para
// comparar proveedores con cajas de distinto tamaño. Mismas reglas que el
// backend (precioPorUnidad en packages/domain/src/dtos/oferta.dto.ts).

// Unidades por caja efectivas: null o <= 0 cuentan como 1.
int unidadesDeCaja(int? unidadesPorCaja) =>
    unidadesPorCaja == null || unidadesPorCaja <= 0 ? 1 : unidadesPorCaja;

// 49960 por una caja de 4 -> 12490.
int precioPorUnidadDeCaja(int precioCaja, int? unidadesPorCaja) =>
    (precioCaja / unidadesDeCaja(unidadesPorCaja)).round();

// El mínimo de compra se mide en cajas; sin mínimo (o inválido), 1.
int cajasMinimasDe(int? minimoCompra) => minimoCompra == null || minimoCompra < 1 ? 1 : minimoCompra;

// "por caja (4 un.)"; con caja de 1 o sin dato, "por caja".
String etiquetaCaja(int? unidadesPorCaja) {
  final u = unidadesDeCaja(unidadesPorCaja);
  return u == 1 ? 'por caja' : 'por caja ($u un.)';
}

// "$49.960 por caja (4 un.) · $12.490 c/u"; con caja de 1, "$20.990 por caja".
String formatearPrecioCaja(int precioCaja, int? unidadesPorCaja) {
  final u = unidadesDeCaja(unidadesPorCaja);
  final caja = '${formatearClp(precioCaja)} ${etiquetaCaja(unidadesPorCaja)}';
  return u == 1 ? caja : '$caja · ${formatearClp(precioPorUnidadDeCaja(precioCaja, u))} c/u';
}

// 1 -> "1 caja"; 3 -> "3 cajas".
String cajas(int n) => n == 1 ? '1 caja' : '$n cajas';
