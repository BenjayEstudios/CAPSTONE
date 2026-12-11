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

La carga de la lista de precios con IA (`importar-ofertas-ia.use-case.ts`,
KAN-236) no tiene reglas de ofertas propias: recibe el puerto
`ExtractorListaPrecios` por parámetro (null = sin clave, 503), asocia cada
fila al catálogo con `asociar-producto-lista.ts` (EAN, SKU o nombre + marca
con puntaje y confianza) y convierte las filas asociadas en una planilla que
pasa por `importarOfertas` tal cual (solo cambia el motivo del historial).

Las reglas de editar una oferta viven en un solo lugar,
`prepararCambiosValidados` (valida sin escribir), y `guardarCambiosOferta`
escribe el cambio, su historial y, si se le pasa, una fila de `auditoria_log`
en la misma transacción. Sobre esos dos pasos se arman `actualizarOferta`
(`PATCH /ofertas/:id` y, con `opciones.auditoria`, "Igualar cupo" del
inventario, KAN-230),
`prepararCambiosOferta` (la importación, KAN-227) y `aplicarCambiosOferta`
(la API de integración, KAN-228).

## Plantillas de correo (KAN-234)

`use-cases/plantillas-correo.use-cases.ts`: render de `{{variable}}`
(escapa HTML en el cuerpo, asunto en una línea, texto alternativo derivado
del HTML si no hay uno), el decorador `conPlantillasCorreo` que envuelve el
`ServicioCorreo` (plantilla activa o, si no, el texto de `correos.ts`) y los
casos de uso del admin (listar, guardar, restaurar, vista previa y correo de
prueba). `correos.ts` sigue siendo el respaldo: su texto y el contenido por
defecto del catálogo de domain deben coincidir (lo comprueba el test).

## Primitivas inyectadas

`application` no importa `node:crypto` ni JWT: las primitivas llegan en
`deps` desde `apps/backend` (recuperación de clave, 2FA y, desde KAN-228,
`CriptoIntegracion` para los tokens de API y la firma HMAC del webhook en
`integracion.use-cases.ts` / `aviso-venta.use-cases.ts`).

## Tareas programadas (KAN-235)

`tareas-programadas.use-cases.ts` concentra las reglas: validar y describir
el horario (`describir-cron.ts`, en lenguaje natural), el candado y el
historial (`ejecutarTarea`), y "Ejecutar ahora" con espera acotada.
`planificador.ts` es el ciclo que relee la base cada 30 s. Los relojes y los
temporizadores llegan por `deps` (`ahora`, `temporizadores`), así que los
tests usan un reloj falso. Los jobs llegan ya armados (`EjecutoresTareas`)
desde `apps/backend`.

## Cola de trabajos (KAN-237)

`cola-trabajos.use-cases.ts`: `crearProcesadorTrabajos` (ejecuta el
manejador de cada trabajo y, al agotar los intentos, escribe
`trabajo_fallido`; un reintento manual que vuelve a fallar actualiza la
misma fila), `correoEnCola` (`ServicioCorreo` que encola y, si la cola no lo
acepta, envía directo) y los casos de uso del admin (estado, listar,
reintentar y descartar). La cola concreta llega por `deps` (`ColaTrabajos`):
BullMQ o en memoria, nunca importada desde acá.

Webhooks por la cola (`aviso-venta.use-cases.ts`): la tabla de entregas es
el outbox. `programarEnCola` agenda un job `webhooks:entregar` por intento
(id `webhook-<entrega>-<intento>`, retraso hasta el próximo intento),
`entregarWebhook` lo llama tras cada resultado `pendiente` con el mismo
calendario de siempre, `manejadorEntregarWebhook` es el worker y
`despacharEntregasWebhook` el despacho al pagar (con respaldo de envío en el
momento). `procesarEntregasWebhook({ soloHuerfanasMs })` es el barrido.
Operación en `docs/desarrollo/COLAS-Y-REINTENTOS.md`.

## Dependencias

Depende solo de `@cotizapp/domain` (entidades, DTOs, interfaces de
repositorio). Nunca depende de `@cotizapp/infrastructure`.
