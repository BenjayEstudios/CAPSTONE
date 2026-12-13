import { UsuarioSesion } from "../models/auth.models";

// Usuario para los specs (no se usa fuera de los tests).
export function usuarioDePrueba(over: Partial<UsuarioSesion> = {}): UsuarioSesion {
  return {
    id: 10,
    nombre: "Marta Rojas",
    email: "compras@lamarraqueta.test",
    organizacionId: 8,
    rol: "comprador",
    permisos: { ver_ordenes_propias: "total" },
    organizacion: { id: 8, nombre: "La Marraqueta", tipo: "cliente", estado: "activa" },
    ...over
  };
}

/** Proveedor para los specs del panel (KAN-259: estado "activa" o "en_revision"). */
export function proveedorDePrueba(estado: "activa" | "en_revision" = "activa"): UsuarioSesion {
  return usuarioDePrueba({
    id: 20,
    nombre: "Rita Prueba",
    email: "ventas@prueba.test",
    organizacionId: 38,
    rol: "proveedor",
    permisos: {},
    organizacion: { id: 38, nombre: "Prueba Foods", tipo: "proveedor", estado }
  });
}
