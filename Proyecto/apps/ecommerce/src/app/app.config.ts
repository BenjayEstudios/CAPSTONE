import { ApplicationConfig, provideZoneChangeDetection } from "@angular/core";
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from "@angular/router";
import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { routes } from "./app.routes";
import { authInterceptor } from "./core/auth/auth.interceptor";
import { provideDesplazamientoAlNavegar } from "./core/navegacion/desplazamiento";

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    // KAN-249: el router emite los eventos Scroll y provideDesplazamientoAlNavegar decide
    // (arriba al cambiar de pagina, quieto con filtros, posicion guardada al volver).
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: "disabled" })),
    provideDesplazamientoAlNavegar(),
    provideHttpClient(withInterceptors([authInterceptor]))
  ]
};
