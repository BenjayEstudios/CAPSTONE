export interface KpiDashboard {
  valor: number;
  anterior: number;
  /** Variacion % vs mes anterior; null si el mes anterior fue 0. */
  variacionPct: number | null;
}
export interface SemanaDashboard {
  inicio: string;
  fin: string;
  monto: number;
}
export interface ProveedorVolumen {
  proveedorId: number;
  nombre: string;
  skus: number;
  ordenes: number;
  monto: number;
}
export type ProblemaCatalogo = "sin_imagen" | "sin_ofertas" | "duplicada";
export interface DetalleSalud {
  productoId: number;
  producto: string;
  problema: ProblemaCatalogo;
}
// GET /estadisticas/plataforma (KAN-154): eventos anonimos, sin sesion ni usuario.
export interface DiaTrafico {
  fecha: string;
  vistas: number;
  clicks: number;
  busquedas: number;
}
export interface EstadisticasPlataforma {
  desde: string;
  hasta: string;
  totales: { vistas: number; clicks: number; busquedas: number };
  /** clicks / vistas, entre 0 y 1 (0 si no hay vistas). */
  conversionVistaClick: number;
  porDia: DiaTrafico[];
  productosMasVistos: Array<{ productoId: number; nombre: string; vistas: number }>;
  terminosMasBuscados: Array<{ termino: string; busquedas: number }>;
}

export interface SaludCatalogo {
  sinImagen: number;
  sinOfertas: number;
  duplicadas: number;
  detalle: DetalleSalud[];
}

// Busquedas del mes en la tienda y las que no devolvieron resultados (KAN-223).
export interface BusquedasSinResultado {
  total: number;
  sinResultados: number;
  /** sinResultados / total, entre 0 y 1; null si no hubo busquedas. */
  tasaSinResultados: number | null;
  terminos: Array<{ termino: string; veces: number }>;
}

// GET /dashboard/catalogo (KAN-223): dashboard del editor de catalogo, sin ordenes.
export interface DashboardCatalogo {
  mes: string;
  saludCatalogo: SaludCatalogo;
  busquedas: BusquedasSinResultado;
}

export interface ResumenDashboard {
  mes: string;
  mesAnterior: string;
  kpis: {
    ordenes: KpiDashboard;
    montoTransado: KpiDashboard;
    comision: KpiDashboard;
    proveedoresActivos: KpiDashboard;
  };
  semanas: SemanaDashboard[];
  proveedoresPorVolumen: ProveedorVolumen[];
  saludCatalogo: SaludCatalogo;
}

// GET /dashboard/kpis (KAN-220). Una conversion es un clic en una oferta que
// termino en la compra pagada de esa oferta (lo marca el backend al pagarse).
// Tasas en [0, 1]; null si el denominador es 0.
export interface KpisDashboard {
  mes: string;
  ventas: {
    ordenesPagadas: number;
    gmv: number;
    ticketPromedio: number | null;
    comisiones: number;
    proveedoresConVentas: number;
    clientesConCompras: number;
  };
  embudo: {
    vistas: number;
    clicks: number;
    conversiones: number;
    tasaClick: number | null;
    tasaConversion: number | null;
    tasaVistaConversion: number | null;
    /** Ordenes pagadas / vistas, para contrastar con el embudo. */
    tasaVistaOrden: number | null;
  };
  busquedas: BusquedasSinResultado;
}
