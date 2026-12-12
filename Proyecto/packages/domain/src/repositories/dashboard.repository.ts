// Puerto del dashboard de la plataforma (KAN-113): solo lectura, agregaciones.
// "Orden contada" = estado_pago 'pagado' y estado distinto de 'reembolsada'.
export interface RangoMes {
  desde: Date;
  hastaExclusivo: Date;
}
export interface TotalesMes {
  ordenes: number;
  monto: number;
  comision: number;
  proveedoresActivos: number;
}
export interface MontoDia {
  fecha: string; // yyyy-mm-dd
  monto: number;
}
export interface ProveedorVolumen {
  proveedorId: number;
  nombre: string;
  skus: number;
  ordenes: number;
  monto: number;
}
export interface ProductoSalud {
  id: number;
  nombre: string;
  ean: string | null;
  formato: string | null;
}
export interface MuestraSalud {
  total: number;
  items: ProductoSalud[];
}

export interface DashboardRepository {
  totalesMes(r: RangoMes): Promise<TotalesMes>;
  montoPorDia(r: RangoMes): Promise<MontoDia[]>;
  proveedoresPorVolumen(r: RangoMes, limite: number): Promise<ProveedorVolumen[]>;
  /** Productos publicados sin imagenes (total + muestra de hasta `limite`). */
  productosSinImagen(limite: number): Promise<MuestraSalud>;
  /** Productos publicados sin ninguna oferta publicada. */
  productosSinOfertas(limite: number): Promise<MuestraSalud>;
  /** Productos no archivados, para detectar duplicados en la capa de aplicacion. */
  productosParaDuplicados(): Promise<ProductoSalud[]>;
}

// BI descriptivo (GET /dashboard/analisis, 2026-12-12). Mismo criterio de
// "orden contada" que el dashboard; los montos por categoria, producto y
// proveedor salen de las lineas/envios no cancelados (brutos, sin restar
// notas de credito parciales). Solo lectura, agregados en SQL.
export interface TotalesAnalisis {
  ordenes: number;
  /** Suma de orden.total menos notas de credito parciales. */
  gmv: number;
  comision: number;
}
export interface VentaCategoria {
  /** Categoria de primer nivel (las subcategorias suman a su padre). */
  categoriaId: number;
  nombre: string;
  monto: number;
}
export interface VentaProductoAnalisis {
  productoId: number;
  nombre: string;
  cajas: number;
  monto: number;
}
export interface DemandaComuna {
  comunaId: number;
  nombre: string;
  ordenes: number;
  monto: number;
}
export interface CompradoresPeriodo {
  /** Organizaciones compradoras con al menos una orden contada en el periodo. */
  total: number;
  /** De ellas, las que pagaron su primera orden dentro del periodo. */
  nuevos: number;
}
export interface EventosPeriodo {
  vistas: number;
  clicks: number;
  conversiones: number;
  busquedas: number;
  sinResultados: number;
}

export interface AnalisisRepository {
  totales(r: RangoMes): Promise<TotalesAnalisis>;
  /** Monto neto por dia de Chile (solo los dias con ventas). */
  montoPorDia(r: RangoMes): Promise<MontoDia[]>;
  /** Todas las categorias de primer nivel con ventas, de mayor a menor. */
  ventasPorCategoria(r: RangoMes): Promise<VentaCategoria[]>;
  topProductos(r: RangoMes, limite: number): Promise<VentaProductoAnalisis[]>;
  topProveedores(r: RangoMes, limite: number): Promise<ProveedorVolumen[]>;
  compradores(r: RangoMes): Promise<CompradoresPeriodo>;
  /** Comunas de entrega con mas ordenes (las de retiro no tienen comuna de entrega). */
  comunas(r: RangoMes, limite: number): Promise<DemandaComuna[]>;
  eventos(r: RangoMes): Promise<EventosPeriodo>;
  terminosSinResultados(r: RangoMes, limite: number): Promise<Array<{ termino: string; veces: number }>>;
}

// Uso de la lectura de listas de precios con IA (KAN-236). Cada solicitud a
// POST /ofertas/importar-ia que termina bien deja una fila en auditoria_log
// (entidad 'lista_precios_ia', entidad_id = proveedor), sin cambiar el esquema.
export interface UsoListaIA {
  usuarioId: number;
  proveedorId: number;
  /** true si la solicitud llamo a la IA (archivo o texto); false si aplico filas ya confirmadas. */
  leyoIA: boolean;
  simulacion: boolean;
  filas: number;
  reconocidas: number;
  noEncontradas: number;
  creadas: number;
  actualizadas: number;
  sinCambios: number;
  errores: number;
  modelo: string | null;
  tipoArchivo: string | null;
}
export interface ResumenUsoListaIA {
  lecturas: number;
  filasLeidas: number;
  filasReconocidas: number;
  /** Solicitudes que aplicaron cambios (simular=false). */
  aplicaciones: number;
  ofertasCreadas: number;
  ofertasActualizadas: number;
  proveedores: number;
}
export interface UsoListaIARepository {
  registrar(uso: UsoListaIA): Promise<void>;
  resumen(r: RangoMes): Promise<ResumenUsoListaIA>;
}
