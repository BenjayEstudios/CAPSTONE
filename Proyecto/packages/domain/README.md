# @cotizapp/domain

Capa de dominio: TypeScript puro, sin dependencias de infraestructura (nada
de Drizzle, MySQL, Fastify). Por eso `apps/ecommerce` puede importarlo
directamente sin arrastrar dependencias de servidor.

## Estructura

```
src/
├── entities/       # entidades de dominio (ej. Organizacion, Producto, Oferta, Carro, Orden)
├── dtos/            # DTOs y schemas zod para entrada/salida de casos de uso
│                       (lista-correos.dto.ts: lista de hasta 5 correos separados
│                       por coma, la usan MAIL_REDIRIGIR_A y el correo de prueba)
│                       (validaciones.ts: rutSchema, telefonoSchema, emailSchema y
│                       claveNuevaSchema; perfil.dto.ts: "Mi perfil" y cambio de clave)
├── validaciones/     # reglas-cuenta.ts: RUT (modulo 11), telefono chileno y
│                       politica de contrasena en TS puro, sin imports: el
│                       ecommerce y el admin-site lo importan por el alias
│                       "@cotizapp/reglas-cuenta" de su tsconfig
├── repositories/     # interfaces de repositorio (puertos), implementadas
│                       por @cotizapp/infrastructure
└── services/          # puertos de servicios externos: PasarelaPago, ServicioCorreo,
                        ServicioCourier, AlmacenArchivos (guardar, eliminar y, desde
                        KAN-259, leer y claveDeUrl), EmisorWebhook (KAN-228),
                        ExtractorListaPrecios (KAN-236, lista de precios con IA)
```

Las entidades reflejan el modelo de `DataBase/dbDiagram.sql` (organizacion,
usuario, rol, categoria, producto, oferta, carro, orden, orden_linea,
orden_envio, documento_tributario, liquidacion, etc.) — todavía no
trasladado a código.

Órdenes del proveedor (2026-12-12): `OrdenLinea` suma la anulación
(`anuladaEn`, `motivoAnulacion`, `detalleAnulacion`; motivos en
`MOTIVOS_ANULACION` con su texto en `TEXTO_MOTIVO_ANULACION`),
`orden.dto.ts` los filtros de `listarVentasQuerySchema` y
`anularLineasSchema`, y `OrdenRepository` los puertos `facetasVentas`,
`resumenVentas`, `extrasVenta`, `anularLineas` y `registrarAuditoria`. El
catálogo de correos suma `estado_pedido` y `productos_anulados`.

## Pruebas

`pnpm test` (vitest) y `pnpm test:coverage`, las mismas pruebas con cobertura
en `coverage/` (KAN-240). La cobertura propia es baja porque los esquemas Zod
se prueban desde application y backend, que importan el `dist/` compilado y no
suman a este paquete.

## Regla de dependencia

`domain` no depende de ningún otro paquete del monorepo. Todo lo demás
depende de `domain` (directa o indirectamente).
