import { DestroyRef, inject, Injectable, NgZone, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { NavigationEnd, Router } from "@angular/router";
import { filter, merge, timer } from "rxjs";
import { ApiClient } from "../api/api.client";
import { ClavePendiente } from "./modulos.config";

export type ConteoPendientes = Partial<Record<ClavePendiente, number>>;

/** Cada cuanto se vuelven a pedir los contadores del menu. */
export const INTERVALO_PENDIENTES_MS = 60_000;

/** Texto del badge: hasta 99, despues "99+". */
export function textoBadge(n: number): string {
  return n > 99 ? "99+" : String(n);
}

/** Como se lee el contador ("3 casos abiertos"). */
export function etiquetaPendientes(n: number, uno: string, varios: string): string {
  return `${n.toLocaleString("es-CL")} ${n === 1 ? uno : varios}`;
}

// Contadores de pendientes del menu lateral (GET /admin/pendientes,
// 2026-12-12). Se piden al entrar, al navegar (asi un caso recien resuelto
// baja el numero al volver al menu) y cada 60 s; con la pestana oculta no se
// pide. Un error deja los ultimos numeros: el menu no debe romperse por esto.
@Injectable({ providedIn: "root" })
export class PendientesService {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  private enCurso = false;

  readonly conteos = signal<ConteoPendientes>({});

  /** Arranca el refresco; se detiene solo cuando se destruye quien lo inicio (el shell). */
  iniciar(destroyRef: DestroyRef = inject(DestroyRef)): void {
    // El intervalo corre fuera de la zona de Angular: un timer periodico dentro
    // de la zona deja la app "inestable" para siempre (whenStable, pruebas,
    // hidratacion). Cada pedido vuelve a la zona para que la vista se actualice.
    this.zone.runOutsideAngular(() => {
      merge(timer(0, INTERVALO_PENDIENTES_MS), this.router.events.pipe(filter((e) => e instanceof NavigationEnd)))
        .pipe(takeUntilDestroyed(destroyRef))
        .subscribe(() => this.zone.run(() => this.refrescar()));
    });
  }

  refrescar(): void {
    if (this.enCurso || (typeof document !== "undefined" && document.hidden)) return;
    this.enCurso = true;
    this.api.get<ConteoPendientes>("/admin/pendientes").subscribe({
      next: (c) => {
        this.enCurso = false;
        this.conteos.set(c ?? {});
      },
      error: () => {
        this.enCurso = false;
      }
    });
  }
}
