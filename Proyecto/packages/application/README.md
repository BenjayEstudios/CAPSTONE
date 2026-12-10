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

## Primitivas inyectadas

`application` no importa `node:crypto` ni JWT: las primitivas llegan en
`deps` desde `apps/backend` (recuperación de clave, 2FA y, desde KAN-228,
`CriptoIntegracion` para los tokens de API y la firma HMAC del webhook en
`integracion.use-cases.ts` / `aviso-venta.use-cases.ts`).

## Dependencias

Depende solo de `@cotizapp/domain` (entidades, DTOs, interfaces de
repositorio). Nunca depende de `@cotizapp/infrastructure`.
