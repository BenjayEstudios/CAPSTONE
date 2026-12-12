import { mensajeResultado, omitidosPorMotivo, ETIQUETA_ESTADO } from "./catalogo-publicacion.util";

describe("catalogo-publicacion.util", () => {
  it("el estado archivado se muestra como Despublicado", () => {
    expect(ETIQUETA_ESTADO.archivado).toBe("Despublicado");
  });

  it("arma el mensaje con singular, plural y omitidos", () => {
    expect(mensajeResultado({ accion: "despublicar", solicitados: 1, cambiados: [1], omitidos: [] })).toBe("Se despublicó 1 producto.");
    expect(
      mensajeResultado({
        accion: "publicar",
        solicitados: 4,
        cambiados: [1, 2],
        omitidos: [{ id: 3, nombre: "A", motivo: "x" }, { id: 4, nombre: "B", motivo: "x" }]
      })
    ).toBe("Se publicaron 2 productos. 2 quedaron sin cambios.");
    expect(mensajeResultado({ accion: "despublicar", solicitados: 1, cambiados: [], omitidos: [{ id: 1, nombre: null, motivo: "x" }] })).toBe(
      "No se despublicó ningún producto. 1 quedó sin cambios."
    );
  });

  it("agrupa omitidos por motivo con hasta 3 ejemplos", () => {
    const g = omitidosPorMotivo({
      accion: "publicar",
      solicitados: 5,
      cambiados: [],
      omitidos: [
        { id: 1, nombre: "A", motivo: "Sin imagen" },
        { id: 2, nombre: "B", motivo: "Sin imagen" },
        { id: 3, nombre: null, motivo: "Ya estaba publicado" },
        { id: 4, nombre: "D", motivo: "Sin imagen" },
        { id: 5, nombre: "E", motivo: "Sin imagen" }
      ]
    });
    expect(g[0]).toEqual({ motivo: "Sin imagen", cantidad: 4, ejemplos: ["A", "B", "D"] });
    expect(g[1]).toEqual({ motivo: "Ya estaba publicado", cantidad: 1, ejemplos: ["#3"] });
  });
});
