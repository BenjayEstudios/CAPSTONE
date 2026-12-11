import { Routes } from "@angular/router";

export const PLANTILLAS_CORREO_ROUTES: Routes = [
  { path: "", loadComponent: () => import("./plantillas-correo.component").then((m) => m.PlantillasCorreoComponent) }
];
