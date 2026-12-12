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

## Regla de dependencia

`domain` no depende de ningún otro paquete del monorepo. Todo lo demás
depende de `domain` (directa o indirectamente).
