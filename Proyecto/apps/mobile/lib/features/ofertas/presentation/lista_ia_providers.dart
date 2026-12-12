import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/error/failure.dart';
import '../../alertas/presentation/alertas_providers.dart';
import '../data/selector_archivo_dispositivo.dart';
import '../domain/lista_ia.dart';
import 'ofertas_providers.dart';

// Cargar la lista con IA desde la app (KAN-236 en la web; en la app desde el
// 2026-12-12). El flujo es el de la web (cargar-lista-ia.component.ts):
// elegir la lista -> leer y simular (no guarda nada) -> revisar fila a fila y
// desmarcar -> aplicar solo las marcadas (sin volver a llamar a la IA) ->
// resumen y Mis ofertas recargada.

final selectorArchivoListaIAProvider = Provider<SelectorArchivoListaIA>((ref) => SelectorArchivoDispositivo());

enum FaseListaIA { eligiendo, leyendo, revisando, aplicando, aplicada }

class EstadoListaIA {
  const EstadoListaIA({
    this.fase = FaseListaIA.eligiendo,
    this.archivo,
    this.modoTexto = false,
    this.simulacion,
    this.aplicado,
    this.marcadas = const {},
    this.error,
  });

  final FaseListaIA fase;
  // La foto o el PDF elegido (null en modo texto o si todavía no hay).
  final ArchivoListaIA? archivo;
  final bool modoTexto;
  // La última simulación (simular=true).
  final ResultadoImportacionIA? simulacion;
  // Lo que respondió al aplicar (simular=false).
  final ResultadoImportacionIA? aplicado;
  // Número de las filas marcadas para aplicar.
  final Set<int> marcadas;
  final String? error;

  List<FilaImportacionIA> get aplicables => simulacion?.aplicables ?? const [];
  List<FilaImportacionIA> get seleccionadas => [
        for (final f in aplicables)
          if (marcadas.contains(f.fila)) f
      ];
  bool get puedeAplicar => fase == FaseListaIA.revisando && seleccionadas.isNotEmpty;

  // Lo que se leyó y no se guardó: desmarcado, sin cambios o no encontrado.
  int get omitidas {
    final s = simulacion, a = aplicado;
    if (s == null || a == null) return 0;
    return s.totalFilas - a.resumen.creadas - a.resumen.actualizadas - a.resumen.errores;
  }

  EstadoListaIA copiar({
    FaseListaIA? fase,
    ArchivoListaIA? archivo,
    bool borrarArchivo = false,
    bool? modoTexto,
    ResultadoImportacionIA? simulacion,
    bool borrarSimulacion = false,
    ResultadoImportacionIA? aplicado,
    bool borrarAplicado = false,
    Set<int>? marcadas,
    String? error,
    bool borrarError = false,
  }) =>
      EstadoListaIA(
        fase: fase ?? this.fase,
        archivo: borrarArchivo ? null : archivo ?? this.archivo,
        modoTexto: modoTexto ?? this.modoTexto,
        simulacion: borrarSimulacion ? null : simulacion ?? this.simulacion,
        aplicado: borrarAplicado ? null : aplicado ?? this.aplicado,
        marcadas: marcadas ?? this.marcadas,
        error: borrarError ? null : error ?? this.error,
      );
}

// El argumento es la lista con que se abrió la pantalla (la foto o el PDF ya
// elegido, o TextoListaIA para pegar el texto).
class CargaListaIAController extends AutoDisposeFamilyNotifier<EstadoListaIA, EntradaListaIA?> {
  @override
  EstadoListaIA build(EntradaListaIA? inicial) => switch (inicial) {
        ArchivoListaIA a => EstadoListaIA(archivo: a, error: _errorDeTamano(a)),
        TextoListaIA() => const EstadoListaIA(modoTexto: true),
        null => const EstadoListaIA(),
      };

  // El tope del backend se revisa antes de subir: no gasta datos ni una
  // lectura del límite.
  static String? _errorDeTamano(ArchivoListaIA a) => a.tamano > maxBytesListaIA ? mensajeArchivoGrande : null;

  void usarArchivo(ArchivoListaIA a) => state = EstadoListaIA(archivo: a, error: _errorDeTamano(a));

  void usarTexto() => state = const EstadoListaIA(modoTexto: true);

  void mostrarError(String mensaje) => state = state.copiar(error: mensaje);

  // Lee y simula. texto: el pegado, en modo texto.
  Future<void> leer({String? texto}) async {
    final s = state;
    if (s.fase == FaseListaIA.leyendo || s.fase == FaseListaIA.aplicando) return;
    final EntradaListaIA entrada;
    if (s.modoTexto) {
      final t = texto?.trim() ?? '';
      if (t.isEmpty) return;
      if (t.length > maxCaracteresListaIA) {
        state = s.copiar(error: 'El texto supera los 60.000 caracteres: divídelo en partes.');
        return;
      }
      entrada = TextoListaIA(t);
    } else {
      final a = s.archivo;
      if (a == null || _errorDeTamano(a) != null) return;
      entrada = a;
    }
    state = s.copiar(fase: FaseListaIA.leyendo, borrarError: true, borrarSimulacion: true, borrarAplicado: true);
    try {
      final r = await ref.read(ofertasRepositoryProvider).leerListaConIA(entrada);
      // Se proponen las filas aplicables, salvo las de confianza baja: esas
      // las marca el distribuidor si las revisa (igual que la web).
      state = state.copiar(
        fase: FaseListaIA.revisando,
        simulacion: r,
        marcadas: {
          for (final f in r.aplicables)
            if (f.confianza != NivelConfianza.baja) f.fila
        },
      );
    } catch (e) {
      state = state.copiar(fase: FaseListaIA.eligiendo, error: mensajeErrorListaIA(e));
    }
  }

