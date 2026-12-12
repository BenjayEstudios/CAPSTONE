import { HttpErrorResponse } from "@angular/common/http";
import { computed, effect, inject, Injectable, signal, untracked } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../api/api.client";
import { SessionState } from "./session.state";

// Forma de GET /carro (apps/mobile/API_CONTRACT.md, KAN-130). Si la oferta
// ya no existe, los datos del producto vienen en null y `disponible` en false.
export interface ItemCarro {
  ofertaId: number;
  cantidad: number;
  precioVisto: number;
  precioActual: number | null;
  productoId: number | null;
  nombreProducto: string | null;
  formato: string | null;
  proveedorId: number | null;
  disponible: boolean;
  cajasDisponibles: number | null;
}

/** Lo que se manda en PUT /carro por cada linea. */
export interface ItemCarroGuardar {
  ofertaId: number;
  cantidad: number;
  precioVisto: number;
}

/** Una linea de un pedido anterior para "Volver a comprar" (KAN-248). */
export interface LineaVolverAComprar {
  ofertaId: number;
  cantidad: number;
  /** Precio por caja que se pago; va como precioVisto para que el carro avise si cambio. */
  precioUnitario: number;
}

export interface ResultadoVolverAComprar {
  /** Ofertas del pedido que quedaron en el carro. */
  agregadas: number;
  /** Ofertas del pedido que ya no estan publicadas o no existen: no se agregaron. */
  omitidas: number;
  /** Lineas que ya estaban en el carro y tampoco estaban disponibles: se quitaron para poder guardar. */
  quitadasDelCarro: number;
}

/** Codigos de PUT /carro que traen en detalle.ofertaIds las ofertas que lo impiden. */
const CODIGOS_OFERTA_FUERA = new Set(["OFERTA_NO_DISPONIBLE", "OFERTA_NO_ENCONTRADA"]);

function ofertasRechazadas(err: unknown): number[] {
  if (!(err instanceof HttpErrorResponse)) return [];
  const e = (err.error as { error?: { code?: string; detalle?: { ofertaIds?: unknown } } } | null)?.error;
  if (!e?.code || !CODIGOS_OFERTA_FUERA.has(e.code) || !Array.isArray(e.detalle?.ofertaIds)) return [];
  return e.detalle.ofertaIds.filter((id): id is number => typeof id === "number");
}

interface CarroResponse {
  id: number | null;
  estado: string;
  items: ItemCarro[];
}

// Carro del comprador. Lo usan la cabecera ("Ver carro · 3 · $45.670"), la
// ficha (Comprar) y la pantalla del carro (KAN-94). Solo un comprador tiene
// carro: sin sesion, o con sesion de proveedor, queda vacio. Se recarga
// cuando cambia la sesion.
//
// PUT /carro reemplaza todos los items, asi que cada cambio manda el carro
// completo con ese cambio aplicado. La cantidad va en cajas, como en el backend.
@Injectable({ providedIn: "root" })
export class CarroState {
  private readonly api = inject(ApiClient);
  private readonly session = inject(SessionState);
  readonly items = signal<ItemCarro[]>([]);
  /** true despues de la primera carga (para no mostrar "carro vacio" mientras carga). */
  readonly cargado = signal(false);

  /** Productos distintos en el carro. */
  readonly productos = computed(() => this.items().length);
  /** Total a precio actual (precio de la oferta x cantidad, como planificarOrden en el backend). */
  readonly total = computed(() => this.items().reduce((s, i) => s + (i.disponible ? (i.precioActual ?? 0) * i.cantidad : 0), 0));
  readonly proveedores = computed(() => new Set(this.items().filter((i) => i.proveedorId !== null).map((i) => i.proveedorId)).size);

  constructor() {
    effect(() => {
      const comprador = this.session.esComprador() && !!this.session.token();
      untracked(() => {
        if (comprador) void this.recargar();
        else {
          this.items.set([]);
          this.cargado.set(false);
        }
      });
    });
  }

  private actuales(): ItemCarroGuardar[] {
    return this.items().map((i) => ({ ofertaId: i.ofertaId, cantidad: i.cantidad, precioVisto: i.precioVisto }));
  }

  /** Reemplaza el carro completo (PUT /carro). */
  async guardar(items: ItemCarroGuardar[]): Promise<void> {
    const carro = await firstValueFrom(this.api.put<CarroResponse>("/carro", { items }));
    this.items.set(carro.items ?? []);
  }

