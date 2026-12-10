# @cotizapp/application

Casos de uso: funciones puras que reciben sus dependencias (repositorios,
servicios) **como parámetro explícito**, no vía service-locator ni contenedor
de DI. Esto las hace testeables sin mockear estado global.

## Estructura

```
src/use-cases/
└── <feature>/          # ej. catalogo/, carro/, checkout/, pagos/
    ├── comparar-ofertas.ts
    └── agregar-al-carro.ts
```

## Convención

```ts
export function agregarAlCarro(deps: { carroRepository: CarroRepository }) {
  return async (input: AddCarroLineaDto) => {
    return deps.carroRepository.addLinea(input);
  };
}
```

Quien arma `deps` (con la implementación real del repositorio) es el
composition root de `apps/backend` (`src/server/app.ts`), no este paquete.

## Importaciones desde Excel

Las cargas masivas (`importar-productos.use-case.ts`, catálogo maestro;
`importar-ofertas.use-case.ts`, ofertas del proveedor, KAN-227) reciben filas
ya traducidas por `apps/backend` (este paquete no sabe de `.xlsx`) y leen las
celdas con `use-cases/planilla.ts` (`textoDeCelda`, `numeroDeCelda`,
`normalizarEncabezado`). Para no duplicar reglas, cada fila pasa por las
mismas validaciones que la operación unitaria, separadas en un paso que
valida sin escribir y otro que guarda: `validarNuevoProducto` /
`validarCambiosProducto` para productos, y `prepararNuevaOferta` /
`guardarNuevaOferta`, `prepararCambiosOferta` / `guardarCambiosOferta` para
ofertas (`crearOferta` y `actualizarOferta` son esos dos pasos seguidos). Así
la simulación (`simular=true`) valida exactamente lo que aplicaría.

## Dependencias

Depende solo de `@cotizapp/domain` (entidades, DTOs, interfaces de
repositorio). Nunca depende de `@cotizapp/infrastructure`.
