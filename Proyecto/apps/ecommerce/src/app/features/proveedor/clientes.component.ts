import { Component, computed, inject, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { map } from "rxjs";
import { ClienteProveedor, Recompra, VentasProveedorService } from "../../core/proveedor/ventas-proveedor.service";
import { formatearClp } from "../../shared/formato";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { escribirFiltros, filtrosActivos, leerFiltros, normalizar } from "../../shared/filtros/filtros-url";

/** Filtros de /proveedor/clientes en la URL (2026-12-12). */
export const CLAVES_FILTRO_CLIENTES = ["q", "tipo", "comuna", "recompra"] as const;
type FiltrosClientes = Record<(typeof CLAVES_FILTRO_CLIENTES)[number], string | null>;

/** Aplica los filtros a los clientes cargados: busqueda en nombre, RUT, correo y telefono. */
export function filtrarClientes(lista: ClienteProveedor[], f: FiltrosClientes): ClienteProveedor[] {
  const q = normalizar(f.q);
  return lista.filter((c) => {
    if (f.tipo && c.tipo !== f.tipo) return false;
    if (f.comuna && c.comuna !== f.comuna) return false;
    if (f.recompra && c.recompra !== f.recompra) return false;
    if (!q) return true;
    const texto = normalizar([c.nombre, c.contacto?.razonSocial, c.contacto?.rut, c.contacto?.rut?.replace(/\./g, ""), c.contacto?.email, c.contacto?.telefono].filter(Boolean).join(" "));
    return texto.includes(q);
  });
}

const TAMANO = 50;
const FECHA = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short" });

/** "76111222-8" -> "76.111.222-8" */
export function formatearRut(rut: string): string {
  const [cuerpo, dv] = rut.replace(/\./g, "").split("-");
  if (!cuerpo || !dv) return rut;
  return `${cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${dv}`;
}

/** Linea de contacto bajo el nombre: "compras@x.cl · 76.111.222-8 · +56 2 2274 5566". */
export function lineaContacto(c: NonNullable<ClienteProveedor["contacto"]>): string {
  return [c.email, formatearRut(c.rut), c.telefono].filter(Boolean).join(" · ");
}

/** Los clientes que vuelven seguido se destacan; el resto va neutro. */
export function tonoRecompra(r: Recompra): "frecuente" | "aviso" | "neutro" {
  if (r === "Semanal" || r === "Quincenal" || r === "Mensual") return "frecuente";
  return r === "Por pagar" ? "aviso" : "neutro";
}

// /proveedor/clientes (KAN-106): quien le compro al proveedor al menos una
// vez, de quien mas compro a quien menos: cliente, tipo, comuna, ordenes,
// monto comprado, ultima compra y recompra. El contacto (email, RUT,
// telefono) lo manda el backend solo desde la primera orden pagada.
// 2026-12-12: fila de filtros (busqueda, tipo, comuna y recompra) en la URL,
// sobre los clientes cargados, y "Ver órdenes" lleva a Ordenes filtradas por el cliente.
@Component({
  selector: "app-clientes-proveedor",
  standalone: true,
  imports: [CargandoComponent, RouterLink],
  templateUrl: "./clientes.component.html",
  styleUrl: "./clientes.component.css"
})
export class ClientesProveedorComponent {
  private readonly servicio = inject(VentasProveedorService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly clientes = signal<ClienteProveedor[]>([]);
  readonly f = toSignal(this.route.queryParamMap.pipe(map((p) => leerFiltros(p, CLAVES_FILTRO_CLIENTES))), { requireSync: true });
  readonly activos = computed(() => filtrosActivos(this.f()));
  readonly filtrados = computed(() => filtrarClientes(this.clientes(), this.f()));
  readonly comunas = computed(() => [...new Set(this.clientes().map((c) => c.comuna).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b, "es")));
  readonly tipos = ["Empresa", "Persona", "Institución"] as const;
  readonly recompras: Recompra[] = ["Primera vez", "Semanal", "Quincenal", "Mensual", "Esporádica", "Por pagar"];
  readonly total = signal(0);
  readonly pagina = signal(1);
  readonly estado = signal<"cargando" | "ok" | "error">("cargando");
  readonly cargandoMas = signal(false);

  readonly clp = formatearClp;
  readonly contacto = lineaContacto;
  readonly tono = tonoRecompra;
  readonly fecha = (iso: string) => FECHA.format(new Date(iso)).replace(".", "");

  constructor() {
    void this.cargar();
  }

  cambiar(clave: (typeof CLAVES_FILTRO_CLIENTES)[number], valor: string): void {
    void escribirFiltros(this.router, this.route, { [clave]: valor });
  }

  limpiar(): void {
    void escribirFiltros(this.router, this.route, { q: null, tipo: null, comuna: null, recompra: null });
  }

  async cargar(): Promise<void> {
    this.estado.set("cargando");
    try {
      const r = await this.servicio.clientes(1, TAMANO);
      this.clientes.set(r.items);
      this.total.set(r.total);
      this.pagina.set(1);
      this.estado.set("ok");
    } catch {
      this.estado.set("error");
    }
  }

  async verMas(): Promise<void> {
    if (this.cargandoMas()) return;
    this.cargandoMas.set(true);
    try {
      const r = await this.servicio.clientes(this.pagina() + 1, TAMANO);
      const vistos = new Set(this.clientes().map((c) => c.organizacionId));
      this.clientes.update((l) => [...l, ...r.items.filter((c) => !vistos.has(c.organizacionId))]);
      this.total.set(r.total);
      this.pagina.update((p) => p + 1);
    } catch {
      // Queda el boton para reintentar.
    } finally {
      this.cargandoMas.set(false);
    }
  }
}
