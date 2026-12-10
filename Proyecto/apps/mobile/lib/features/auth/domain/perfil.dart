// Los dos perfiles que atiende la app. El resto de los roles del sistema
// (admin_general, editor_catalogo, soporte) usan apps/admin-site.
enum Perfil {
  comprador('Comprador'),
  proveedor('Distribuidor');

  const Perfil(this.etiqueta);
  final String etiqueta;

  // Según el tipo de la organización del usuario (organizacion.tipo), que es
  // lo que chequea el backend (exigirCliente, proveedor en órdenes y
  // liquidaciones), y no según el código de rol: un rol nuevo creado desde
  // el admin para un cliente sigue entrando como comprador. Las
  // organizaciones internas usan apps/admin-site.
  static Perfil? desdeOrganizacion(String tipo) => switch (tipo) {
        'cliente' => Perfil.comprador,
        'proveedor' => Perfil.proveedor,
        _ => null,
      };
}
