import { Routes } from "@angular/router";
import { invitadoGuard, proveedorEnRevisionGuard, proveedorGuard, sesionGuard } from "./core/auth/guards";

// Rutas del ecommerce. Regla de KAN-97: todo lo del catalogo se navega sin
// cuenta; lo que compra o muestra datos propios (checkout, pedidos) lleva
// sesionGuard.
export const routes: Routes = [
  {
    // Portada = tienda (2026-12-12, "tienda en portada"): categorias a la
    // izquierda, carruseles y el catalogo, con una franja delgada de
    // bienvenida arriba que enlaza a /como-funciona.
    path: "",
    pathMatch: "full",
    loadComponent: () => import("./features/tienda/tienda.component").then((m) => m.TiendaComponent),
    title: "Cotizapp · Compra a distribuidores comparando precios"
  },
  {
    // /tienda fue la home de productos hasta que paso a ser la portada: se
    // redirige a / (conserva los query params) para no romper enlaces
    // guardados ni dejar dos URL con la misma pantalla.
    path: "tienda",
    pathMatch: "full",
    redirectTo: ""
  },
  {
    // La bienvenida que era / (KAN-89), tal cual: propuesta, como funciona,
    // para compradores y distribuidores, y mayor diferencia de precio hoy.
    path: "como-funciona",
    loadComponent: () => import("./features/como-funciona/como-funciona.component").then((m) => m.ComoFuncionaComponent),
    title: "Cómo funciona · Cotizapp"
  },
  {
    path: "catalogo",
    loadComponent: () => import("./features/catalogo/catalogo.component").then((m) => m.CatalogoComponent),
    title: "Catálogo · Cotizapp"
  },
  {
    path: "buscar",
    loadComponent: () => import("./features/catalogo/busqueda.component").then((m) => m.BusquedaComponent),
    title: "Buscar · Cotizapp"
  },
  {
    path: "producto/:id",
    loadComponent: () => import("./features/producto/producto.component").then((m) => m.ProductoComponent),
    title: "Producto · Cotizapp"
  },
  {
    path: "carro",
    canActivate: [sesionGuard],
    loadComponent: () => import("./features/carro/carro.component").then((m) => m.CarroComponent),
    title: "Carro · Cotizapp"
  },
  {
    path: "checkout",
    pathMatch: "full",
    canActivate: [sesionGuard],
    loadComponent: () => import("./features/checkout/checkout.component").then((m) => m.CheckoutComponent),
    title: "Pago · Cotizapp"
  },
  {
    // Adonde vuelve el comprador desde la pasarela (el backend redirige aqui).
    path: "checkout/resultado",
    canActivate: [sesionGuard],
    loadComponent: () => import("./features/checkout/resultado.component").then((m) => m.ResultadoPagoComponent),
    title: "Resultado del pago · Cotizapp"
  },
  {
    path: "pedidos",
    canActivate: [sesionGuard],
    loadComponent: () => import("./features/pedidos/pedidos.component").then((m) => m.PedidosComponent),
    title: "Mis pedidos · Cotizapp"
  },
  {
    // "Mi perfil" (2026-12-12): datos, facturacion, direccion y contrasena.
    path: "mi-perfil",
    canActivate: [sesionGuard],
    loadComponent: () => import("./features/cuenta/mi-perfil.component").then((m) => m.MiPerfilComponent),
    title: "Mi perfil · Cotizapp"
  },
  {
    path: "pedidos/:id",
    canActivate: [sesionGuard],
    loadComponent: () => import("./features/pedidos/pedido.component").then((m) => m.PedidoComponent),
    title: "Pedido · Cotizapp"
  },
  {
    // Panel del proveedor (KAN-101 en adelante): cada historia agrega su hija y su pestaña.
    // KAN-259: con la empresa en revision solo abren documentos y perfil
    // (proveedorEnRevisionGuard es lista blanca; lo demas lleva a documentos).
    path: "proveedor",
    canActivate: [proveedorGuard],
    canActivateChild: [proveedorEnRevisionGuard],
    loadComponent: () => import("./features/proveedor/panel-proveedor.component").then((m) => m.PanelProveedorComponent),
    children: [
      {
        path: "",
        pathMatch: "full",
        loadComponent: () => import("./features/proveedor/dashboard.component").then((m) => m.DashboardProveedorComponent),
        title: "Panel · Cotizapp para distribuidores"
      },
      {
        path: "productos",
        loadComponent: () => import("./features/proveedor/productos.component").then((m) => m.MisProductosComponent),
        title: "Mis productos · Cotizapp para distribuidores"
      },
      {
        path: "ventas",
        loadComponent: () => import("./features/proveedor/ventas.component").then((m) => m.VentasProveedorComponent),
        title: "Órdenes de venta · Cotizapp para distribuidores"
      },
      {
        // Detalle de una orden de venta (2026-12-12): que preparar, cliente, entrega, montos, documentos e historial.
        path: "ventas/:envioId",
        loadComponent: () => import("./features/proveedor/detalle-venta.component").then((m) => m.DetalleVentaComponent),
        title: "Detalle de la orden · Cotizapp para distribuidores"
      },
      {
        path: "clientes",
        loadComponent: () => import("./features/proveedor/clientes.component").then((m) => m.ClientesProveedorComponent),
        title: "Tus clientes · Cotizapp para distribuidores"
      },
      {
        path: "demanda",
        loadComponent: () => import("./features/proveedor/demanda.component").then((m) => m.DemandaProveedorComponent),
        title: "Demanda y cobertura · Cotizapp para distribuidores"
      },
      {
        path: "perfil",
        loadComponent: () => import("./features/proveedor/perfil.component").then((m) => m.PerfilProveedorComponent),
        title: "Perfil de empresa · Cotizapp para distribuidores"
      },
      {
        path: "cobertura",
        loadComponent: () => import("./features/proveedor/cobertura.component").then((m) => m.CoberturaProveedorComponent),
        title: "Cobertura y retiro · Cotizapp para distribuidores"
      },
      {
        path: "documentos",
        loadComponent: () => import("./features/proveedor/documentos.component").then((m) => m.DocumentosProveedorComponent),
        title: "Documentos · Cotizapp para distribuidores"
      },
      {
        // KAN-246: lo que dijeron los compradores (en la app, "Reseñas").
        path: "calificaciones",
        loadComponent: () => import("./features/proveedor/calificaciones.component").then((m) => m.CalificacionesProveedorComponent),
        title: "Calificaciones · Cotizapp para distribuidores"
      },
      {
        path: "liquidaciones",
        loadComponent: () => import("./features/proveedor/liquidaciones.component").then((m) => m.LiquidacionesProveedorComponent),
        title: "Liquidaciones · Cotizapp para distribuidores"
      },
      {
        path: "integraciones",
        loadComponent: () => import("./features/proveedor/integraciones.component").then((m) => m.IntegracionesProveedorComponent),
        title: "Integraciones · Cotizapp para distribuidores"
      },
      {
        // KAN-230: plan Empresa en vista previa (sin cobro ni gating de planes).
        path: "inventario",
        loadComponent: () => import("./features/proveedor/inventario.component").then((m) => m.InventarioProveedorComponent),
        title: "Inventario · Cotizapp para distribuidores"
      },
      {
        path: "asignar",
        loadComponent: () => import("./features/proveedor/asignar.component").then((m) => m.AsignarProductoComponent),
        title: "Asignarme un producto · Cotizapp para distribuidores"
      }
    ]
  },
  {
    path: "ingresar",
    canActivate: [invitadoGuard],
    loadComponent: () => import("./features/cuenta/ingresar.component").then((m) => m.IngresarComponent),
    title: "Ingresar · Cotizapp"
  },
  {
    path: "registro",
    canActivate: [invitadoGuard],
    loadComponent: () => import("./features/cuenta/registro.component").then((m) => m.RegistroComponent),
    title: "Crear cuenta · Cotizapp"
  },
  {
    // Solicitud de alta de distribuidor (KAN-100). Publica: quien ya tiene sesion no la necesita.
    path: "vender",
    canActivate: [invitadoGuard],
    loadComponent: () => import("./features/cuenta/vender.component").then((m) => m.VenderComponent),
    title: "Vender en Cotizapp"
  },
  {
    path: "recuperar-clave",
    loadComponent: () => import("./features/cuenta/recuperar-clave.component").then((m) => m.RecuperarClaveComponent),
    title: "Recuperar contraseña · Cotizapp"
  },
  {
    path: "restablecer-clave",
    loadComponent: () => import("./features/cuenta/restablecer-clave.component").then((m) => m.RestablecerClaveComponent),
    title: "Nueva contraseña · Cotizapp"
  },
  {
    // Verifica que el frontend conecta con el backend (antes era la portada).
    path: "estado",
    loadComponent: () => import("./features/status/status.component").then((m) => m.StatusComponent)
  },
  {
    // KAN-247: textos legales, borrador para la demo.
    path: "privacidad",
    loadComponent: () => import("./features/legal/privacidad.component").then((m) => m.PrivacidadComponent),
    title: "Política de privacidad · Cotizapp"
  },
  {
    path: "terminos",
    loadComponent: () => import("./features/legal/terminos.component").then((m) => m.TerminosComponent),
    title: "Términos y condiciones · Cotizapp"
  },
  {
    // KAN-247: una URL inexistente muestra la 404 en vez de volver a la portada sin avisar.
    path: "**",
    loadComponent: () => import("./features/legal/no-encontrada.component").then((m) => m.NoEncontradaComponent),
    title: "Página no encontrada · Cotizapp"
  }
];