  /** Agrega una oferta (KAN-92/93). Si ya estaba, suma la cantidad. */
  async agregar(ofertaId: number, cantidad: number, precioVisto: number): Promise<void> {
    const actuales = this.actuales();
    const existente = actuales.find((i) => i.ofertaId === ofertaId);
    await this.guardar(
      existente
        ? actuales.map((i) => (i.ofertaId === ofertaId ? { ...i, cantidad: i.cantidad + cantidad, precioVisto } : i))
        : [...actuales, { ofertaId, cantidad, precioVisto }]
    );
  }

  /** Cambia la cantidad (en cajas) de una linea. */
  cambiarCantidad(ofertaId: number, cantidad: number): Promise<void> {
    return this.guardar(this.actuales().map((i) => (i.ofertaId === ofertaId ? { ...i, cantidad } : i)));
  }

  /** Quita una o varias lineas. */
  quitar(...ofertaIds: number[]): Promise<void> {
    return this.guardar(this.actuales().filter((i) => !ofertaIds.includes(i.ofertaId)));
  }

  /**
   * El comprador acepta los precios de hoy: precio_visto pasa a ser el precio
   * actual. Sin esto el checkout responde PRECIO_CAMBIO.
   */
  aceptarPrecios(): Promise<void> {
    return this.guardar(
      this.items().map((i) => ({ ofertaId: i.ofertaId, cantidad: i.cantidad, precioVisto: i.precioActual ?? i.precioVisto }))
    );
  }

  /**
   * "Volver a comprar" (KAN-248): suma las lineas de un pedido al carro en un
   * solo PUT /carro. Si una oferta ya estaba, suma las cajas y conserva el
   * precio que el comprador ya habia visto; las nuevas van con el precio que
   * se pago, asi el carro avisa si cambio. Si el backend rechaza ofertas
   * (409 OFERTA_NO_DISPONIBLE o 404 OFERTA_NO_ENCONTRADA con
   * detalle.ofertaIds), reintenta sin ellas. Si no queda ninguna del pedido,
   * no toca el carro. Cualquier otro error se propaga.
   */
  async volverAComprar(lineas: LineaVolverAComprar[]): Promise<ResultadoVolverAComprar> {
    const delPedido = new Map<number, { cantidad: number; precio: number }>();
    for (const l of lineas) {
      const previa = delPedido.get(l.ofertaId);
      delPedido.set(l.ofertaId, { cantidad: (previa?.cantidad ?? 0) + l.cantidad, precio: previa?.precio ?? l.precioUnitario });
    }
    const actuales = this.actuales();
    const enCarro = new Set(actuales.map((i) => i.ofertaId));
    const combinados: ItemCarroGuardar[] = [
      ...actuales.map((i) => {
        const p = delPedido.get(i.ofertaId);
        return p ? { ...i, cantidad: i.cantidad + p.cantidad } : i;
      }),
      ...[...delPedido].filter(([id]) => !enCarro.has(id)).map(([ofertaId, p]) => ({ ofertaId, cantidad: p.cantidad, precioVisto: p.precio }))
    ];

    const fuera = new Set<number>();
    const resultado = (): ResultadoVolverAComprar => {
      const omitidas = [...delPedido.keys()].filter((id) => fuera.has(id)).length;
      return { agregadas: delPedido.size - omitidas, omitidas, quitadasDelCarro: [...fuera].filter((id) => !delPedido.has(id)).length };
    };
    // Cada intento saca al menos una oferta, asi que termina.
    for (;;) {
      if (resultado().agregadas === 0) return resultado();
      try {
        await this.guardar(combinados.filter((i) => !fuera.has(i.ofertaId)));
        return resultado();
      } catch (err) {
        const nuevas = ofertasRechazadas(err).filter((id) => !fuera.has(id) && combinados.some((i) => i.ofertaId === id));
        if (!nuevas.length) throw err;
        nuevas.forEach((id) => fuera.add(id));
      }
    }
  }

  /** Aviso que deja "Volver a comprar" para que lo muestre la pantalla del carro. */
  readonly avisoPendiente = signal<{ texto: string; tono: "ok" | "aviso" } | null>(null);

  /** Devuelve el aviso pendiente y lo borra (se muestra una sola vez). */
  tomarAviso(): { texto: string; tono: "ok" | "aviso" } | null {
    const a = this.avisoPendiente();
    this.avisoPendiente.set(null);
    return a;
  }

  async recargar(): Promise<void> {
    try {
      const carro = await firstValueFrom(this.api.get<CarroResponse>("/carro"));
      this.items.set(carro.items ?? []);
    } catch {
      // Error de red: la cabecera muestra 0.
      this.items.set([]);
    } finally {
      this.cargado.set(true);
    }
  }
}
