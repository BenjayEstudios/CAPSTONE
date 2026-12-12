import { Routes } from "@angular/router";
import { BRAND } from "../../core/config/brand";

export const LIQUIDACIONES_ROUTES: Routes = [
  {
    path: "",
    loadComponent: () => import("./liquidaciones-lista.component").then((c) => c.LiquidacionesListaComponent)
  },
  {
    // 2026-12-12 (contrato v2): solicitudes de deposito anticipado que aprueba el admin.
    path: "solicitudes",
    title: `Solicitudes de anticipo · ${BRAND.nombre}`,
    loadComponent: () => import("./solicitudes-anticipo.component").then((c) => c.SolicitudesAnticipoComponent)
  }
];
