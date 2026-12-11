import { Routes } from "@angular/router";

export const TAREAS_PROGRAMADAS_ROUTES: Routes = [
  {
    path: "",
    loadComponent: () => import("./tareas-programadas.component").then((c) => c.TareasProgramadasComponent)
  }
];
