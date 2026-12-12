import { Component, computed, effect, inject, input, signal, untracked } from "@angular/core";
import {
  EnvioDetalleProveedor,
  OrdenDetalleProveedor,
  VentaProveedor,
  VentasProveedorService
} from "../../core/proveedor/ventas-proveedor.service";
import { formatearClp, formatearEntero, plazo } from "../../shared/formato";
import { textoDireccion } from "../pedidos/detalle-orden.component";
import { SeguimientoCourierComponent } from "../pedidos/seguimiento-courier.component";

const PORCENTAJE = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 2 });

/** "8.00" -> "8 %"; "7.5" -> "7,5 %"; sin dato -> null. */
export function textoComision(pct: string | number | null | undefined): string | null {
  if (pct === null || pct === undefined || pct === "") return null;
  const n = Number(pct);
  return Number.isFinite(n) ? `${PORCENTAJE.format(n)} %` : null;
}

/**
 * El envio del proveedor dentro de la orden. El backend ya recorta la orden a
 * su envio; igual se busca por id para no mostrar nunca el de otro proveedor.
 */
export function envioPropio(o: Pick<OrdenDetalleProveedor, "envios">, envioId: number): EnvioDetalleProveedor | null {
  return o.envios.find((e) => e.id === envioId) ?? null;
}

// Detalle de una fila de /proveedor/ventas (KAN-245): que preparar (productos,
// formato, cajas y precio), donde entregar (direccion del comprador o punto de
// retiro, con el codigo del courier si lo hay) y el desglose del monto hasta
// lo que recibe el proveedor. Usa GET /ordenes/:id, que con alcance de
// proveedor trae solo su envio; no hay cambios en el backend.
@Component({
  selector: "app-detalle-venta",
  standalone: true,
  imports: [SeguimientoCourierComponent],
  templateUrl: "./detalle-venta.component.html",
  styleUrl: "./detalle-venta.component.css"
})
export class DetalleVentaComponent {
  private readonly servicio = inject(VentasProveedorService);

  readonly venta = input.required<VentaProveedor>();
  readonly orden = signal<OrdenDetalleProveedor | null>(null);
  readonly estado = signal<"cargando" | "ok" | "error">("cargando");
  readonly envio = computed(() => {
    const o = this.orden();
    return o ? envioPropio(o, this.venta().envioId) : null;
  });

  readonly clp = formatearClp;
  readonly entero = formatearEntero;
  readonly plazo = plazo;
  readonly textoDireccion = textoDireccion;
  readonly textoComision = textoComision;

  // Se vuelve a pedir si cambia la orden o el estado del envio (al despachar
  // aparece el courier), no cada vez que la lista se recarga igual.
  private readonly clave = computed(() => `${this.venta().ordenId}:${this.venta().estado}`);

  constructor() {
    effect(() => {
      this.clave();
      untracked(() => void this.cargar());
    });
  }

  async cargar(): Promise<void> {
    this.estado.set("cargando");
    try {
      const o = await this.servicio.detalle(this.venta().ordenId);
      this.orden.set(o);
      this.estado.set(envioPropio(o, this.venta().envioId) ? "ok" : "error");
    } catch {
      this.estado.set("error");
    }
  }
}
