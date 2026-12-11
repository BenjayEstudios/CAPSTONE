# @cotizapp/domain

Capa de dominio: TypeScript puro, sin dependencias de infraestructura (nada
de Drizzle, MySQL, Fastify). Por eso `apps/ecommerce` puede importarlo
directamente sin arrastrar dependencias de servidor.

## Estructura

```
src/
├── entities/       # entidades de dominio (ej. Organizacion, Producto, Oferta, Carro, Orden)
├── dtos/            # DTOs y schemas zod para entrada/salida de casos de uso
├── repositories/     # interfaces de repositorio (puertos), implementadas
│                       por @cotizapp/infrastructure
└── services/          # puertos de servicios externos: PasarelaPago, ServicioCorreo,
                        ServicioCourier, AlmacenArchivos, EmisorWebhook (KAN-228),
                        ExtractorListaPrecios (KAN-236, lista de precios con IA)
```

Las entidades reflejan el modelo de `DataBase/dbDiagram.sql` (organizacion,
usuario, rol, categoria, producto, oferta, carro, orden, orden_linea,
orden_envio, documento_tributario, liquidacion, etc.) — todavía no
trasladado a código.

## Pruebas

`pnpm test` (vitest) y `pnpm test:coverage`, las mismas pruebas con cobertura
en `coverage/` (KAN-240). La cobertura propia es baja porque los esquemas Zod
se prueban desde application y backend, que importan el `dist/` compilado y no
suman a este paquete.

## Regla de dependencia

`domain` no depende de ningún otro paquete del monorepo. Todo lo demás
depende de `domain` (directa o indirectamente).
