// POST /auth/login. Devuelve el JSON de API_CONTRACT.md:
// {"token": "...", "usuario": {"id", "nombre", "email", "rol",
//  "organizacion": {"id", "nombre", "tipo", "estado"}}}
abstract interface class AuthDatasource {
  Future<Map<String, dynamic>> login({required String email, required String clave});

  // GET /auth/me con el token de la sesión: valida que siga vigente.
  // null = no hay a quién preguntar (fakes: la sesión del seed no expira).
  Future<Map<String, dynamic>?> yo(String token);
}
