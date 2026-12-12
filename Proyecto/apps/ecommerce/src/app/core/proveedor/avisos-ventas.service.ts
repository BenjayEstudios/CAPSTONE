import { DOCUMENT } from "@angular/common";
import { computed, DestroyRef, effect, inject, Injectable, InjectionToken, NgZone, signal, untracked } from "@angular/core";
import { empresaSuspendida } from "../auth/guards";
import { SessionState } from "../state/session.state";
import { ResumenVentas, VentasProveedorService } from "./ventas-proveedor.service";

/** Cada cuanto se consulta GET /proveedor/ventas/resumen. Un token para que los tests lo cambien. */
export const INTERVALO_AVISOS_VENTAS_MS = new InjectionToken<number>("INTERVALO_AVISOS_VENTAS_MS", {
  providedIn: "root",
  factory: () => 45_000
});

/** Clave de localStorage con el ultimo envio que el proveedor ya vio avisado (por organizacion). */
export const claveUltimaVista = (organizacionId: number) => `cotizapp.ventas.ultimaVista.${organizacionId}`;

/** Texto accesible del badge: "3 órdenes por preparar". */
export const textoBadgeVentas = (n: number) => `${n} ${n === 1 ? "orden" : "órdenes"} por preparar`;

export interface AvisoNuevaVenta {
  envioId: number;
  folio: string;
  cliente: string;
  /** Cuantas llegaron desde la ultima consulta (si llegan varias juntas). */
  nuevas: number;
}

/**
 * Badge de "Ordenes" y aviso de nueva orden del panel del proveedor
 * (2026-12-12). Mientras la sesion es de un proveedor activo (no en
 * revision ni suspendido), consulta el resumen al entrar y cada 45 s; con la pestana del
 * navegador oculta no consulta y, al volver, consulta en el acto. Sin
 * websockets: polling liviano a un endpoint de dos conteos.
 *
 * Hay una orden nueva cuando la ultima venta (mayor envioId) supera la
 * ultima que el proveedor ya vio, guardada en localStorage para no repetir el
 * aviso al recargar. La primera vez solo fija la referencia.
 */
@Injectable({ providedIn: "root" })
export class AvisosVentasService {
  private readonly ventas = inject(VentasProveedorService);
  private readonly session = inject(SessionState);
  private readonly document = inject(DOCUMENT);
  private readonly intervalo = inject(INTERVALO_AVISOS_VENTAS_MS);
  private readonly zona = inject(NgZone);

  readonly resumen = signal<ResumenVentas | null>(null);
  /** Numero del badge: envios por despachar (por preparar). */
  readonly porPreparar = computed(() => this.resumen()?.porDespachar ?? 0);
  readonly aviso = signal<AvisoNuevaVenta | null>(null);

  private timer: ReturnType<typeof setInterval> | null = null;
  private consultando = false;
  // Integracion 12-12: tampoco con la empresa suspendida (KAN-259, hd-10): el
  // backend responde 403 PROVEEDOR_SUSPENDIDO a /proveedor/ventas/resumen.
  private readonly activo = computed(
    () => this.session.esProveedor() && !this.session.enRevision() && !empresaSuspendida(this.session) && !!this.session.usuario()
  );
  private readonly alVolver = () => {
    if (this.document.visibilityState === "visible") void this.refrescar();
  };

  constructor() {
    effect(() => {
      const activo = this.activo();
      untracked(() => (activo ? this.iniciar() : this.detener()));
    });
    inject(DestroyRef).onDestroy(() => this.detener());
  }

  private iniciar(): void {
    if (this.timer) return;
    void this.refrescar();
    // El temporizador va fuera de la zona de Angular para que la app quede "estable" entre consultas
    // (whenStable, pruebas); cada consulta vuelve a la zona para actualizar la vista.
    this.timer = this.zona.runOutsideAngular(() =>
      setInterval(() => {
        if (this.document.visibilityState !== "hidden") this.zona.run(() => void this.refrescar());
      }, this.intervalo)
    );
    this.document.addEventListener("visibilitychange", this.alVolver);
  }

  private detener(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.document.removeEventListener("visibilitychange", this.alVolver);
    this.resumen.set(null);
    this.aviso.set(null);
  }

  /** Consulta ahora (al entrar, al volver a la pestana o despues de mover un envio). */
  async refrescar(): Promise<void> {
    if (!this.activo() || this.consultando) return;
    this.consultando = true;
    try {
      const r = await this.ventas.resumen();
      this.resumen.set(r);
      this.revisarNueva(r);
    } catch {
      // Sin red o sesion vencida: el badge queda como estaba; la proxima consulta reintenta.
    } finally {
      this.consultando = false;
    }
  }

  private revisarNueva(r: ResumenVentas): void {
    const org = this.session.usuario()?.organizacion?.id;
    if (!r.ultima || org === undefined) return;
    const clave = claveUltimaVista(org);
    const vista = Number(this.leer(clave) ?? NaN);
    if (Number.isFinite(vista) && r.ultima.envioId > vista) {
      const previo = this.aviso();
      this.aviso.set({ envioId: r.ultima.envioId, folio: r.ultima.folio, cliente: r.ultima.cliente, nuevas: (previo?.nuevas ?? 0) + 1 });
    }
    if (!Number.isFinite(vista) || r.ultima.envioId > vista) this.escribir(clave, String(r.ultima.envioId));
  }

  cerrarAviso(): void {
    this.aviso.set(null);
  }

  private leer(clave: string): string | null {
    try {
      return this.document.defaultView?.localStorage.getItem(clave) ?? null;
    } catch {
      return null;
    }
  }

  private escribir(clave: string, valor: string): void {
    try {
      this.document.defaultView?.localStorage.setItem(clave, valor);
    } catch {
      // Navegacion privada sin almacenamiento: el aviso puede repetirse al recargar.
    }
  }
}
