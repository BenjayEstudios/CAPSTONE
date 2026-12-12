import {
  cambiarPublicacionProductosSchema,
  MAX_PRODUCTOS_PUBLICACION,
  type CategoriaRepository,
  type FichaPublicacion,
  type ProductoEstado,
  type PublicacionProductosRepository,
  type RegistroAuditoria
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { validarPublicable } from "./producto-reglas.js";

interface Deps {
  publicacionRepository: PublicacionProductosRepository;
  categoriaRepository: CategoriaRepository;
}

export interface OmitidoPublicacion {
  id: number;
  nombre: string | null;
  motivo: string;
}

export interface ResultadoPublicacion {
  accion: "despublicar" | "publicar";
  /** Fichas que se pidieron (por id) o que calzaron con la seleccion. */
  solicitados: number;
  /** Ids que efectivamente cambiaron de estado. */
  cambiados: number[];
  omitidos: OmitidoPublicacion[];
}

// Despublicar = "archivado" (el estado que ya usa KAN-222 para lo que sale de
// la tienda sin borrarse): el catalogo, la busqueda, la ficha publica, el
// resumen de la portada y el carro filtran por producto.estado = 'publicado',
// asi que la ficha desaparece de la tienda y no se puede comprar, pero sus
// ofertas, ordenes, liquidaciones y analitica se conservan. Publicar la
// devuelve (con los minimos de KAN-116: precio de referencia e imagen
// principal). Las ofertas no se tocan: al volver a publicar, todo vuelve
// como estaba.
const DESTINO: Record<"despublicar" | "publicar", ProductoEstado> = { despublicar: "archivado", publicar: "publicado" };
const ORIGEN: Record<"despublicar" | "publicar", ProductoEstado[]> = {
  despublicar: ["publicado"],
  publicar: ["archivado", "borrador"]
};

export function cambiarPublicacionProductos(deps: Deps) {
  return async (input: unknown, usuarioId: number | null): Promise<ResultadoPublicacion> => {
    const dto = validar(cambiarPublicacionProductosSchema, input);
    const hacia = DESTINO[dto.accion];
    const desde = ORIGEN[dto.accion];

    let fichas: FichaPublicacion[];
    let solicitados: number;
    const omitidos: OmitidoPublicacion[] = [];
    if (dto.ids) {
      const ids = [...new Set(dto.ids)];
      solicitados = ids.length;
      fichas = await deps.publicacionRepository.fichasPorIds(ids);
      const encontrados = new Set(fichas.map((f) => f.id));
      for (const id of ids) {
        if (!encontrados.has(id)) omitidos.push({ id, nombre: null, motivo: "El producto no existe" });
      }
    } else {
      const s = dto.seleccion!;
      let categoriaIds: number[] | undefined;
      if (s.categoriaId !== undefined) {
        const todas = await deps.categoriaRepository.listar();
        if (!todas.some((c) => c.id === s.categoriaId)) {
          throw new ErrorAplicacion(400, "CATEGORIA_NO_EXISTE", "La categoria indicada no existe");
        }
        categoriaIds = [s.categoriaId, ...todas.filter((c) => c.padreId === s.categoriaId).map((c) => c.id)];
      }
      // Por seleccion solo se consideran las fichas que pueden cambiar.
      const porEstado = await Promise.all(
        desde.map((estado) =>
          deps.publicacionRepository.fichasPorSeleccion(
            { estado, sinImagen: s.sinImagen, categoriaIds },
            MAX_PRODUCTOS_PUBLICACION + 1
          )
        )
      );
      fichas = porEstado.flat();
      if (fichas.length > MAX_PRODUCTOS_PUBLICACION) {
        throw new ErrorAplicacion(
          400,
          "SELECCION_DEMASIADO_GRANDE",
          `La seleccion supera ${MAX_PRODUCTOS_PUBLICACION} productos: acotala por categoria`
        );
      }
      solicitados = fichas.length;
    }

    const aCambiar: number[] = [];
    for (const f of fichas) {
      if (f.estado === hacia) {
        omitidos.push({
          id: f.id,
          nombre: f.nombre,
          motivo: hacia === "publicado" ? "Ya estaba publicado" : "Ya estaba despublicado"
        });
        continue;
      }
      if (!desde.includes(f.estado)) {
        omitidos.push({ id: f.id, nombre: f.nombre, motivo: "No estaba publicado (borrador)" });
        continue;
      }
      if (hacia === "publicado") {
        try {
          validarPublicable(f);
        } catch (e) {
          omitidos.push({ id: f.id, nombre: f.nombre, motivo: e instanceof ErrorAplicacion ? e.message : "No se puede publicar" });
          continue;
        }
      }
      aCambiar.push(f.id);
    }

    const porId = new Map(fichas.map((f) => [f.id, f]));
    const masivo = aCambiar.length > 1;
    const auditoria = (id: number): RegistroAuditoria => {
      const f = porId.get(id)!;
      return {
        usuarioId,
        entidad: "producto",
        entidadId: id,
        accion: "editar",
        datosAntes: { estado: f.estado },
        datosDespues: {
          operacion: dto.accion === "despublicar" ? "despublicar_producto" : "publicar_producto",
          estado: hacia,
          motivo: dto.motivo,
          ...(masivo ? { masivo: true } : {})
        }
      };
    };

    const cambiados =
      aCambiar.length === 0 ? [] : await deps.publicacionRepository.cambiarEstado(aCambiar, desde, hacia, auditoria);
    // Lo que otro usuario cambio entre la lectura y la escritura.
    const hechos = new Set(cambiados);
    for (const id of aCambiar) {
      if (!hechos.has(id)) omitidos.push({ id, nombre: porId.get(id)?.nombre ?? null, motivo: "Cambio de estado mientras tanto" });
    }
    return { accion: dto.accion, solicitados, cambiados, omitidos };
  };
}
