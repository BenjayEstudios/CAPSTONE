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
`ServicioCorreo` (plantilla activa o, si no, el contenido por defecto del
catálogo) y los casos de uso del admin (listar, guardar, restaurar, vista
previa y correo de prueba). `correos.ts` es el último respaldo: su texto y
el contenido por defecto del catálogo de domain deben coincidir (lo
comprueba el test).

**Diseño de los correos (2026-12-11):**

- `componerCorreo` envuelve el cuerpo editable (HTML parcial) en el marco de
  `correo-diseno.ts`: preheader, encabezado con el logo, tarjeta de 600 px,
  botón a prueba de Outlook, pie y estilos en línea.
- `correo-bloques.ts` arma los bloques de cada correo (detalle de la compra,
  detalle de la orden del proveedor, datos de acceso y botones) y los datos
  de ejemplo de la vista previa.
- La URL de la tienda y del logo llegan en `MarcaCorreo`, desde el backend.

Detalle en `docs/desarrollo/CORREO-DISENO.md`.

## Órdenes de venta del proveedor (2026-12-12)

`use-cases/ventas-proveedor.use-cases.ts`:

- `resumenVentasProveedor` (badge y aviso de nueva orden) y
  `detalleVentaProveedor` (detalle de un envío con contacto, documentos,
  historial traducido de `auditoria_log` por `eventoHistorial` y
  calificación).
- `anularLineasVenta`: anula líneas en una transacción del repositorio,
  después reembolsa con `crearReembolso` (nota de crédito ligada al envío por
  `OpcionesReembolso.ordenEnvioId`) y avisa al comprador. Cada paso
  posterior es independiente y nunca deshace el anterior
  (`docs/decisiones/REEMBOLSOS-Y-ANULACIONES.md`).
- `notificarEstadoEnvio` (nunca lanza; audita `correo_estado_envio`) y
  `cambiarEstadoEnvioConAviso`, que compone `cambiarEstadoEnvioConCourier` +
  el correo para el `PATCH` de estado.

`listarVentas` (en `ordenes.use-cases.ts`) suma los filtros de fecha (día de
Chile con `inicioDiaChile`), cliente, comuna, folio y búsqueda, y las
`facetas`. `cambiarEstadoEnvio` rechaza `cancelado` de un proveedor con 409
`USAR_ANULACION`.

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

## Pruebas

`pnpm test` (vitest, con repositorios falsos y reloj falso) y
`pnpm test:coverage`, las mismas pruebas con cobertura en `coverage/`
(KAN-240).

## Dependencias

Depende solo de `@cotizapp/domain` (entidades, DTOs, interfaces de
repositorio). Nunca depende de `@cotizapp/infrastructure`.

## Liquidaciones: nómina de pago y depósito anticipado (2026-12-12)

`use-cases/liquidaciones.use-cases.ts` sigue siendo el único lugar donde se
liquida (`generarLiquidaciones` → `liquidarProveedor` del repositorio). Encima:

- `generarLiquidacionesConNomina`: la tarea semanal y "Generar" del admin.
  Liquida, registra la corrida y envía el Excel a `correoBanco`. Un fallo del
  correo o de la corrida no deshace las liquidaciones.
- `vistaPreviaAnticipo` / `solicitarAnticipo`: el depósito anticipado del
  proveedor. Recibe el candado por parámetro (`CandadoLiquidaciones`); el
  backend le pasa `candadoDeTarea(..., "liquidaciones", usuarioId)` de
  `tareas-programadas.use-cases.ts`, el mismo candado de la tarea.
- `nomina-pago.ts`: funciones puras que arman las filas para el banco (RUT,
  código de banco, glosa, quién queda sin datos). El archivo lo escribe el
  puerto `GeneradorNominaPago`.
- La comisión por tramos **no** está acá: es `comisionAnticipo` de domain.

Regla completa en `docs/decisiones/LIQUIDACION-ANTICIPADA.md`.
