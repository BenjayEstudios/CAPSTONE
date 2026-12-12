import { Routes } from "@angular/router";
import { sesionInternaGuard, guestGuard, permisoGuard } from "./core/auth/guards";
import { BRAND } from "./core/config/brand";

// Cada modulo del sidebar (core/navigation/modulos.config.ts) tiene su ruta
// lazy hacia features/<modulo>, protegida con permisoGuard. Un modulo nuevo
// del sidebar necesita su ruta aqui.

export const routes: Routes = [
  {
    path: "login",
    title: `Ingresar · ${BRAND.nombre}`,
    canActivate: [guestGuard],
    loadComponent: () => import("./features/login/login.component").then((m) => m.LoginComponent)
  },
  // Recuperacion de contrasena: publicas y sin guard (con o sin sesion). El
  // enlace del correo lo arma el backend con ADMIN_SITE_URL + /restablecer-clave?token=.
  {
    path: "recuperar-clave",
    title: `Recuperar contraseña · ${BRAND.nombre}`,
    loadComponent: () => import("./features/recuperar-clave/recuperar-clave.component").then((m) => m.RecuperarClaveComponent)
  },
  {
    path: "restablecer-clave",
    title: `Crear contraseña nueva · ${BRAND.nombre}`,
    loadComponent: () => import("./features/recuperar-clave/restablecer-clave.component").then((m) => m.RestablecerClaveComponent)
  },
  {
    path: "",
    canActivate: [sesionInternaGuard],
    loadComponent: () => import("./features/shell/shell.component").then((m) => m.ShellComponent),
    children: [
      { path: "", pathMatch: "full", redirectTo: "dashboard" },
      {
        path: "dashboard",
        title: `Dashboard · ${BRAND.nombre}`,
        loadChildren: () => import("./features/dashboard/dashboard.routes").then((m) => m.DASHBOARD_ROUTES)
      },
      {
        path: "catalogo-maestro",
        title: `Catálogo maestro · ${BRAND.nombre}`,
        canActivate: [permisoGuard("crear_producto")],
        loadChildren: () => import("./features/catalogo/catalogo.routes").then((m) => m.CATALOGO_ROUTES)
      },
      {
        path: "categorias",
        title: `Categorías · ${BRAND.nombre}`,
        canActivate: [permisoGuard("crear_producto")],
        loadChildren: () => import("./features/categorias/categorias.routes").then((m) => m.CATEGORIAS_ROUTES)
      },
      {
        path: "proveedores",
        title: `Proveedores · ${BRAND.nombre}`,
        canActivate: [permisoGuard("aprobar_proveedor")],
        loadChildren: () => import("./features/proveedores/proveedores.routes").then((m) => m.PROVEEDORES_ROUTES)
      },
      {
        path: "roles-permisos",
        title: `Roles y permisos · ${BRAND.nombre}`,
        canActivate: [permisoGuard("cambiar_permisos")],
        loadChildren: () => import("./features/roles/roles.routes").then((m) => m.ROLES_ROUTES)
      },
      {
        path: "plantillas-correo",
        title: `Plantillas de correo · ${BRAND.nombre}`,
        canActivate: [permisoGuard("cambiar_permisos")],
        loadChildren: () => import("./features/plantillas-correo/plantillas-correo.routes").then((m) => m.PLANTILLAS_CORREO_ROUTES)
      },
      {
        path: "auditoria",
        title: `Auditoría · ${BRAND.nombre}`,
        canActivate: [permisoGuard("ver_auditoria")],
        loadChildren: () => import("./features/auditoria/auditoria.routes").then((m) => m.AUDITORIA_ROUTES)
      },
      {
        path: "moderacion",
        title: `Moderación · ${BRAND.nombre}`,
        canActivate: [permisoGuard("aprobar_proveedor")],
        loadChildren: () => import("./features/moderacion/moderacion.routes").then((m) => m.MODERACION_ROUTES)
      },
      {
        path: "usuarios",
        title: `Usuarios · ${BRAND.nombre}`,
        canActivate: [permisoGuard("crear_usuario")],
        loadChildren: () => import("./features/usuarios/usuarios.routes").then((m) => m.USUARIOS_ROUTES)
      },
      {
        path: "ordenes",
        title: `Órdenes · ${BRAND.nombre}`,
        canActivate: [permisoGuard("ver_todas_ordenes")],
        loadChildren: () => import("./features/ordenes/ordenes.routes").then((m) => m.ORDENES_ROUTES)
      },
      {
        path: "liquidaciones",
        title: `Liquidaciones · ${BRAND.nombre}`,
        canActivate: [permisoGuard("liquidar_proveedor")],
        loadChildren: () => import("./features/liquidaciones/liquidaciones.routes").then((m) => m.LIQUIDACIONES_ROUTES)
      },
      {
        path: "reembolsos",
        title: `Reembolsos · ${BRAND.nombre}`,
        canActivate: [permisoGuard("emitir_reembolso")],
        loadChildren: () => import("./features/reembolsos/reembolsos.routes").then((m) => m.REEMBOLSOS_ROUTES)
      },
      {
        path: "tareas-programadas",
        title: `Tareas programadas · ${BRAND.nombre}`,
        canActivate: [permisoGuard("gestionar_tareas")],
        loadChildren: () =>
          import("./features/tareas-programadas/tareas-programadas.routes").then((m) => m.TAREAS_PROGRAMADAS_ROUTES)
      }
    ]
  },
  { path: "**", redirectTo: "" }
];
