import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/error/failure.dart';
import '../../../core/network/api_client.dart';
import '../domain/sesion.dart';
import 'auth_providers.dart';

// Estado global de autenticación. El router escucha este provider para
// decidir a dónde redirigir (ver core/router/redireccion.dart):
// - loading: restaurando la sesión guardada (splash).
// - data(null): sin sesión (login).
// - data(sesion): navegación según sesion.perfil.
class SesionController extends AsyncNotifier<Sesion?> {
  // La sesión guardada se restaura al tiro (la app abre aunque no haya red)
  // y después se valida con GET /auth/me: si el token expiró (el JWT dura
  // 8 h) se vuelve al login en vez de fallar en el primer request.
  @override
  Future<Sesion?> build() async {
    // El cliente HTTP lee el token y avisa los 401 por enlaceSesionProvider
    // (ver api_client.dart: leer este provider desde ahí sería un ciclo).
    final enlace = ref.read(enlaceSesionProvider)..alExpirar = expirar;
    listenSelf((_, siguiente) => enlace.token = siguiente.valueOrNull?.token);
    final sesion = await ref.watch(authRepositoryProvider).sesionGuardada();
    if (sesion != null) Future(() => _validar(sesion));
    return sesion;
  }

  Future<void> _validar(Sesion guardada) async {
    try {
      final actualizada = await ref.read(authRepositoryProvider).validar(guardada);
      if (actualizada != null && state.valueOrNull?.token == guardada.token) state = AsyncData(actualizada);
    } on UnauthorizedFailure {
      if (state.valueOrNull?.token == guardada.token) await cerrarSesion();
    } on Failure {
      // Sin red o el servidor falló: se sigue con la sesión guardada.
    }
  }

  // No pasa el estado a loading: la pantalla de login maneja su propio
  // spinner, y así el router no salta al splash mientras tanto. Los Failure
  // se propagan para que el login muestre el mensaje.
  Future<void> iniciarSesion({required String email, required String clave}) async {
    final sesion = await ref.read(authRepositoryProvider).iniciarSesion(email: email, clave: clave);
    state = AsyncData(sesion);
  }

  Future<void> cerrarSesion() async {
    await ref.read(authRepositoryProvider).cerrarSesion();
    state = const AsyncData(null);
  }

  // "Mi perfil" cambió el nombre: se refleja al tiro en los encabezados. Lo
  // guardado en el dispositivo se pone al día en el próximo GET /auth/me.
  void renombrar(String nombre) {
    final s = state.valueOrNull;
    if (s == null || s.usuario.nombre == nombre) return;
    final u = s.usuario;
    state = AsyncData(Sesion(
      token: s.token,
      perfil: s.perfil,
      usuario: UsuarioSesion(id: u.id, nombre: nombre, email: u.email, rol: u.rol, organizacion: u.organizacion),
    ));
  }

  // La API respondió 401 a un request con token: el JWT expiró o se
  // revocó. Se descarta la sesión y el router vuelve al login.
  Future<void> expirar() async {
    if (state.valueOrNull == null) return;
    await cerrarSesion();
  }
}

final sesionProvider = AsyncNotifierProvider<SesionController, Sesion?>(SesionController.new);
