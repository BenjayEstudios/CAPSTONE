import {
  ErrorExtractorLista,
  LIMITES_LISTA_IA,
  type ArchivoListaPrecios,
  type ClaveColumnaOferta,
  type ExtractorListaPrecios,
  type FilaConfirmadaIA,
  type FilaListaExtraida,
  type NivelConfianza,
  type Producto,
  type ProductoAsociadoIA,
  type ProductoRepository,
  type ResultadoFilaImportacionIA,
  type ResultadoImportacionIADto,
  type TipoArchivoLista,
  type UsoListaIARepository,
  type ViaAsociacionIA
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { asociarFila, menorConfianza } from "./asociar-producto-lista.js";
import { importarOfertas, type DepsImportarOfertas, type FilaImportacionOferta, type PlanillaOfertas } from "./importar-ofertas.use-case.js";
import { proveedorDeSesion } from "./ofertas.use-cases.js";

// Carga de la lista de precios con IA (KAN-236), en tres pasos:
//  1. El extractor (puerto ExtractorListaPrecios) lee la foto, el PDF o el
//     texto y devuelve filas. El archivo no se guarda en ningun lado.
//  2. Cada fila se asocia a un producto del catalogo maestro (EAN, SKU o
//     nombre + marca, asociar-producto-lista.ts), con su confianza.
//  3. Las filas asociadas se convierten en una planilla y pasan por
//     importarOfertas de KAN-227, tal cual: mismas reglas (tope de precio,
//     empresa activa, producto publicado, repetidos), misma simulacion y el
//     mismo historial. Aca no hay reglas de ofertas propias.
// Para aplicar sin volver a llamar a la IA (y sin que la lectura cambie entre
// la simulacion y la aplicacion), el panel reenvia las filas que el
// proveedor dejo marcadas, con su producto: entrada { filas }.

export const MOTIVO_IMPORTACION_IA = "Carga de lista de precios con IA";

/** El codigo y el mensaje que ve el proveedor cuando no hay extractor configurado. */
export const IA_NO_CONFIGURADA = {
  codigo: "IA_NO_CONFIGURADA",
  mensaje: "La carga con IA no esta configurada en este entorno"
} as const;

export interface DepsImportarOfertasIA extends DepsImportarOfertas {
  productoRepository: Pick<ProductoRepository, "buscarPorSku" | "buscarPorEan" | "buscarPorId" | "buscarCandidatos">;
  /** null = sin clave de API: responde 503 IA_NO_CONFIGURADA. */
  extractor: ExtractorListaPrecios | null;
  /**
   * Registro del uso para el BI del admin (tarjeta de lectura con IA, 2026-12-12):
   * una fila por solicitud que termina bien. Opcional; si falla, no cambia la
   * respuesta ni la importacion.
   */
  usoListaIA?: Pick<UsoListaIARepository, "registrar">;
}

export type EntradaImportacionIA = { archivo: ArchivoListaPrecios } | { filas: FilaConfirmadaIA[] };

/**
 * Tipo real de un archivo subido, por sus primeros bytes (no por el nombre ni
 * por lo que diga el navegador). null si no es JPG, PNG, PDF ni texto.
 */
export function tipoDeArchivoLista(datos: Uint8Array, nombre = ""): TipoArchivoLista | "text/plain" | null {
  const empieza = (...b: number[]) => b.every((x, i) => datos[i] === x);
  if (empieza(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (empieza(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (empieza(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf"; // %PDF-
  if (/\.(txt|csv|tsv)$/i.test(nombre) && !datos.subarray(0, 4096).includes(0)) return "text/plain";
  return null;
}

const mb = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`;

function validarArchivo(a: ArchivoListaPrecios): ArchivoListaPrecios {
  if (a.tipo === "text/plain") {
    const texto = a.texto.trim();
    if (texto === "") throw new ErrorAplicacion(400, "ARCHIVO_VACIO", "La lista esta vacia");
    if (texto.length > LIMITES_LISTA_IA.maxCaracteresTexto) {
      throw new ErrorAplicacion(
        413,
        "LISTA_DEMASIADO_LARGA",
        `El texto supera los ${LIMITES_LISTA_IA.maxCaracteresTexto.toLocaleString("es-CL")} caracteres: dividelo en partes`
      );
    }
    return { ...a, texto };
  }
  if (a.datos.length === 0) throw new ErrorAplicacion(400, "ARCHIVO_VACIO", "El archivo esta vacio");
  if (a.datos.length > LIMITES_LISTA_IA.maxBytes) {
    throw new ErrorAplicacion(413, "ARCHIVO_DEMASIADO_GRANDE", `El archivo supera ${mb(LIMITES_LISTA_IA.maxBytes)}: usa una foto mas liviana o divide el PDF`);
  }
  return a;
}

function errorDeExtractor(e: ErrorExtractorLista): ErrorAplicacion {
  // 502: el servicio externo fallo; 422: lo leyo pero no hay nada usable.
  return new ErrorAplicacion(e.codigo === "IA_NO_DISPONIBLE" ? 502 : 422, e.codigo, e.message);
}

const productoAsociado = (p: Producto): ProductoAsociadoIA => ({ id: p.id, sku: p.sku, ean: p.ean, nombre: p.nombre, marca: p.marca, formato: p.formato });

interface FilaAsociada {
  fila: number;
  extraida: FilaListaExtraida;
  producto: Producto | null;
  asociacion: { via: ViaAsociacionIA; confianza: NivelConfianza } | null;
}

// Una fila de la lista como fila de planilla de KAN-227: el producto por su
// SKU del catalogo y solo los datos que vinieron. Sin la columna
// cajas_disponibles, una fila sin stock no borra el cupo que ya tiene la oferta.
const COLUMNAS: ClaveColumnaOferta[] = ["sku", "precioCaja", "unidadesPorCaja"];
function filaDePlanilla(f: FilaAsociada & { producto: Producto }): FilaImportacionOferta {
  const { precioCaja, unidadesPorCaja, cajasDisponibles } = f.extraida;
  return {
    fila: f.fila,
    valores: {
      sku: f.producto.sku,
      precioCaja,
      ...(unidadesPorCaja !== null && { unidadesPorCaja }),
      ...(cajasDisponibles !== null && { cajasDisponibles })
    }
  };
}

export function importarOfertasIA(deps: DepsImportarOfertasIA) {
  return async (entrada: EntradaImportacionIA, usuarioId: number, opciones: { simular: boolean }): Promise<ResultadoImportacionIADto> => {
    // Primero la sesion: un usuario que no es proveedor no gasta una llamada a la IA.
    const ctx = await proveedorDeSesion(deps, usuarioId);

    let modelo: string | null = null;
    const filas: FilaAsociada[] = [];
    if ("archivo" in entrada) {
      if (!deps.extractor) throw new ErrorAplicacion(503, IA_NO_CONFIGURADA.codigo, IA_NO_CONFIGURADA.mensaje);
      const archivo = validarArchivo(entrada.archivo);
      let extraidas: FilaListaExtraida[];
      try {
        const r = await deps.extractor.extraer(archivo);
        extraidas = r.filas.slice(0, LIMITES_LISTA_IA.maxFilas);
        modelo = r.modelo;
      } catch (e) {
        if (e instanceof ErrorExtractorLista) throw errorDeExtractor(e);
        throw e;
      }
      if (extraidas.length === 0) {
        throw new ErrorAplicacion(422, "LISTA_SIN_FILAS", "No se encontraron productos con precio en la lista. Prueba con una foto mas nitida o pega la lista como texto.");
      }
      for (const [i, extraida] of extraidas.entries()) {
        const a = await asociarFila(deps.productoRepository, extraida);
        filas.push({ fila: i + 1, extraida, producto: a?.producto ?? null, asociacion: a && { via: a.via, confianza: a.confianza } });
      }
    } else {
      if (entrada.filas.length === 0) throw new ErrorAplicacion(400, "ARCHIVO_VACIO", "No hay filas para aplicar");
      if (entrada.filas.length > LIMITES_LISTA_IA.maxFilas) throw new ErrorAplicacion(400, "DEMASIADAS_FILAS", `El maximo por carga es ${LIMITES_LISTA_IA.maxFilas} filas`);
      if (new Set(entrada.filas.map((c) => c.fila)).size !== entrada.filas.length) {
        throw new ErrorAplicacion(400, "VALIDACION", "Hay numeros de fila repetidos");
      }
      for (const c of entrada.filas) {
        const p = await deps.productoRepository.buscarPorId(c.productoId);
        filas.push({ fila: c.fila, extraida: c.extraida, producto: p, asociacion: p && { via: "confirmada", confianza: c.confianza ?? "alta" } });
      }
    }

    const asociadas = filas.filter((f): f is FilaAsociada & { producto: Producto } => f.producto !== null);
    const planilla: PlanillaOfertas = { columnas: COLUMNAS, filas: asociadas.map(filaDePlanilla) };
    // Exactamente la importacion de KAN-227 (con su simulacion); solo cambia el motivo del historial.
    const importacion =
      asociadas.length > 0
        ? await importarOfertas(deps)(planilla, usuarioId, { simular: opciones.simular, motivo: MOTIVO_IMPORTACION_IA })
        : null;
    const porFila = new Map(importacion?.filas.map((r) => [r.fila, r]));

    const resultados: ResultadoFilaImportacionIA[] = filas.map((f) => {
      const comun = {
        extraida: f.extraida,
        productoAsociado: f.producto && productoAsociado(f.producto),
        asociacion: f.asociacion,
        confianza: f.asociacion && menorConfianza(f.extraida.confianza, f.asociacion.confianza)
      };
      const r = porFila.get(f.fila);
      if (!f.producto || !r) {
        return {
          fila: f.fila,
          sku: f.extraida.sku,
          ean: f.extraida.ean,
          accion: "no_encontrado",
          error: { codigo: "PRODUCTO_NO_ENCONTRADO", mensaje: "No se encontro un producto parecido en el catalogo de Cotizapp" },
          ...comun,
          productoAsociado: null,
          asociacion: null,
          confianza: null
        };
      }
      return { ...r, ...comun };
    });

    const cuenta = (a: ResultadoFilaImportacionIA["accion"]) => resultados.filter((r) => r.accion === a).length;
    const resultado: ResultadoImportacionIADto = {
      simulacion: opciones.simular,
      totalFilas: filas.length,
      resumen: {
        creadas: cuenta("crear"),
        actualizadas: cuenta("actualizar"),
        sinCambios: cuenta("sin_cambios"),
        errores: cuenta("error"),
        noEncontradas: cuenta("no_encontrado")
      },
      filas: resultados,
      modelo
    };
    if (deps.usoListaIA) {
      try {
        await deps.usoListaIA.registrar({
          usuarioId,
          proveedorId: ctx.organizacion.id,
          leyoIA: "archivo" in entrada,
          simulacion: opciones.simular,
          filas: resultado.totalFilas,
          reconocidas: asociadas.length,
          noEncontradas: resultado.resumen.noEncontradas,
          creadas: resultado.resumen.creadas,
          actualizadas: resultado.resumen.actualizadas,
          sinCambios: resultado.resumen.sinCambios,
          errores: resultado.resumen.errores,
          modelo,
          tipoArchivo: "archivo" in entrada ? entrada.archivo.tipo : null
        });
      } catch {
        // El registro es solo para el BI: nunca cambia el resultado de la carga.
      }
    }
    return resultado;
  };
}