  void alternar(int fila) {
    if (state.fase != FaseListaIA.revisando) return;
    final m = {...state.marcadas};
    if (!m.remove(fila)) m.add(fila);
    state = state.copiar(marcadas: m);
  }

  void marcarTodas(bool marcar) {
    if (state.fase != FaseListaIA.revisando) return;
    state = state.copiar(marcadas: marcar ? {for (final f in state.aplicables) f.fila} : {});
  }

  Future<void> aplicar() async {
    final s = state;
    if (!s.puedeAplicar) return;
    final filas = [for (final f in s.seleccionadas) FilaConfirmadaIA.de(f)];
    state = s.copiar(fase: FaseListaIA.aplicando, borrarError: true);
    try {
      final r = await ref.read(ofertasRepositoryProvider).aplicarListaConIA(filas);
      state = state.copiar(fase: FaseListaIA.aplicada, aplicado: r);
      // Mis ofertas y las alertas (stock bajo, precio sobre la competencia)
      // dependen de los precios y cupos que se acaban de cambiar.
      ref.invalidate(misOfertasProvider);
      ref.invalidate(alertasProveedorProvider);
    } catch (e) {
      state = state.copiar(fase: FaseListaIA.revisando, error: mensajeErrorListaIA(e));
    }
  }

  // "Cargar otra lista": vuelve a elegir, sin la lista anterior.
  void reiniciar() => state = const EstadoListaIA();
}

final cargaListaIAProvider = NotifierProvider.autoDispose
    .family<CargaListaIAController, EstadoListaIA, EntradaListaIA?>(CargaListaIAController.new);

const mensajeIANoConfigurada =
    'La carga con IA no está configurada en este entorno. Puedes subir tus precios con "Importar desde Excel" en el panel web.';
const mensajeArchivoGrande = 'El archivo supera el tamaño máximo (5 MB). Saca la foto de nuevo o divide el PDF.';
const mensajeListaIlegible = 'No encontramos productos con precio en la lista. Prueba con una foto más nítida, '
    'con buena luz y la lista completa en el cuadro, o pega la lista como texto.';

// Mensaje para un error de toda la carga (no de una fila), como
// mensajeErrorIA de la web. Los códigos son los del backend
// (importar-ofertas-ia.use-case.ts, rate-limit.ts, auth.ts).
String mensajeErrorListaIA(Object e) {
  if (e is! Failure) return 'No pudimos leer la lista. Revisa tu conexión e inténtalo de nuevo.';
  final status = e is ServerFailure ? e.status : null;
  switch (e.code) {
    case 'IA_NO_CONFIGURADA':
      return mensajeIANoConfigurada;
    case 'RATE_LIMIT':
      return 'Llegaste al límite de lecturas con IA por ahora. Intenta de nuevo en unos minutos.';
    case 'ARCHIVO_DEMASIADO_GRANDE' || 'FST_REQ_FILE_TOO_LARGE':
      return mensajeArchivoGrande;
    case 'LISTA_DEMASIADO_LARGA':
      return 'El texto supera los 60.000 caracteres: divídelo en partes.';
    case 'LISTA_SIN_FILAS' || 'IA_RECHAZO':
      return mensajeListaIlegible;
    case 'ARCHIVO_INVALIDO':
      return 'Sube una foto (JPG o PNG) o un PDF de tu lista.';
    case 'ARCHIVO_VACIO':
      return 'La lista está vacía.';
    case 'PROVEEDOR_EN_REVISION':
      return 'Tu empresa está en revisión: podrás cargar tu lista de precios cuando Cotizapp la apruebe.';
    case 'PROVEEDOR_SUSPENDIDO':
      return 'Tu empresa está suspendida: no puedes cargar listas de precios por ahora.';
  }
  return switch (e) {
    ServerFailure() when status == 503 => mensajeIANoConfigurada,
    ServerFailure() when status == 429 =>
      'Llegaste al límite de lecturas con IA por ahora. Intenta de nuevo en unos minutos.',
    ServerFailure() when status == 413 => mensajeArchivoGrande,
    ServerFailure() when status == 504 =>
      'La lectura tardó demasiado. Prueba con una lista más corta o una foto más nítida.',
    NetworkFailure(tiempoAgotado: true) =>
      'La lectura tardó demasiado. Prueba con una lista más corta o una foto más nítida.',
    ForbiddenFailure() => 'Tu usuario no tiene permiso para publicar precios y stock.',
    _ => e.message,
  };
}
